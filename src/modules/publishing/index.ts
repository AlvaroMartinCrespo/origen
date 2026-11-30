import "server-only";
import { z } from "zod";
import { FieldPath, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { logWarn } from "@/lib/logger";
import { hasDatabase, adminDatabase, documentKey } from "@/lib/firebase";
import { pipelineConfig } from "@/config/pipeline";
import { contentSchema, type Article } from "@/types/content";

export { publishDuePages, publishPageNow } from "./operations";
export {
  getAdminDashboard,
  getAdminPages,
  getAdminJobs,
  getReviewPage,
  archiveReviewedPage,
} from "./admin";

/** Valida documentos de Firestore antes de servirlos como contenido publico. */
const rowSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  content: contentSchema,
  topic_slug: z.string(),
  published_at: z.string(),
  updated_at: z.string(),
  last_reviewed_at: z.string().nullable(),
  page_sources: z.array(
    z.object({ title: z.string(), url: z.url(), accessed_at: z.string() }),
  ),
});

/** Convierte un documento al contrato publico sin filtrar metadatos privados. */
function toArticle(value: unknown): Article {
  const row = rowSchema.parse(value);
  return {
    id: row.id,
    slug: row.slug,
    content: row.content,
    topicSlug: row.topic_slug,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    lastReviewedAt: row.last_reviewed_at,
    sources: row.page_sources.map((source) => ({
      title: source.title,
      url: source.url,
      accessedAt: source.accessed_at,
      text: "",
    })),
  };
}

/** Centraliza los filtros publicos: Admin SDK omite las reglas de seguridad del cliente. */
function publishedQuery(topic?: string, cutoff = new Date().toISOString()) {
  let query = adminDatabase()
    .collection("pages")
    .where("status", "==", "published")
    .where("published_at", "<=", cutoff);
  if (topic) query = query.where("topic_slug", "==", topic);
  return query
    .orderBy("published_at", "desc")
    .orderBy(FieldPath.documentId(), "desc");
}

/** Un indice compuesto tematico ausente o en construccion no debe romper los hubs. */
function isMissingIndex(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const details = error as Error & { code?: unknown; details?: unknown };
  return (details.code === 9 || details.code === "9" || details.code === "failed-precondition") &&
    /index/i.test(`${error.message} ${String(details.details ?? "")}`);
}

/** Usa el indice general que utiliza la portada y filtra en lotes solo si falta el tematico. */
async function readPublishedDocuments(offset: number, limit: number, topic?: string): Promise<QueryDocumentSnapshot[]> {
  const cutoff = new Date().toISOString();
  try {
    return (await publishedQuery(topic, cutoff).offset(offset).limit(limit).get()).docs;
  } catch (error) {
    if (!topic || !isMissingIndex(error)) throw error;
    logWarn("publishing", "Indice tematico no disponible; usando catalogo general", { topic });
  }
  const batchSize = 100;
  const query = publishedQuery(undefined, cutoff);
  const selected: QueryDocumentSnapshot[] = [];
  let skipped = 0;
  let cursor: QueryDocumentSnapshot | undefined;
  while (selected.length < limit) {
    const batch = await (cursor ? query.startAfter(cursor) : query).limit(batchSize).get();
    for (const document of batch.docs) {
      if (document.get("topic_slug") !== topic) continue;
      if (skipped < offset) {
        skipped++;
        continue;
      }
      selected.push(document);
      if (selected.length === limit) return selected;
    }
    if (batch.size < batchSize) break;
    cursor = batch.docs[batch.docs.length - 1];
  }
  return selected;
}

/** Lee un listado paginado con orden estable; los borradores nunca se consultan. */
export async function getPublishedPages(page = 1, topic?: string, pageSize: number = pipelineConfig.feedPageSize) {
  if (!hasDatabase) return { articles: [] as Article[], hasMore: false };
  const offset = (Math.max(1, page) - 1) * pageSize;
  const pages = await readPublishedDocuments(offset, pageSize + 1, topic);
  return {
    articles: pages
      .slice(0, pageSize)
      .map((page) => toArticle({ ...page.data(), id: page.id })),
    hasMore: pages.length > pageSize,
  };
}

/** Busca exclusivamente una pagina publicada por su URL definitiva. */
export async function getPublishedPage(slug: string): Promise<Article | null> {
  if (!hasDatabase) return null;
  const database = adminDatabase();
  const lookup = await database
    .collection("page_slugs")
    .doc(documentKey(slug))
    .get();
  if (!lookup.exists) return null;
  const page = await database
    .collection("pages")
    .doc(z.string().parse(lookup.get("page_id")))
    .get();
  if (
    !page.exists ||
    page.get("slug") !== slug ||
    page.get("status") !== "published" ||
    typeof page.get("published_at") !== "string" ||
    page.get("published_at") > new Date().toISOString()
  )
    return null;
  return toArticle({ ...page.data(), id: page.id });
}

/** Calcula relacionados por tema, excluyendo siempre contenido no publicado. */
export async function getLinkedPages(pageId: string): Promise<Article[]> {
  if (!hasDatabase) return [];
  const current = await adminDatabase().collection("pages").doc(pageId).get();
  if (
    !current.exists ||
    current.get("status") !== "published" ||
    typeof current.get("published_at") !== "string" ||
    current.get("published_at") > new Date().toISOString()
  )
    return [];
  const pages = await readPublishedDocuments(
    0,
    pipelineConfig.maxRelatedPages + 1,
    z.string().parse(current.get("topic_slug")),
  );
  return pages
    .filter((page) => page.id !== pageId)
    .slice(0, pipelineConfig.maxRelatedPages)
    .map((page) => toArticle({ ...page.data(), id: page.id }));
}

/** Recorre el catalogo con cursores, sin cargar cuerpos ni truncar el sitemap. */
export async function getSitemapPages(): Promise<
  { slug: string; updatedAt: string; topicSlug: string }[]
> {
  if (!hasDatabase) return [];
  const pages: { slug: string; updatedAt: string; topicSlug: string }[] = [];
  const query = publishedQuery().select(
    "slug",
    "updated_at",
    "topic_slug",
    "published_at",
  );
  let batch = await query.limit(500).get();
  while (!batch.empty) {
    const rows = z
      .array(
        z.object({
          slug: z.string(),
          updated_at: z.string(),
          topic_slug: z.string(),
        }),
      )
      .parse(batch.docs.map((page) => page.data()));
    pages.push(
      ...rows.map((row) => ({
        slug: row.slug,
        updatedAt: row.updated_at,
        topicSlug: row.topic_slug,
      })),
    );
    if (batch.size < 500) break;
    batch = await query
      .startAfter(batch.docs[batch.size - 1])
      .limit(500)
      .get();
  }
  return pages;
}

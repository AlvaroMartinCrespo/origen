import "server-only";
import { z } from "zod";
import { hasDatabase, publicDatabase } from "@/lib/supabase";
import { pipelineConfig } from "@/config/pipeline";
import { contentSchema, type Article } from "@/types/content";

export { publishDuePages } from "./operations";
export {
  getAdminDashboard,
  getReviewPage,
  approveReviewedPage,
  archiveReviewedPage,
} from "./admin";

/** Valida filas de la base de datos antes de servirlas como contenido publico. */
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

/** Convierte una fila persistida al contrato publico sin filtrar metadatos privados. */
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

/** Lee un listado paginado con orden estable; los borradores nunca se consultan. */
export async function getPublishedPages(page = 1, topic?: string) {
  if (!hasDatabase) return { articles: [] as Article[], hasMore: false };
  const offset = (Math.max(1, page) - 1) * pipelineConfig.feedPageSize;
  let query = publicDatabase()
    .from("pages")
    .select(
      "id,slug,content,topic_slug,published_at,updated_at,last_reviewed_at,page_sources(title,url,accessed_at)",
    )
    .eq("status", "published")
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .order("id")
    .range(offset, offset + pipelineConfig.feedPageSize);
  if (topic) query = query.eq("topic_slug", topic);
  const { data, error } = await query;
  if (error)
    throw new Error("No se pudo consultar el catalogo", { cause: error });
  return {
    articles: (data ?? []).slice(0, pipelineConfig.feedPageSize).map(toArticle),
    hasMore: (data?.length ?? 0) > pipelineConfig.feedPageSize,
  };
}

/** Busca exclusivamente una pagina publicada por su URL definitiva. */
export async function getPublishedPage(slug: string): Promise<Article | null> {
  if (!hasDatabase) return null;
  const { data, error } = await publicDatabase()
    .from("pages")
    .select(
      "id,slug,content,topic_slug,published_at,updated_at,last_reviewed_at,page_sources(title,url,accessed_at)",
    )
    .eq("slug", slug)
    .eq("status", "published")
    .lte("published_at", new Date().toISOString())
    .maybeSingle();
  if (error)
    throw new Error("No se pudo consultar la pagina", { cause: error });
  return data ? toArticle(data) : null;
}

/** Resuelve la red persistida y aplica de nuevo RLS a todos sus destinos. */
export async function getLinkedPages(pageId: string): Promise<Article[]> {
  if (!hasDatabase) return [];
  const database = publicDatabase();
  const { data: links, error: linkError } = await database
    .from("page_links")
    .select("to_page_id")
    .eq("from_page_id", pageId)
    .eq("type", "related")
    .limit(100);
  if (linkError)
    throw new Error("No se pudo consultar la red de enlaces", {
      cause: linkError,
    });
  const ids = z
    .array(z.object({ to_page_id: z.string() }))
    .parse(links)
    .map((link) => link.to_page_id);
  if (!ids.length) return [];
  const { data, error } = await database
    .from("pages")
    .select(
      "id,slug,content,topic_slug,published_at,updated_at,last_reviewed_at,page_sources(title,url,accessed_at)",
    )
    .in("id", ids)
    .eq("status", "published")
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .limit(pipelineConfig.maxRelatedPages);
  if (error)
    throw new Error("No se pudieron resolver los enlaces publicados", {
      cause: error,
    });
  return (data ?? []).map(toArticle);
}

/** Recorre el catalogo por lotes para no truncar el sitemap en el limite de PostgREST. */
export async function getSitemapPages(): Promise<
  { slug: string; updatedAt: string; topicSlug: string }[]
> {
  if (!hasDatabase) return [];
  const pages: { slug: string; updatedAt: string; topicSlug: string }[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await publicDatabase()
      .from("pages")
      .select("slug,updated_at,topic_slug")
      .eq("status", "published")
      .lte("published_at", new Date().toISOString())
      .order("id")
      .range(offset, offset + 499);
    if (error)
      throw new Error("No se pudo construir el sitemap", { cause: error });
    const rows = z
      .array(
        z.object({
          slug: z.string(),
          updated_at: z.string(),
          topic_slug: z.string(),
        }),
      )
      .parse(data);
    pages.push(
      ...rows.map((row) => ({
        slug: row.slug,
        updatedAt: row.updated_at,
        topicSlug: row.topic_slug,
      })),
    );
    if (rows.length < 500) return pages;
  }
}

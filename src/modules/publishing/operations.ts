import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { contentSchema, topicSlugSchema, webUrlSchema } from "@/types/content";
import { adminDatabase } from "@/lib/firebase";
import { logInfo, logWarn } from "@/lib/logger";

type PublicPage = { slug: string; topic_slug: string };

/** Invalida todas las vistas que dependen del catalogo publicado. */
export function refreshPublicPages(pages: PublicPage[]): void {
  for (const page of pages) {
    revalidatePath(`/${page.slug}`);
    revalidatePath(`/tema/${page.topic_slug}`);
  }
  if (pages.length) {
    revalidatePath("/", "layout");
    revalidatePath("/sitemap.xml");
    revalidatePath("/feed.xml");
    revalidatePath("/llms.txt");
  }
}

const publishablePageSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  topic_slug: topicSlugSchema,
  content: contentSchema,
  page_sources: z.array(z.object({ title: z.string(), url: webUrlSchema, accessed_at: z.string() })),
  published_at: z.string().nullable(),
});

/** Publicacion explicita del administrador; no depende del cron, la fecha ni el revisor. */
export async function publishPageNow(pageId: string): Promise<{ status: "published" | "unavailable" | "invalid"; published: number }> {
  await requireAdmin();
  const id = z.uuid().parse(pageId);
  const database = adminDatabase();
  const result = await database.runTransaction(async (transaction) => {
    const reference = database.collection("pages").doc(id);
    const document = await transaction.get(reference);
    const status = document.get("status");
    if (!document.exists || !["scheduled", "review", "published"].includes(status))
      return { status: "unavailable" as const, page: null, published: 0 };
    const parsed = publishablePageSchema.safeParse(document.data());
    if (!parsed.success)
      return { status: "invalid" as const, page: null, published: 0 };
    const page = parsed.data;
    const urls = new Set(page.page_sources.map((source) => source.url));
    if (page.content.sections.some((section) => section.sourceUrls.some((url) => !urls.has(url))))
      return { status: "invalid" as const, page: null, published: 0 };
    const now = new Date().toISOString();
    const publicPage = { slug: page.slug, topic_slug: page.topic_slug };
    if (status === "published" && page.published_at && page.published_at <= now)
      return { status: "published" as const, page: publicPage, published: 0 };
    transaction.update(reference, {
      status: "published",
      published_at: page.published_at && page.published_at <= now ? page.published_at : now,
      updated_at: now,
      scheduled_at: null,
      auto_publish: false,
    });
    return { status: "published" as const, page: publicPage, published: 1 };
  });
  if (result.page) refreshPublicPages([result.page]);
  logInfo("publishing", "Publicacion inmediata", { pageId: id, status: result.status, published: result.published });
  return { status: result.status, published: result.published };
}

/**
 * Recupera programaciones antiguas vencidas; las nuevas generaciones ya se publican directamente.
 * @param pageId Articulo manual opcional, independiente del limite diario automatico.
 * @returns Numero de articulos publicados, como maximo uno.
 */
export async function publishDuePages(pageId?: string) {
  const database = adminDatabase();
  const pages = await database.runTransaction(async (transaction) => {
    const now = new Date().toISOString();
    const dailyReference = database.doc("site_settings/daily_publication");
    const today = now.slice(0, 10);
    if (
      !pageId &&
      (await transaction.get(dailyReference)).get("date") === today
    )
      return [];
    const requested = pageId
      ? await transaction.get(database.collection("pages").doc(pageId))
      : null;
    const scheduled = pageId
      ? {
          docs:
            requested?.exists &&
            requested.get("status") === "scheduled" &&
            requested.get("scheduled_at") <= now
              ? [requested]
              : [],
        }
      : await transaction.get(
          database
            .collection("pages")
            .where("status", "==", "scheduled")
            .where("scheduled_at", "<=", now)
            .orderBy("scheduled_at")
            .limit(5),
        );
    const published: { slug: string; topic_slug: string }[] = [];
    for (const document of scheduled.docs) {
      if (published.length) break;
      const parsed = publishablePageSchema.safeParse(document.data());
      if (!parsed.success) {
        logWarn("publishing", "Articulo programado antiguo invalido; no se publica", { pageId: document.id });
        continue;
      }
      const page = parsed.data;
      const urls = new Set(page.page_sources.map((source) => source.url));
      if (page.content.sections.some((section) => section.sourceUrls.some((url) => !urls.has(url)))) {
        logWarn("publishing", "Articulo programado antiguo con citas invalidas; no se publica", { pageId: document.id });
        continue;
      }
      transaction.update(document.ref, {
        status: "published",
        published_at: page.published_at && page.published_at <= now ? page.published_at : now,
        updated_at: now,
        scheduled_at: null,
        auto_publish: false,
      });
      published.push({ slug: page.slug, topic_slug: page.topic_slug });
    }
    if (published.length && !pageId)
      transaction.set(dailyReference, {
        date: today,
        slug: published[0].slug,
        published_at: now,
      });
    return published;
  });
  logInfo("publishing", "Publicacion ejecutada", {
    manualPageId: pageId,
    published: pages.map((page) => page.slug),
  });
  refreshPublicPages(pages);
  return { published: pages.length };
}

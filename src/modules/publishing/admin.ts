import "server-only";
import { z } from "zod";
import { adminDatabase } from "@/lib/firebase";
import { requireAdmin } from "@/lib/admin-auth";
import { contentSchema } from "@/types/content";
import { monitoredOperation } from "@/lib/monitoring/bots-monitor";

/** Listados privados acotados del catalogo, cola y consumo; sin exponer claves ni payloads. */
export async function getAdminDashboard() {
  await requireAdmin();
  const database = adminDatabase();
  const [pages, jobs, usage, metrics] = await Promise.all([
    database
      .collection("pages")
      .select("title", "status", "quality_score", "updated_at")
      .orderBy("updated_at", "desc")
      .limit(100)
      .get(),
    database
      .collection("generation_jobs")
      .select("status", "attempts", "error_message", "created_at")
      .orderBy("created_at", "desc")
      .limit(30)
      .get(),
    database
      .collection("ai_usage")
      .select("model", "input_tokens", "output_tokens", "created_at")
      .where("created_at", ">=", new Date(Date.now() - 86400_000).toISOString())
      .orderBy("created_at", "desc")
      .limit(1000)
      .get(),
    database
      .collection("metrics_daily")
      .select("impressions", "clicks", "date")
      .where(
        "date",
        ">=",
        new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10),
      )
      .limit(1000)
      .get(),
  ]);
  return {
    pages: z
      .array(
        z.object({
          id: z.string(),
          title: z.string(),
          status: z.string(),
          quality_score: z.number(),
          updated_at: z.string(),
        }),
      )
      .parse(
        pages.docs.map((document) => ({ ...document.data(), id: document.id })),
      ),
    jobs: z
      .array(
        z.object({
          id: z.string(),
          status: z.string(),
          attempts: z.number(),
          error_message: z.string().nullable(),
          created_at: z.string(),
        }),
      )
      .parse(
        jobs.docs.map((document) => ({ ...document.data(), id: document.id })),
      ),
    usage: z
      .array(
        z.object({
          model: z.string(),
          input_tokens: z.number(),
          output_tokens: z.number(),
          created_at: z.string(),
        }),
      )
      .parse(usage.docs.map((document) => document.data())),
    metrics: z
      .array(
        z.object({
          impressions: z.number(),
          clicks: z.number(),
          date: z.string(),
        }),
      )
      .parse(metrics.docs.map((document) => document.data())),
  };
}

/** Obtiene contenido completo y controles para consultar el contenido y sus avisos. */
export async function getReviewPage(id: string) {
  await requireAdmin();
  const document = await adminDatabase()
    .collection("pages")
    .doc(z.uuid().parse(id))
    .get();
  return document.exists
    ? z
        .object({
          id: z.string(),
          slug: z.string(),
          status: z.string(),
          content: contentSchema,
          last_reviewed_at: z.string().nullable().default(null),
          page_sources: z.array(
            z.object({
              title: z.string(),
              url: z.string(),
              accessed_at: z.string(),
            }),
          ),
          quality_checks: z.array(
            z.object({
              check: z.string(),
              passed: z.boolean(),
              details: z.string(),
            }),
          ),
        })
        .parse({ ...document.data(), id: document.id })
    : null;
}

/** Archiva una pagina sin borrar su historial y devuelve la URL que debe invalidarse. */
export async function archiveReviewedPage(id: string): Promise<string> {
  await requireAdmin();
  const pageId = z.uuid().parse(id);
  return monitoredOperation("archive_article", async () => {
    const database = adminDatabase();
    return database.runTransaction(async (transaction) => {
      const reference = database.collection("pages").doc(pageId);
      const page = await transaction.get(reference);
      if (!page.exists) throw new Error("No se pudo archivar");
      const slug = z.string().parse(page.get("slug"));
      transaction.update(reference, {
        status: "archived",
        updated_at: new Date().toISOString(),
      });
      return slug;
    });
  });
}

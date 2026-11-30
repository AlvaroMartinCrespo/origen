import "server-only";
import { z } from "zod";
import { FieldPath } from "firebase-admin/firestore";
import { adminDatabase } from "@/lib/firebase";
import { requireAdmin } from "@/lib/admin-auth";
import { contentSchema } from "@/types/content";
import { monitoredOperation } from "@/lib/monitoring/bots-monitor";

const ADMIN_BATCH_SIZE = 10;
const cursorSchema = z.object({
  date: z.string().min(1).max(100),
  id: z.string().min(1).max(1500).refine((id) => !id.includes("/")),
});
export type AdminCursor = z.infer<typeof cursorSchema>;

const adminPageSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: z.string(),
  quality_score: z.number(),
  updated_at: z.string(),
});
const adminJobSchema = z.object({
  id: z.string(),
  status: z.string(),
  attempts: z.number(),
  error_message: z.string().nullable(),
  created_at: z.string(),
});
export type AdminPageRow = z.infer<typeof adminPageSchema>;
export type AdminJobRow = z.infer<typeof adminJobSchema>;
export type AdminBatch<T> = { rows: T[]; nextCursor: AdminCursor | null };

/** Lee diez documentos y uno adicional para saber si queda otra pagina.
 * El ID desempata las fechas iguales y el cursor evita releer las filas anteriores. */
async function readAdminBatch<T>(
  collection: "pages" | "generation_jobs",
  dateField: "updated_at" | "created_at",
  fields: string[],
  parse: (value: unknown) => T,
  after?: AdminCursor,
): Promise<AdminBatch<T>> {
  let query = adminDatabase()
    .collection(collection)
    .select(...fields)
    .orderBy(dateField, "desc")
    .orderBy(FieldPath.documentId(), "desc");
  if (after) {
    const cursor = cursorSchema.parse(after);
    query = query.startAfter(cursor.date, cursor.id);
  }
  const result = await query.limit(ADMIN_BATCH_SIZE + 1).get();
  const visible = result.docs.slice(0, ADMIN_BATCH_SIZE);
  const last = visible.at(-1);
  return {
    rows: visible.map((document) => parse({ ...document.data(), id: document.id })),
    nextCursor: result.docs.length > ADMIN_BATCH_SIZE && last
      ? { date: z.string().parse(last.get(dateField)), id: last.id }
      : null,
  };
}

function readAdminPages(after?: AdminCursor) {
  return readAdminBatch("pages", "updated_at", ["title", "status", "quality_score", "updated_at"], (value) => adminPageSchema.parse(value), after);
}
function readAdminJobs(after?: AdminCursor) {
  return readAdminBatch("generation_jobs", "created_at", ["status", "attempts", "error_message", "created_at"], (value) => adminJobSchema.parse(value), after);
}

/** Cada lectura solicitada desde el navegador verifica la sesion. */
export async function getAdminPages(after: AdminCursor): Promise<AdminBatch<AdminPageRow>> {
  await requireAdmin();
  return readAdminPages(cursorSchema.parse(after));
}
export async function getAdminJobs(after: AdminCursor): Promise<AdminBatch<AdminJobRow>> {
  await requireAdmin();
  return readAdminJobs(cursorSchema.parse(after));
}

/** Primer bloque de cada listado privado, sin consultas de metricas ni consumo. */
export async function getAdminDashboard() {
  await requireAdmin();
  const [pages, jobs] = await Promise.all([readAdminPages(), readAdminJobs()]);
  return {
    pages: pages.rows,
    jobs: jobs.rows,
    pagesCursor: pages.nextCursor,
    jobsCursor: jobs.nextCursor,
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

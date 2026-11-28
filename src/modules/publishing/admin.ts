import "server-only";
import { z } from "zod";
import { adminDatabase } from "@/lib/supabase";
import { requireAdmin } from "@/lib/admin-auth";
import { contentSchema } from "@/types/content";

/** Listados privados acotados del catalogo, cola y consumo; sin exponer claves ni payloads. */
export async function getAdminDashboard() {
  await requireAdmin();
  const database = adminDatabase();
  const [pages, jobs, usage, metrics] = await Promise.all([
    database
      .from("pages")
      .select("id,title,status,quality_score,updated_at")
      .order("updated_at", { ascending: false })
      .limit(100),
    database
      .from("generation_jobs")
      .select("id,status,attempts,error_message,created_at")
      .order("created_at", { ascending: false })
      .limit(30),
    database
      .from("ai_usage")
      .select("model,input_tokens,output_tokens,created_at")
      .gte("created_at", new Date(Date.now() - 86400_000).toISOString())
      .order("created_at", { ascending: false })
      .limit(1000),
    database
      .from("metrics_daily")
      .select("impressions,clicks,date")
      .gte(
        "date",
        new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10),
      )
      .limit(1000),
  ]);
  if ([pages, jobs, usage, metrics].some((result) => result.error))
    throw new Error("No se pudo cargar el panel");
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
      .parse(pages.data),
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
      .parse(jobs.data),
    usage: z
      .array(
        z.object({
          model: z.string(),
          input_tokens: z.number(),
          output_tokens: z.number(),
          created_at: z.string(),
        }),
      )
      .parse(usage.data),
    metrics: z
      .array(
        z.object({
          impressions: z.number(),
          clicks: z.number(),
          date: z.string(),
        }),
      )
      .parse(metrics.data),
  };
}

/** Obtiene contenido completo y controles para que la aprobacion no sea a ciegas. */
export async function getReviewPage(id: string) {
  await requireAdmin();
  const { data, error } = await adminDatabase()
    .from("pages")
    .select(
      "id,slug,status,content,page_sources(title,url,accessed_at),quality_checks(check,passed,details)",
    )
    .eq("id", z.uuid().parse(id))
    .maybeSingle();
  if (error) throw new Error("No se pudo leer la revision", { cause: error });
  return data
    ? z
        .object({
          id: z.string(),
          slug: z.string(),
          status: z.string(),
          content: contentSchema,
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
        .parse(data)
    : null;
}

/** Programa una revision autenticada; SQL decide si los controles permiten aprobar. */
export async function approveReviewedPage(
  id: string,
  reviewer: string,
): Promise<boolean> {
  await requireAdmin();
  const { error } = await adminDatabase().rpc("approve_page", {
    p_page_id: z.uuid().parse(id),
    p_reviewer: z.string().trim().min(3).max(100).parse(reviewer),
  });
  return !error;
}

/** Archiva una pagina sin borrar su historial y devuelve la URL que debe invalidarse. */
export async function archiveReviewedPage(id: string): Promise<string> {
  await requireAdmin();
  const { data, error } = await adminDatabase()
    .from("pages")
    .update({ status: "archived", updated_at: new Date().toISOString() })
    .eq("id", z.uuid().parse(id))
    .select("slug")
    .single();
  if (error) throw new Error("No se pudo archivar");
  return z.object({ slug: z.string() }).parse(data).slug;
}

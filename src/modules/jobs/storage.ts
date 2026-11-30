import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { adminDatabase, documentKey } from "@/lib/firebase";
import { pipelineConfig } from "@/config/pipeline";
import { env } from "@/lib/env";
import type { evaluateQuality } from "@/modules/quality";
import { contentSchema, type ArticleContent, type SourceMaterial } from "@/types/content";

/** Contrato de un trabajo reclamado; el token cerca cada escritura posterior. */
const claimedJobSchema = z.object({
  id: z.string(),
  attempts: z.number().int().positive(),
  claim_token: z.uuid(),
  payload: z.unknown(),
  prompt_version: z.string(),
});

/** Datos privados necesarios para ejecutar una reclamacion vigente. */
export type ClaimedJob = z.infer<typeof claimedJobSchema>;

/** Datos completos que se guardan junto al articulo en una sola transaccion. */
export interface GenerationCompletion {
  /** Slug definitivo derivado del tema encolado. */
  slug: string;
  /** Hub editorial validado. */
  topicSlug: string;
  /** Respuesta del proveedor ya validada. */
  content: ArticleContent;
  /** Evidencias recuperadas; el texto original no se publica. */
  sources: SourceMaterial[];
  /** Controles editoriales auditables, sin aprobacion humana. */
  quality: ReturnType<typeof evaluateQuality>;
}

/** Resultado de una generacion persistida correctamente. */
export interface CompletedGeneration {
  status: "published";
  pageId: string;
  score: number;
}

/** Historial reciente para comparar asuntos y enfoques sin otra peticion de IA. */
export async function existingEditorialHistory(): Promise<{ title: string; summary: string }[]> {
  const pages = await adminDatabase()
    .collection("pages")
    .orderBy("created_at", "desc")
    .limit(500)
    .select("status", "title", "content.answerSummary")
    .get();
  return pages.docs
    .filter((page) => page.get("status") !== "archived")
    .map((page) => ({
      title: z.string().parse(page.get("title")),
      summary: z.string().catch("").parse(page.get("content.answerSummary")),
    }));
}

/**
 * Reclama atomicamente un trabajo pendiente o caducado con cercado de reintentos.
 * @param jobId Identificador opcional que limita la reclamacion a una solicitud concreta.
 * @returns Trabajo reclamado o null si no hay uno elegible.
 */
export async function claimGenerationJob(
  jobId?: string,
): Promise<ClaimedJob | null> {
  const database = adminDatabase();
  return database.runTransaction(async (transaction) => {
    const now = new Date().toISOString();
    const jobs = database.collection("generation_jobs");
    const requested = jobId ? await transaction.get(jobs.doc(jobId)) : null;
    const pending = jobId
      ? { docs: [] }
      : await transaction.get(
          jobs
            .where("status", "==", "pending")
            .where("run_after", "<=", now)
            .orderBy("run_after")
            .limit(20),
        );
    const expired = jobId
      ? { docs: [] }
      : await transaction.get(
          jobs
            .where("status", "==", "running")
            .where(
              "locked_at",
              "<=",
              new Date(Date.now() - 600_000).toISOString(),
            )
            .orderBy("locked_at")
            .limit(20),
        );
    const manual =
      requested?.exists &&
      ((requested.get("status") === "pending" &&
        requested.get("run_after") <= now) ||
        (requested.get("status") === "running" &&
          requested.get("locked_at") <=
            new Date(Date.now() - 600_000).toISOString()))
        ? [requested]
        : [];
    const candidates = [...manual, ...pending.docs, ...expired.docs].sort(
      (left, right) =>
        String(left.get("run_after")).localeCompare(
          String(right.get("run_after")),
        ),
    );
    for (const candidate of candidates) {
      if (candidate.get("attempts") >= pipelineConfig.maxAttempts) {
        transaction.update(candidate.ref, {
          status: "failed",
          error_message: "Intentos agotados",
        });
      }
    }
    const selected = candidates.find(
      (candidate) => candidate.get("attempts") < pipelineConfig.maxAttempts,
    );
    if (!selected) return null;
    const claimed = claimedJobSchema.parse({
      ...selected.data(),
      id: selected.id,
      attempts: selected.get("attempts") + 1,
      claim_token: randomUUID(),
    });
    transaction.update(selected.ref, {
      status: "running",
      attempts: claimed.attempts,
      claim_token: claimed.claim_token,
      locked_at: now,
    });
    return claimed;
  });
}

/**
 * Reserva cuota global antes de llamar a IA; serializa el presupuesto diario y por minuto.
 * @param clock Reloj sustituible sin alterar los temporizadores internos de Firestore.
 */
export async function reserveAIRequest(
  job: ClaimedJob,
  perMinute: number,
  perDay: number,
  clock: () => number = Date.now,
): Promise<string | null> {
  const database = adminDatabase();
  return database.runTransaction(async (transaction) => {
    const jobRef = database.collection("generation_jobs").doc(job.id);
    const budgetRef = database.collection("site_settings").doc("ai_budget");
    const currentJob = await transaction.get(jobRef);
    const budget = await transaction.get(budgetRef);
    if (
      currentJob.get("status") !== "running" ||
      currentJob.get("claim_token") !== job.claim_token
    ) {
      throw new Error("Reclamacion caducada");
    }
    const currentTime = clock();
    const now = new Date(currentTime).toISOString();
    const currentDay = now.slice(0, 10);
    const minuteStart = currentTime - 60_000;
    const reservations = z
      .array(z.object({ id: z.string(), created_at: z.string() }))
      .parse(budget.get("reservations") ?? [])
      .filter(
        (entry) =>
          entry.created_at.startsWith(currentDay) ||
          Date.parse(entry.created_at) > minuteStart,
      );
    if (
      reservations.filter((entry) => entry.created_at.startsWith(currentDay))
        .length >= perDay ||
      reservations.filter((entry) => Date.parse(entry.created_at) > minuteStart)
        .length >= perMinute
    )
      return null;
    const id = randomUUID();
    transaction.set(budgetRef, {
      reservations: [...reservations, { id, created_at: now }],
    });
    transaction.create(database.collection("ai_usage").doc(id), {
      job_id: job.id,
      model: env.GEMINI_MODEL,
      created_at: now,
      input_tokens: 0,
      output_tokens: 0,
    });
    return id;
  });
}

/** Actualiza solo la reclamacion vigente; un worker antiguo no modifica al nuevo. */
export async function updateClaimedJob(
  job: ClaimedJob,
  values: Record<string, unknown>,
): Promise<boolean> {
  const database = adminDatabase();
  return database.runTransaction(async (transaction) => {
    const reference = database.collection("generation_jobs").doc(job.id);
    const current = await transaction.get(reference);
    if (
      current.get("status") !== "running" ||
      current.get("claim_token") !== job.claim_token
    )
      return false;
    transaction.update(reference, values);
    return true;
  });
}

/** Guarda articulo, revision, slug y finalizacion; todas las solicitudes se publican atomicamente. */
export async function completeGeneration(
  job: ClaimedJob,
  input: GenerationCompletion,
): Promise<CompletedGeneration> {
  const database = adminDatabase();
  const pageId = randomUUID();
  return database.runTransaction<CompletedGeneration>(async (transaction) => {
    const jobRef = database.collection("generation_jobs").doc(job.id);
    const slugRef = database
      .collection("page_slugs")
      .doc(documentKey(input.slug));
    const current = await transaction.get(jobRef);
    const slug = await transaction.get(slugRef);
    if (
      current.get("status") !== "running" ||
      current.get("claim_token") !== job.claim_token
    )
      throw new Error("Reclamacion caducada");
    if (slug.exists) throw new Error("Slug ya existente");
    const urls = new Set(input.sources.map((source) => source.url));
    if (!contentSchema.safeParse(input.content).success || input.content.sections.some((section) => section.sourceUrls.some((url) => !urls.has(url))))
      throw new Error("Contenido o referencias no validos para publicar");
    const status = "published" as const;
    const now = new Date().toISOString();
    const pageRef = database.collection("pages").doc(pageId);
    transaction.create(pageRef, {
      id: pageId,
      slug: input.slug,
      title: input.content.title,
      content: input.content,
      topic_slug: input.topicSlug,
      status,
      quality_score: input.quality.score,
      quality_checks: input.quality.checks,
      page_sources: input.sources.map((source) => ({
        title: source.title,
        url: source.url,
        accessed_at: source.accessedAt,
      })),
      created_at: now,
      updated_at: now,
      published_at: now,
      scheduled_at: null,
      auto_publish: false,
      last_reviewed_at: null,
      reviewed_by: null,
    });
    transaction.create(pageRef.collection("revisions").doc(randomUUID()), {
      content: input.content,
      prompt_version: job.prompt_version,
      created_at: now,
    });
    transaction.create(slugRef, { page_id: pageId });
    transaction.update(jobRef, {
      status: "completed",
      completed_at: now,
      error_message: null,
      page_id: pageId,
    });
    return { status, pageId, score: input.quality.score };
  });
}

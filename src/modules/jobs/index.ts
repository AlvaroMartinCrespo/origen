import "server-only";
import { z } from "zod";
import { adminDatabase, documentKey } from "@/lib/firebase";
import { env } from "@/lib/env";
import { slugify } from "@/lib/text";
import { pipelineConfig } from "@/config/pipeline";
import { logError, logInfo, logWarn, redact } from "@/lib/logger";
import { getAIProvider } from "@/providers/ai";
import { buildBrief } from "@/modules/generation";
import { evaluateQuality } from "@/modules/quality";
import { topicSlugSchema, type SourceMaterial } from "@/types/content";
import {
  claimGenerationJob,
  completeGeneration,
  type CompletedGeneration,
  existingEditorialHistory,
  reserveAIRequest,
  updateClaimedJob,
} from "./storage";
import { jobPayloadSchema } from "./payload";

export { jobPayloadSchema } from "./payload";

/** Resultado explicito: pageId solo existe si se ha guardado un articulo. */
export type GenerationJobResult =
  | CompletedGeneration
  | { status: "idle" }
  | { status: "deferred" }
  | { status: "retry-or-failed"; jobId: string; retry: boolean };

/**
 * Encola idempotentemente por slug sin sobrescribir trabajos existentes.
 * @param dailyDate Dia UTC opcional para reservar una sola seleccion editorial diaria.
 */
export async function enqueueGeneration(
  title: string,
  topicSlug: string,
  sources: SourceMaterial[],
  dailyDate?: string,
) {
  if (dailyDate) z.iso.date().parse(dailyDate);
  const payload = jobPayloadSchema.parse({ title, topicSlug, sources, publishImmediately: true });
  buildBrief(title, topicSlug, sources, []);
  const database = adminDatabase();
  const reference = database
    .collection("generation_jobs")
    .doc(documentKey(slugify(title)));
  const dailyReference = database.doc("site_settings/daily_discovery");
  const queued = await database.runTransaction(async (transaction) => {
    if (
      dailyDate &&
      (await transaction.get(dailyReference)).get("date") === dailyDate
    )
      return false;
    if ((await transaction.get(reference)).exists) return false;
    transaction.create(reference, {
      type: "generate",
      dedupe_key: slugify(title),
      payload,
      prompt_version: pipelineConfig.promptVersion,
      model: env.GEMINI_MODEL,
      status: "pending",
      attempts: 0,
      run_after: new Date().toISOString(),
      created_at: new Date().toISOString(),
      claim_token: null,
      locked_at: null,
      error_message: null,
    });
    if (dailyDate)
      transaction.set(dailyReference, {
        date: dailyDate,
        job_id: reference.id,
        created_at: new Date().toISOString(),
      });
    return true;
  });
  return { queued, slug: slugify(title) };
}

/**
 * Ejecuta una generacion respetando las cuotas y los reintentos compartidos.
 * @param jobId Identificador opcional del unico trabajo solicitado (manual o diario).
 * @returns Estado de generacion e identificador del articulo cuando se ha creado.
 */
export async function runGenerationJob(
  jobId?: string,
): Promise<GenerationJobResult> {
  const database = adminDatabase();
  const scope = "generation";
  const job = await claimGenerationJob(jobId);
  if (!job) {
    logWarn(
      scope,
      "No hay ningun trabajo elegible (pendiente y vencido, o ya reclamado)",
      {
        jobId,
      },
    );
    return { status: "idle" };
  }
  logInfo(scope, "Trabajo reclamado", {
    jobId: job.id,
    attempt: job.attempts,
    maxAttempts: pipelineConfig.maxAttempts,
  });
  try {
    const payload = jobPayloadSchema.parse(job.payload);
    const history = await existingEditorialHistory();
    const titles = history.map((entry) => entry.title);
    const brief = buildBrief(
      payload.title,
      payload.topicSlug,
      payload.topicSlug === "actualidad" ? [] : payload.sources,
      titles,
      job.attempts,
    );
    brief.recentArticles = history.slice(0, 40).map((entry) => ({ ...entry, summary: entry.summary.slice(0, 300) }));
    const provider = getAIProvider();
    const usageId = await reserveAIRequest(
      job,
      provider.limits.requestsPerMinute,
      provider.limits.requestsPerDay,
    );
    if (!usageId) {
      logWarn(scope, "Cuota de IA agotada; el trabajo se pospone un minuto", {
        jobId: job.id,
      });
      await updateClaimedJob(job, {
        status: "pending",
        attempts: job.attempts - 1,
        run_after: new Date(Date.now() + 60_000).toISOString(),
        error_message: "Cuota pendiente; reintentar en la siguiente ejecucion",
      });
      return { status: "deferred" };
    }
    logInfo(scope, "Llamando al proveedor de IA", {
      jobId: job.id,
      provider: provider.name,
      model: env.GEMINI_MODEL,
      sources: brief.sources.length,
    });
    const output = await provider.generate(brief);
    logInfo(scope, "Respuesta de IA recibida y validada", {
      jobId: job.id,
      title: output.content.title,
      inputTokens: output.inputTokens,
      outputTokens: output.outputTokens,
    });
    await database.collection("ai_usage").doc(usageId).update({
      input_tokens: output.inputTokens,
      output_tokens: output.outputTokens,
    });
    const sources = brief.sources;
    const quality = evaluateQuality(output.content, sources, titles, history.map((entry) => entry.summary));
    const slug = slugify(output.content.title);
    if (!slug)
      throw new Error("El titulo generado no permite crear una URL valida");
    if (quality.checks.some((check) => check.check === "duplicate" && !check.passed))
      throw new Error("Contenido demasiado similar a otro articulo; elegir un enfoque distinto");
    const failedChecks = quality.checks.filter((check) => !check.passed);
    if (failedChecks.length)
      logWarn(
        scope,
        "Controles editoriales no superados; quedan registrados como avisos",
        {
          jobId: job.id,
          score: quality.score,
          failed: failedChecks.map(
            (check) => `${check.check}: ${check.details}`,
          ),
        },
      );
    const topicSlug = topicSlugSchema.parse(output.topicSlug ?? payload.topicSlug);
    const completed = await completeGeneration(job, {
      slug,
      topicSlug,
      content: output.content,
      sources,
      quality,
    });
    // El articulo ya se ha confirmado; un fallo de cache no debe reintentar Gemini.
    if (completed.status === "published") {
      try {
        const { refreshPublicPages } = await import("@/modules/publishing/operations");
        refreshPublicPages([{ slug, topic_slug: topicSlug }]);
      } catch (error) {
        logError(scope, error, { jobId: job.id, phase: "revalidation" });
      }
    }
    logInfo(scope, "Articulo guardado", { jobId: job.id, ...completed });
    return completed;
  } catch (error) {
    const message = error instanceof Error ? redact(error.message) : "Fallo no identificado";
    // Los fallos de configuración no deben consumir más peticiones automáticamente.
    const permanent = /Gemini HTTP (400|401|403|404)\b|limit:\s*0\b|"quotaValue"\s*:\s*"?0"?\b/i.test(message);
    const willRetry = !permanent && job.attempts < pipelineConfig.maxAttempts;
    const quotaDelay = /Gemini HTTP 429\b/.test(message) ? 15 * 60_000 : 0;
    logError(scope, error, {
      jobId: job.id,
      attempt: job.attempts,
      maxAttempts: pipelineConfig.maxAttempts,
      outcome: willRetry ? "reintento programado" : "trabajo fallido",
    });
    await updateClaimedJob(job, {
      status: willRetry ? "pending" : "failed",
      run_after: new Date(
        Date.now() +
          Math.max(quotaDelay, pipelineConfig.retryBaseSeconds * 2 ** (job.attempts - 1) * 1000),
      ).toISOString(),
      error_message:
        message.slice(0, 4000),
    });
    return { status: "retry-or-failed", jobId: job.id, retry: willRetry };
  }
}

/** Ejecuta exclusivamente la reserva del dia, sin consultar la cola historica ni sus indices. */
export async function runDailyGenerationJob(jobId: string): Promise<GenerationJobResult | { status: "already-published" | "daily-in-progress" | "daily-failed"; jobId: string }> {
  if (!jobId) throw new Error("Falta el identificador de la reserva editorial diaria");
  const result = await runGenerationJob(jobId);
  if (result.status !== "idle") return result;
  const job = await adminDatabase().collection("generation_jobs").doc(jobId).get();
  if (job.get("status") === "completed" && typeof job.get("page_id") === "string")
    return { status: "already-published", jobId };
  if (job.get("status") === "running") return { status: "daily-in-progress", jobId };
  if (job.get("status") === "pending") return { status: "deferred" };
  logWarn("generation", "La reserva diaria no esta disponible para generar", { jobId, state: job.get("status") });
  return { status: "daily-failed", jobId };
}

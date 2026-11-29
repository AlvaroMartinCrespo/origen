import "server-only";
import { z } from "zod";
import { adminDatabase, documentKey } from "@/lib/firebase";
import { env } from "@/lib/env";
import { slugify } from "@/lib/text";
import { pipelineConfig } from "@/config/pipeline";
import { logError, logInfo, logWarn } from "@/lib/logger";
import { getAIProvider } from "@/providers/ai";
import { buildBrief } from "@/modules/generation";
import { evaluateQuality } from "@/modules/quality";
import {
  topicSlugSchema,
  webUrlSchema,
  type SourceMaterial,
} from "@/types/content";
import {
  claimGenerationJob,
  completeGeneration,
  existingTitles,
  reserveAIRequest,
  updateClaimedJob,
} from "./storage";

/** Contrato persistido del payload, tambien validado al recuperar trabajos. */
export const jobPayloadSchema = z.object({
  title: z.string().min(12).max(200),
  topicSlug: topicSlugSchema,
  sources: z
    .array(
      z.object({
        title: z.string(),
        url: webUrlSchema,
        text: z.string().min(100).max(pipelineConfig.sourceMaxCharacters),
        accessedAt: z.iso.datetime(),
      }),
    )
    .max(8),
});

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
  const payload = jobPayloadSchema.parse({ title, topicSlug, sources });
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
 * @param jobId Identificador opcional del unico trabajo manual que puede ejecutarse.
 * @returns Estado de generacion e identificador del articulo cuando se ha creado.
 */
export async function runGenerationJob(jobId?: string) {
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
    const titles = await existingTitles();
    const brief = buildBrief(
      payload.title,
      payload.topicSlug,
      payload.sources,
      titles,
    );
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
      sources: payload.sources.length,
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
    const quality = evaluateQuality(output.content, payload.sources, titles);
    const slug = slugify(output.content.title);
    if (!slug)
      throw new Error("El titulo generado no permite crear una URL valida");
    const citedSources = payload.sources.filter((source) =>
      output.content.sections.some((section) =>
        section.sourceUrls.includes(source.url),
      ),
    );
    if (brief.autonomous)
      quality.checks.push({
        check: "current_sources",
        passed: citedSources.length > 0,
        details:
          "La seleccion autonoma necesita citar al menos una fuente recuperada para publicarse sin revision",
      });
    const failedChecks = quality.checks.filter((check) => !check.passed);
    if (failedChecks.length)
      logWarn(
        scope,
        "Controles de calidad no superados; el articulo ira a revision",
        {
          jobId: job.id,
          score: quality.score,
          failed: failedChecks.map(
            (check) => `${check.check}: ${check.details}`,
          ),
        },
      );
    const completed = await completeGeneration(job, {
      slug,
      topicSlug: topicSlugSchema.parse(output.topicSlug ?? payload.topicSlug),
      content: output.content,
      sources: brief.autonomous ? citedSources : payload.sources,
      quality,
    });
    logInfo(scope, "Articulo guardado", { jobId: job.id, ...completed });
    return completed;
  } catch (error) {
    const willRetry = job.attempts < pipelineConfig.maxAttempts;
    logError(scope, error, {
      jobId: job.id,
      attempt: job.attempts,
      maxAttempts: pipelineConfig.maxAttempts,
      outcome: willRetry ? "reintento programado" : "trabajo fallido",
    });
    await updateClaimedJob(job, {
      status: job.attempts >= pipelineConfig.maxAttempts ? "failed" : "pending",
      run_after: new Date(
        Date.now() +
          pipelineConfig.retryBaseSeconds * 2 ** (job.attempts - 1) * 1000,
      ).toISOString(),
      error_message:
        error instanceof Error
          ? error.message.slice(0, 500)
          : "Fallo no identificado",
    });
    return { status: "retry-or-failed", jobId: job.id };
  }
}

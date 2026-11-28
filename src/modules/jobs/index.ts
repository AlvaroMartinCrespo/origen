import "server-only";
import { z } from "zod";
import { adminDatabase } from "@/lib/supabase";
import { env } from "@/lib/env";
import { slugify } from "@/lib/text";
import { pipelineConfig } from "@/config/pipeline";
import { getAIProvider } from "@/providers/ai";
import { buildBrief } from "@/modules/generation";
import { evaluateQuality } from "@/modules/quality";
import { webUrlSchema, type SourceMaterial } from "@/types/content";

/** Contrato persistido del payload, tambien validado al recuperar trabajos. */
export const jobPayloadSchema = z.object({
  title: z.string().min(12).max(200),
  topicSlug: z.string(),
  sources: z
    .array(
      z.object({
        title: z.string(),
        url: webUrlSchema,
        text: z.string().min(100).max(pipelineConfig.sourceMaxCharacters),
        accessedAt: z.iso.datetime(),
      }),
    )
    .min(1)
    .max(8),
});

/** Encola idempotentemente por slug sin sobrescribir trabajos existentes. */
export async function enqueueGeneration(
  title: string,
  topicSlug: string,
  sources: SourceMaterial[],
) {
  const payload = jobPayloadSchema.parse({ title, topicSlug, sources });
  buildBrief(title, topicSlug, sources, []);
  const { error } = await adminDatabase()
    .from("generation_jobs")
    .upsert(
      {
        type: "generate",
        dedupe_key: slugify(title),
        payload,
        prompt_version: pipelineConfig.promptVersion,
        model: env.GEMINI_MODEL,
      },
      { onConflict: "dedupe_key", ignoreDuplicates: true },
    );
  if (error) throw new Error("No se pudo encolar el tema", { cause: error });
  return { queued: true, slug: slugify(title) };
}

/** Resuelve errores de PostgREST sin ignorar escrituras fallidas. */
function assertWrite(error: unknown): void {
  if (error) throw new Error("Fallo al persistir el trabajo", { cause: error });
}

/** Ejecuta como maximo una generacion con cuota atomica y reintentos cercados. */
export async function runGenerationJob() {
  const database = adminDatabase();
  const { data: claimed, error: claimError } = await database.rpc(
    "claim_generation_job",
    { max_attempts: pipelineConfig.maxAttempts },
  );
  assertWrite(claimError);
  const jobs = z
    .array(
      z.object({
        id: z.string().uuid(),
        attempts: z.number(),
        claim_token: z.string().uuid(),
        payload: z.unknown(),
        prompt_version: z.string(),
      }),
    )
    .parse(claimed);
  const job = jobs[0];
  if (!job) return { status: "idle" };
  try {
    const payload = jobPayloadSchema.parse(job.payload);
    const { data: titles, error: titlesError } = await database
      .from("pages")
      .select("title")
      .neq("status", "archived")
      .order("created_at", { ascending: false })
      .limit(500);
    assertWrite(titlesError);
    const existingTitles = z
      .array(z.object({ title: z.string() }))
      .parse(titles)
      .map((page) => page.title);
    const brief = buildBrief(
      payload.title,
      payload.topicSlug,
      payload.sources,
      existingTitles,
    );
    const provider = getAIProvider();
    const { data: usageId, error: reserveError } = await database.rpc(
      "reserve_ai_request",
      {
        p_job_id: job.id,
        p_model: env.GEMINI_MODEL,
        per_minute: provider.limits.requestsPerMinute,
        per_day: provider.limits.requestsPerDay,
      },
    );
    assertWrite(reserveError);
    if (!usageId) {
      const { error } = await database
        .from("generation_jobs")
        .update({
          status: "pending",
          attempts: job.attempts - 1,
          run_after: new Date(Date.now() + 60_000).toISOString(),
          error_message:
            "Cuota pendiente; reintentar en la siguiente ejecucion",
        })
        .eq("id", job.id)
        .eq("claim_token", job.claim_token);
      assertWrite(error);
      return { status: "deferred" };
    }
    const output = await provider.generate(brief);
    const { error: usageError } = await database
      .from("ai_usage")
      .update({
        input_tokens: output.inputTokens,
        output_tokens: output.outputTokens,
      })
      .eq("id", usageId);
    assertWrite(usageError);
    const quality = evaluateQuality(
      output.content,
      payload.sources,
      existingTitles,
    );
    const { data: pageId, error: completeError } = await database.rpc(
      "complete_generation",
      {
        p_job_id: job.id,
        p_claim_token: job.claim_token,
        p_slug: slugify(payload.title),
        p_topic: payload.topicSlug,
        p_content: output.content,
        p_sources: payload.sources.map(({ title, url, accessedAt }) => ({
          title,
          url,
          accessedAt,
        })),
        p_checks: quality.checks,
        p_score: quality.score,
        p_prompt_version: job.prompt_version,
      },
    );
    assertWrite(completeError);
    return { status: "review", pageId, score: quality.score };
  } catch (error) {
    const { error: updateError } = await database
      .from("generation_jobs")
      .update({
        status:
          job.attempts >= pipelineConfig.maxAttempts ? "failed" : "pending",
        run_after: new Date(
          Date.now() +
            pipelineConfig.retryBaseSeconds * 2 ** (job.attempts - 1) * 1000,
        ).toISOString(),
        error_message:
          error instanceof Error
            ? error.message.slice(0, 500)
            : "Fallo no identificado",
      })
      .eq("id", job.id)
      .eq("claim_token", job.claim_token)
      .eq("status", "running");
    assertWrite(updateError);
    return { status: "retry-or-failed", jobId: job.id };
  }
}

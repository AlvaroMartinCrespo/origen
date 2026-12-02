import { logError, logInfo, logWarn } from "@/lib/logger";
import { cronResponse } from "@/lib/http";
import { monitoredOperation } from "@/lib/monitoring/bots-monitor";
import { discoverTopics } from "@/modules/discovery";
import { runDailyGenerationJob } from "@/modules/jobs";
import { publishDuePages } from "@/modules/publishing";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

/** Ejecuta la reserva del dia, independientemente de trabajos historicos fallidos. */
export async function GET(request: Request) {
  return cronResponse(request, async () => {
    const discovery = await monitoredOperation("discover_topics", discoverTopics);
    logInfo("cron", "Reserva editorial diaria", { jobId: discovery.jobId, queued: discovery.queued });
    const generation = await monitoredOperation("generate_article", () => runDailyGenerationJob(discovery.jobId));
    // Las publicaciones nuevas ya estan guardadas. La recuperacion de programaciones
    // antiguas es opcional: si falla solo se registra en los logs privados y no se
    // envia al monitor, porque no impide que el pipeline diario funcione.
    let historicalPublished = 0;
    try {
      const publication = await publishDuePages();
      historicalPublished = publication.published;
    } catch (error) {
      logError("cron", error, { phase: "historical-publication", jobId: discovery.jobId });
    }
    const published = historicalPublished + Number(generation.status === "published");
    const result = {
      jobId: discovery.jobId,
      generationStatus: generation.status,
      discovered: discovery.discovered,
      queued: discovery.queued,
      published,
      status: generation.status,
    };
    if (generation.status === "published") logInfo("cron", "Generacion diaria publicada", result);
    else if (generation.status === "already-published") logInfo("cron", "La publicacion diaria ya existe", result);
    else logWarn("cron", "El cron se ejecuto, pero no genero una nueva publicacion", result);
    return result;
  }, "daily_editorial_pipeline");
}

import { cronResponse } from "@/lib/http";
import { monitoredOperation } from "@/lib/monitoring/bots-monitor";
import { discoverTopics } from "@/modules/discovery";
import { runGenerationJob } from "@/modules/jobs";
import { publishDuePages } from "@/modules/publishing";

export const maxDuration = 120;

/** Ejecuta la seleccion, generacion con publicacion directa y recuperacion historica bajo una sola tarea diaria autenticada. */
export async function GET(request: Request) {
  return cronResponse(
    request,
    async () => {
      const discovery = await monitoredOperation(
        "discover_topics",
        discoverTopics,
      );
      const generation = await monitoredOperation(
        "generate_article",
        runGenerationJob,
      );
      const publication = await monitoredOperation(
        "publish_articles",
        publishDuePages,
      );
      const published = publication.published + Number(generation.status === "published");
      return {
        discovered: discovery.discovered,
        queued: discovery.queued,
        published,
        status: published ? "published" : generation.status,
      };
    },
    "daily_editorial_pipeline",
  );
}

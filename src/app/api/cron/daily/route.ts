import { cronResponse } from "@/lib/http";
import { monitoredOperation } from "@/lib/monitoring/bots-monitor";
import { discoverTopics } from "@/modules/discovery";
import { runGenerationJob } from "@/modules/jobs";
import { publishDuePages } from "@/modules/publishing";

export const maxDuration = 120;

/** Ejecuta la seleccion, generacion y publicacion en orden bajo una sola tarea diaria autenticada. */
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
      return {
        discovered: discovery.discovered,
        queued: discovery.queued,
        published: publication.published,
        status: publication.published ? "published" : generation.status,
      };
    },
    "daily_editorial_pipeline",
  );
}

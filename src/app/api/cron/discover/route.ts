import { cronResponse } from "@/lib/http";
import { discoverTopics } from "@/modules/discovery";

export const maxDuration = 60;

/** Descubrimiento RSS autenticado, acotado y tolerante a fallos de cada fuente. */
export async function GET(request: Request) {
  return cronResponse(request, discoverTopics, "discover_topics");
}

import { cronResponse } from "@/lib/http";
import { discoverTopics } from "@/modules/discovery";

export const maxDuration = 60;

/** Encolado editorial autenticado; prepara el encargo de redaccion sin busqueda web. */
export async function GET(request: Request) {
  return cronResponse(request, discoverTopics, "discover_topics");
}

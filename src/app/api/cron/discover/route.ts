import { cronResponse } from "@/lib/http";
import { discoverTopics } from "@/modules/discovery";

export const maxDuration = 60;

/** Encolado editorial autenticado; la busqueda se realiza dentro de Gemini. */
export async function GET(request: Request) {
  return cronResponse(request, discoverTopics, "discover_topics");
}

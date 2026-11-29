import { cronResponse } from "@/lib/http";
import { measureSearchConsole } from "@/modules/analytics";

export const maxDuration = 60;

/** Importacion incremental de Search Console; no fuerza indexacion. */
export async function GET(request: Request) {
  return cronResponse(request, measureSearchConsole, "measure_search_console");
}

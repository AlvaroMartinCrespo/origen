import { cronResponse } from "@/lib/http";
import { runGenerationJob } from "@/modules/jobs";

export const maxDuration = 60;

/** Worker corto autenticado, compatible con Vercel Cron. */
export async function GET(request: Request) {
  return cronResponse(request, runGenerationJob, "generate_article");
}

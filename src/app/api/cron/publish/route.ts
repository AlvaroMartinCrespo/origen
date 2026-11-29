import { cronResponse } from "@/lib/http";
import { publishDuePages } from "@/modules/publishing";

/** Publicacion autenticada de paginas previamente aprobadas. */
export async function GET(request: Request) {
  return cronResponse(request, publishDuePages, "publish_articles");
}

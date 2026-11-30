import "server-only";
import { randomUUID } from "node:crypto";
import { adminDatabase, documentKey } from "@/lib/firebase";
import { slugify } from "@/lib/text";
import { enqueueGeneration } from "@/modules/jobs";

/** Reserva una solicitud editorial y devuelve siempre el identificador diario para recuperarla. */
export async function discoverTopics(manual = false) {
  const today = new Date().toISOString().slice(0, 10);
  const title = `Seleccion editorial de actualidad (${manual ? randomUUID() : today})`;
  const slug = slugify(title);
  if (!manual) {
    const reservation = await adminDatabase().doc("site_settings/daily_discovery").get();
    if (reservation.get("date") === today) {
      const reservedId: unknown = reservation.get("job_id");
      return {
        discovered: 0, queued: 0, status: "already-queued", errors: [],
        jobId: typeof reservedId === "string" && reservedId ? reservedId : documentKey(slug),
        slug,
      };
    }
  }
  const result = await enqueueGeneration(title, "actualidad", [], manual ? undefined : today);
  return {
    discovered: 0,
    queued: Number(result.queued),
    slug: result.slug,
    jobId: documentKey(result.slug),
    status: result.queued ? "gemini-text-queued" : "already-queued",
    errors: [],
  };
}

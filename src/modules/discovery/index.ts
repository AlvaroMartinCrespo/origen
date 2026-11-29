import "server-only";
import { randomUUID } from "node:crypto";
import { adminDatabase } from "@/lib/firebase";
import { enqueueGeneration } from "@/modules/jobs";

/** Reserva una solicitud editorial. Gemini elige un subtema y redacta sin buscar en Internet. */
export async function discoverTopics(manual = false) {
  const today = new Date().toISOString().slice(0, 10);
  if (
    !manual &&
    (await adminDatabase().doc("site_settings/daily_discovery").get()).get("date") === today
  ) {
    return { discovered: 0, queued: 0, status: "already-queued", errors: [] };
  }
  const result = await enqueueGeneration(
    `Seleccion editorial de actualidad (${manual ? randomUUID() : today})`,
    "actualidad",
    [],
    manual ? undefined : today,
  );
  return {
    discovered: 0,
    queued: Number(result.queued),
    slug: result.queued ? result.slug : undefined,
    status: result.queued ? "gemini-text-queued" : "already-queued",
    errors: [],
  };
}

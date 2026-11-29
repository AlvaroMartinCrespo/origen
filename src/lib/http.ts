import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { monitoredOperation } from "@/lib/monitoring/bots-monitor";
import { logError } from "@/lib/logger";

/** Comprueba secretos de automatizacion sin autenticar configuraciones vacias. */
export function isAuthorized(
  request: Request,
  kind: "cron" | "revalidate" = "cron",
): boolean {
  const expected = kind === "cron" ? env.CRON_SECRET : env.REVALIDATE_SECRET;
  const supplied = request.headers
    .get("authorization")
    ?.replace(/^Bearer /, "");
  if (!expected || !supplied) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(supplied);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Ejecuta y monitoriza una accion identificada solo tras autenticar, sin cachear errores. */
export async function cronResponse(
  request: Request,
  operation: () => Promise<unknown>,
  action: string,
): Promise<Response> {
  const headers = {
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
  };
  if (!isAuthorized(request))
    return Response.json({ error: "No autorizado" }, { status: 401, headers });
  try {
    return Response.json(await monitoredOperation(action, operation), {
      headers,
    });
  } catch (error) {
    logError("cron", error, { action });
    return Response.json(
      {
        error:
          "La operacion no se ha completado; consulta los trabajos y la configuracion",
      },
      { status: 503, headers },
    );
  }
}

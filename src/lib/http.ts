import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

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

/** Ejecuta una operacion privada sin cachear ni exponer errores internos. */
export async function cronResponse(
  request: Request,
  operation: () => Promise<unknown>,
): Promise<Response> {
  const headers = {
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
  };
  if (!isAuthorized(request))
    return Response.json({ error: "No autorizado" }, { status: 401, headers });
  try {
    return Response.json(await operation(), { headers });
  } catch {
    return Response.json(
      {
        error:
          "La operacion no se ha completado; consulta los trabajos y la configuracion",
      },
      { status: 503, headers },
    );
  }
}

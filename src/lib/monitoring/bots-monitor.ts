import "server-only";
import { env } from "@/lib/env";

/** Envia un reporte opcional y acotado; ningun fallo del monitor se propaga. */
async function report(
  path: string,
  body: Record<string, unknown>,
): Promise<void> {
  if (!env.BOTS_MONITOR_URL || !env.BOTS_SHARED_KEY) return;
  try {
    const url = new URL(env.BOTS_MONITOR_URL);
    if (!["http:", "https:"].includes(url.protocol)) return;
    const response = await fetch(`${url.href.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": env.BOTS_SHARED_KEY,
        "x-bot-name": env.BOT_NAME,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok)
      console.error(`[bots-monitor] ${path}: HTTP ${response.status}`);
  } catch {
    console.error(`[bots-monitor] no se pudo enviar ${path}`);
  }
}

/** Registra vida; el intervalo solo se aplica al crear el bot en el monitor. */
export function reportPing(heartbeatIntervalSeconds?: number): Promise<void> {
  return report(
    "/api/ping",
    heartbeatIntervalSeconds
      ? { heartbeat_interval_seconds: heartbeatIntervalSeconds }
      : {},
  );
}

/** Registra una accion completada con detalles previamente seleccionados por el llamador. */
export function reportEvent(
  action: string,
  details?: Record<string, unknown>,
): Promise<void> {
  return report("/api/event", { action, details });
}

/** Registra un mensaje seguro; el llamador no debe pasar excepciones con datos privados. */
export function reportError(
  action: string,
  message: string,
  details?: Record<string, unknown>,
): Promise<void> {
  return report("/api/error", { action, message, details });
}

/** Ejecuta una accion y reporta estados de dominio sin enviar su resultado completo. */
export async function monitoredOperation<Result>(
  action: string,
  operation: () => Promise<Result>,
): Promise<Result> {
  try {
    const result = await operation();
    const summary: Record<string, unknown> = {};
    if (result && typeof result === "object") {
      for (const key of [
        "discovered",
        "queued",
        "published",
        "imported",
        "score",
      ]) {
        const value = (result as Record<string, unknown>)[key];
        if (typeof value === "number" && Number.isFinite(value))
          summary[key] = value;
      }
      if ("status" in result && typeof result.status === "string")
        summary.status = result.status;
      if ("errors" in result && Array.isArray(result.errors))
        summary.errorCount = result.errors.length;
    }
    if (
      result === false ||
      summary.status === "retry-or-failed" ||
      (typeof summary.errorCount === "number" && summary.errorCount > 0)
    ) {
      await reportError(
        action,
        "La operacion contiene fallos; consultar los registros privados",
        summary,
      );
    } else {
      await reportEvent(action, summary);
    }
    return result;
  } catch (error) {
    await reportError(
      action,
      "La operacion no se ha completado; consultar los registros privados",
    );
    throw error;
  }
}

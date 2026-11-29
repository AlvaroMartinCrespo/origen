import { z } from "zod";

/** Variables cuyo valor nunca debe aparecer en un registro, ni dentro de un mensaje de error. */
const SECRET_NAMES = [
  "GEMINI_API_KEY",
  "FIREBASE_PRIVATE_KEY",
  "FIREBASE_CLIENT_EMAIL",
  "GOOGLE_PRIVATE_KEY",
  "CRON_SECRET",
  "REVALIDATE_SECRET",
  "ADMIN_SECRET",
  "BOTS_SHARED_KEY",
] as const;

/** Contexto adicional serializable que acompana a un registro. */
export type LogContext = Record<string, unknown>;

/** Resumen legible de cualquier valor lanzado con `throw`. */
export interface ErrorSummary {
  /** Nombre de la clase de error. */
  name: string;
  /** Mensaje; los errores de zod se resumen campo por campo. */
  message: string;
  /** Codigo del proveedor (gRPC de Firestore, codigo de Node...), si existe. */
  code?: string | number;
  /** Detalle adicional que algunos SDK adjuntan al error. */
  details?: string;
  /** Primeras lineas de la pila. */
  stack?: string;
  /** Causa encadenada, limitada en profundidad. */
  cause?: ErrorSummary;
}

/** Sustituye secretos de entorno por un marcador antes de escribir en consola. */
export function redact(text: string): string {
  let safe = text;
  for (const name of SECRET_NAMES) {
    const secret = process.env[name];
    if (secret && secret.length >= 8)
      safe = safe.split(secret).join("[oculto]");
  }
  return safe;
}

/** Convierte un valor desconocido en un resumen con codigo, detalle, pila y causa. */
export function describeError(error: unknown, depth = 0): ErrorSummary {
  if (!(error instanceof Error))
    return {
      name: "ValorNoError",
      message:
        typeof error === "string" ? error : safeStringify(error, "sin detalle"),
    };
  const extra = error as Error & {
    code?: unknown;
    details?: unknown;
    cause?: unknown;
  };
  const summary: ErrorSummary = {
    name: error.name,
    message:
      error instanceof z.ZodError ? z.prettifyError(error) : error.message,
  };
  if (typeof extra.code === "string" || typeof extra.code === "number")
    summary.code = extra.code;
  if (typeof extra.details === "string" && extra.details)
    summary.details = extra.details;
  if (error.stack)
    summary.stack = error.stack.split("\n").slice(0, 8).join("\n");
  if (extra.cause !== undefined && depth < 2)
    summary.cause = describeError(extra.cause, depth + 1);
  return summary;
}

/** JSON tolerante a referencias circulares y a valores no serializables. */
function safeStringify(value: unknown, fallback: string): string {
  try {
    return JSON.stringify(value) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Da formato multilinea a un resumen de error para leerlo en terminal o en los logs de Vercel. */
function formatSummary(summary: ErrorSummary, indent = "  "): string {
  const lines = [`${indent}${summary.name}: ${summary.message}`];
  if (summary.code !== undefined)
    lines.push(`${indent}codigo: ${summary.code}`);
  if (summary.details) lines.push(`${indent}detalle: ${summary.details}`);
  if (summary.stack)
    lines.push(
      ...summary.stack
        .split("\n")
        .slice(1)
        .map((line) => `${indent}${line.trim()}`),
    );
  if (summary.cause) {
    lines.push(`${indent}causado por:`);
    lines.push(formatSummary(summary.cause, `${indent}  `));
  }
  return lines.join("\n");
}

/** Compone la linea de registro con prefijo, mensaje y contexto ya redactados. */
function line(
  scope: string,
  level: string,
  message: string,
  context?: LogContext,
) {
  const suffix =
    context && Object.keys(context).length
      ? ` ${safeStringify(context, "[contexto no serializable]")}`
      : "";
  return redact(`[origen:${scope}] ${level} ${message}${suffix}`);
}

/** Registra un paso normal del proceso. */
export function logInfo(scope: string, message: string, context?: LogContext) {
  console.info(line(scope, "INFO", message, context));
}

/** Registra una situacion anomala que no interrumpe el proceso. */
export function logWarn(scope: string, message: string, context?: LogContext) {
  console.warn(line(scope, "AVISO", message, context));
}

/**
 * Registra un fallo con su causa real; nunca lanza ni oculta el error original.
 * @param scope Zona del sistema, por ejemplo `manual-publication` o `gemini`.
 * @param error Valor capturado en el `catch`.
 * @param context Datos utiles para localizar el fallo (paso, identificador de trabajo...).
 */
export function logError(scope: string, error: unknown, context?: LogContext) {
  const summary = describeError(error);
  console.error(
    redact(
      `${line(scope, "ERROR", summary.message.split("\n")[0], context)}\n${formatSummary(summary)}`,
    ),
  );
}

import { createHmac, timingSafeEqual } from "node:crypto";

/** Compara credenciales sin filtrar diferencias de prefijos por tiempo de respuesta. */
export function equalSecrets(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

/** Firma una sesion corta sin incluir la credencial administrativa en la cookie. */
export function createAdminSession(secret: string, now = Date.now()): string {
  const expires = String(now + 8 * 60 * 60 * 1000);
  const signature = createHmac("sha256", secret).update(expires).digest("hex");
  return `${expires}.${signature}`;
}

/** Rechaza cookies alteradas, caducadas o de duracion superior a la prevista. */
export function validAdminSession(
  value: string | undefined,
  secret: string | undefined,
  now = Date.now(),
): boolean {
  if (!value || !secret) return false;
  const [expires, signature, extra] = value.split(".");
  const timestamp = Number(expires);
  if (
    extra ||
    !signature ||
    !Number.isSafeInteger(timestamp) ||
    timestamp <= now ||
    timestamp > now + 8 * 60 * 60 * 1000
  )
    return false;
  return equalSecrets(
    signature,
    createHmac("sha256", secret).update(expires).digest("hex"),
  );
}

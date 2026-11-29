/** Clave local de la eleccion de cookies, sin identificadores personales. */
export const cookieConsentStorageKey = "origen-cookie-consent";

/** Vigencia de la eleccion antes de volver a mostrar el aviso: 180 dias. */
export const cookieConsentMaxAge = 180 * 24 * 60 * 60 * 1000;

/** Elecciones disponibles; actualmente no hay integraciones opcionales. */
export type CookieChoice = "accepted" | "necessary";

/**
 * Recupera una eleccion vigente, rechazando datos corruptos, futuros o antiguos.
 * @param now Fecha actual en milisegundos, sustituible para pruebas.
 * @returns Eleccion vigente o null si se debe mostrar el aviso.
 */
export function getCookieConsent(now = Date.now()): CookieChoice | null {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(cookieConsentStorageKey) ?? "null",
    );
    if (
      typeof stored !== "object" ||
      stored === null ||
      !("version" in stored) ||
      stored.version !== 1 ||
      !("choice" in stored) ||
      (stored.choice !== "accepted" && stored.choice !== "necessary") ||
      !("updatedAt" in stored) ||
      typeof stored.updatedAt !== "number" ||
      !Number.isFinite(stored.updatedAt) ||
      stored.updatedAt > now ||
      now - stored.updatedAt >= cookieConsentMaxAge
    )
      return null;
    return stored.choice;
  } catch {
    return null;
  }
}

/**
 * Guarda la eleccion sin impedir la navegacion si el almacenamiento esta bloqueado.
 * @param choice Eleccion explicita del visitante.
 * @param now Fecha de la eleccion en milisegundos.
 * @returns Indica si el navegador permitio conservar la eleccion.
 */
export function saveCookieConsent(
  choice: CookieChoice,
  now = Date.now(),
): boolean {
  try {
    localStorage.setItem(
      cookieConsentStorageKey,
      JSON.stringify({ version: 1, choice, updatedAt: now }),
    );
    return true;
  } catch {
    return false;
  }
}

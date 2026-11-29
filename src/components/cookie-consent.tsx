"use client";

import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Cookie, Settings2, X } from "lucide-react";
import {
  getCookieConsent,
  saveCookieConsent,
  cookieConsentStorageKey,
  type CookieChoice,
} from "@/lib/cookie-consent";

type ConsentSnapshot = CookieChoice | null | "loading";

// SSR e hidratacion usan el mismo estado inicial. Solo el cliente lee localStorage.
const serverConsent = (): ConsentSnapshot => "loading";
const browserConsent = (): ConsentSnapshot => getCookieConsent();
function subscribeConsent(onChange: () => void): () => void {
  function handleStorage(event: StorageEvent) {
    if (event.key === null || event.key === cookieConsentStorageKey) onChange();
  }
  window.addEventListener("storage", handleStorage);
  return () => window.removeEventListener("storage", handleStorage);
}

/** Aviso no bloqueante: titulo y botones se montan y desmontan juntos. */
export function CookieConsentNotice({
  choose,
  dismiss,
}: {
  choose: (choice: CookieChoice) => void;
  dismiss: () => void;
}) {
  return (
    <section className="cookie-dialog" role="dialog" aria-labelledby="cookie-title" aria-describedby="cookie-description">
      <div className="cookie-dialog-heading">
        <Cookie size={20} aria-hidden="true" />
        <h2 id="cookie-title">Cookies</h2>
        <button
          className="cookie-dialog-close"
          type="button"
          aria-label="Cerrar aviso de cookies sin aceptar cookies opcionales"
          onClick={dismiss}
        >
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      <p id="cookie-description">Elige tus preferencias de cookies.</p>
      <div className="cookie-dialog-actions">
        <button className="cookie-choice" type="button" onClick={() => choose("necessary")}>Solo necesarias</button>
        <button className="cookie-choice" type="button" onClick={() => choose("accepted")}>Aceptar</button>
      </div>
    </section>
  );
}

/** Un unico estado controla el aviso; no hay showModal, close ni foco forzado. */
export function CookieConsent() {
  const stored = useSyncExternalStore(subscribeConsent, browserConsent, serverConsent);
  const [override, setOverride] = useState<boolean | null>(null);
  const visible = stored !== "loading" && (override ?? (stored === null));

  function choose(choice: CookieChoice): void {
    saveCookieConsent(choice);
    // Cierra siempre, incluso cuando el navegador impide escribir localStorage.
    setOverride(false);
  }

  function dismiss(): void {
    // No se concede consentimiento opcional al cerrar. Conserva una eleccion previa.
    if (stored === null) saveCookieConsent("necessary");
    setOverride(false);
  }

  return (
    <>
      <button className="cookie-preferences" type="button" onClick={() => setOverride(true)}>
        <Settings2 size={15} aria-hidden="true" /> Cookies
      </button>
      {visible && createPortal(<CookieConsentNotice choose={choose} dismiss={dismiss} />, document.body)}
    </>
  );
}

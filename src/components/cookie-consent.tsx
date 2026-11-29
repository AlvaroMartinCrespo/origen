"use client";

import { useEffect, useRef } from "react";
import { Cookie, Settings2 } from "lucide-react";
import {
  getCookieConsent,
  saveCookieConsent,
  type CookieChoice,
} from "@/lib/cookie-consent";

/** Aviso inferior no bloqueante que se cierra al guardar una eleccion explicita. */
export function CookieConsent() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!getCookieConsent()) dialog?.show();
    return () => dialog?.close();
  }, []);

  /**
   * Conserva la eleccion explicita y oculta el aviso sin bloquear la pagina.
   * @param choice Opcion seleccionada por el visitante.
   */
  function choose(choice: CookieChoice): void {
    saveCookieConsent(choice);
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        className="cookie-preferences"
        type="button"
        onClick={() => dialogRef.current?.show()}
      >
        <Settings2 size={15} aria-hidden="true" /> Cookies
      </button>
      <dialog
        ref={dialogRef}
        className="cookie-dialog"
        aria-labelledby="cookie-title"
        aria-describedby="cookie-description"
      >
        <div className="cookie-dialog-heading">
          <Cookie size={20} aria-hidden="true" />
          <h2 id="cookie-title">Cookies</h2>
        </div>
        <p id="cookie-description">Elige tus preferencias de cookies.</p>
        <div className="cookie-dialog-actions">
          <button
            className="cookie-choice"
            type="button"
            onClick={() => choose("necessary")}
          >
            Solo necesarias
          </button>
          <button
            className="cookie-choice"
            type="button"
            onClick={() => choose("accepted")}
          >
            Aceptar
          </button>
        </div>
      </dialog>
    </>
  );
}

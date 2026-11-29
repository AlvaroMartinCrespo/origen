"use client";

import { useEffect, useRef } from "react";
import { Check, Cookie, Settings2, ShieldCheck } from "lucide-react";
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
          <Cookie size={24} aria-hidden="true" />
          <h2 id="cookie-title">Tu privacidad en Origen</h2>
        </div>
        <p id="cookie-description">
          Usamos almacenamiento necesario para recordar el tema y tu eleccion.
          El acceso privado utiliza una cookie de sesion. No usamos cookies
          publicitarias ni de seguimiento en tu navegador.
        </p>
        <details className="cookie-details">
          <summary>Que guardamos</summary>
          <ul>
            <li>Tu eleccion de cookies: durante 180 dias en este navegador.</li>
            <li>
              El tema claro u oscuro: hasta que borres los datos del sitio.
            </li>
            <li>
              La sesion de administracion: hasta 8 horas, solo al iniciar
              sesion.
            </li>
          </ul>
        </details>
        <div className="cookie-dialog-actions">
          <button
            className="cookie-choice"
            type="button"
            onClick={() => choose("necessary")}
          >
            <ShieldCheck size={17} aria-hidden="true" /> Solo necesarias
          </button>
          <button
            className="cookie-choice"
            type="button"
            onClick={() => choose("accepted")}
          >
            <Check size={17} aria-hidden="true" /> Aceptar
          </button>
        </div>
      </dialog>
    </>
  );
}

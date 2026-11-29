"use client";

import { useEffect } from "react";

/** Nombres de fase aceptados; cualquier otro valor de la URL se ignora. */
const STEP_NAMES: Record<string, string> = {
  queue: "preparacion de la solicitud",
  discovery: "preparacion de la solicitud",
  generation: "generacion con IA",
  publication: "publicacion",
};

/**
 * Escribe en la consola del navegador el resultado de la creacion manual.
 * Solo recibe la fase: el detalle del error esta en los registros del servidor.
 */
export function CreationResultLogger({
  creation,
  step,
}: {
  /** Resultado publico devuelto por la accion. */ creation?: string;
  /** Fase donde fallo, si se conoce. */ step?: string;
}) {
  useEffect(() => {
    const phase =
      step && Object.hasOwn(STEP_NAMES, step) ? STEP_NAMES[step] : null;
    const where = phase ? ` en la fase de ${phase}` : "";
    const hint =
      "Detalle completo en los registros del servidor (terminal de `npm run dev` o Logs de Vercel) y en la tabla Cola reciente.";
    if (creation === "failed")
      console.error(`[origen] La creacion manual fallo${where}. ${hint}`);
    else if (creation === "pending" && phase)
      console.warn(`[origen] La generacion fallo y se reintentara. ${hint}`);
    else if (creation === "deferred")
      console.warn(
        "[origen] Cuota de IA alcanzada; el trabajo queda pendiente.",
      );
    else if (creation === "pending")
      console.warn("[origen] No se genero nada nuevo; revisa la cola.");
    else if (creation === "published" || creation === "review")
      console.info(`[origen] Creacion manual terminada: ${creation}.`);
  }, [creation, step]);
  return null;
}

"use client";

import { useEffect } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle, Plus } from "lucide-react";

/** Envia la creacion manual e impide envios repetidos mientras esta en curso. */
export function CreatePublicationButton() {
  const { pending } = useFormStatus();
  useEffect(() => {
    if (pending)
      console.info(
        "[origen] Creando publicacion: Gemini busca en Internet, redacta y devuelve las fuentes; Origen publica. Puede tardar hasta 2 minutos.",
      );
  }, [pending]);
  return (
    <button
      className="action-button"
      type="submit"
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? (
        <LoaderCircle size={16} aria-hidden="true" />
      ) : (
        <Plus size={16} aria-hidden="true" />
      )}
      {pending ? "Generando..." : "Crear publicacion"}
    </button>
  );
}

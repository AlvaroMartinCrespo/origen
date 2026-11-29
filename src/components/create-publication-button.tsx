"use client";

import { useFormStatus } from "react-dom";
import { LoaderCircle, Plus } from "lucide-react";

/** Envia la creacion manual e impide envios repetidos mientras esta en curso. */
export function CreatePublicationButton() {
  const { pending } = useFormStatus();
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

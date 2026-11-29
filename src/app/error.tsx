"use client";

/** Error recuperable sin exponer detalles internos del servidor. */
export default function ErrorPage({
  reset,
}: {
  /** Reintenta cargar la ruta. */ reset: () => void;
}) {
  return (
    <section className="page-heading">
      <h1>No pudimos cargar esta pagina.</h1>
      <p className="eyebrow">Temporalmente no disponible</p>
      <button className="action-button" onClick={reset}>
        Reintentar
      </button>
    </section>
  );
}

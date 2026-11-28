import Link from "next/link";

/** Respuesta real 404 con una salida hacia el catalogo. */
export default function NotFound() {
  return (
    <section className="page-heading">
      <p className="eyebrow">404</p>
      <h1>Este camino no existe.</h1>
      <p>La página no está disponible o todavía no se ha publicado.</p>
      <Link className="text-link" href="/">
        Volver a las publicaciones →
      </Link>
    </section>
  );
}

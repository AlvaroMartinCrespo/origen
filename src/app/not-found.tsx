import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** Las URLs inexistentes no deben heredar el titulo ni la indexacion de portada. */
export const metadata = {
  title: "Pagina no encontrada",
  description:
    "La pagina solicitada no existe o no se ha publicado. Consulta las publicaciones y temas de Origen.",
  alternates: { canonical: null },
  robots: { index: false, follow: false },
};

/** Respuesta real 404 con una salida hacia el catalogo. */
export default function NotFound() {
  return (
    <section className="page-heading">
      <h1>Este camino no existe.</h1>
      <p className="eyebrow">404</p>
      <p>La página no está disponible o todavía no se ha publicado.</p>
      <Link className="text-link" href="/">
        Volver a las publicaciones <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}

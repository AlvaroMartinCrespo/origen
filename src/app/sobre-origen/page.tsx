import Link from "next/link";
import { aboutJsonLd, pageMetadata, serializeJsonLd } from "@/modules/seo";
import { siteConfig } from "@/config/site";
import { AuthorSignature } from "@/components/author-signature";

export const metadata = {
  ...pageMetadata(
    "Sobre Origen y politica editorial",
    "Conoce la politica editorial de Origen: como usamos la inteligencia artificial, citamos fuentes, revisamos la calidad y abordamos las correcciones.",
    "/sobre-origen",
  ),
  keywords: [
    "Origen",
    "politica editorial",
    "inteligencia artificial",
    "fuentes",
    "correcciones",
  ],
};

/** Politica editorial visible, sin atribuciones ni revisiones humanas inventadas. */
export default function AboutPage() {
  return (
    <article className="article-body">
      <header className="page-heading">
        <nav className="breadcrumbs" aria-label="Migas de pan">
          <Link href="/">Origen</Link>
          <span>/</span>
          <span aria-current="page">Sobre Origen</span>
        </nav>
        <h1>Sobre Origen</h1>
        <p className="eyebrow">El proyecto</p>
        <p>Un punto de partida para entender y seguir explorando.</p>
      </header>
      <section>
        <h2>Que es Origen</h2>
        <p>
          Origen es un blog generalista en desarrollo sobre los asuntos
          importantes de actualidad. Su contenido se genera con inteligencia
          artificial sobre actualidad y posibles escenarios de futuro, con las
          fuentes disponibles. No somos los autores de las investigaciones o
          noticias citadas.
        </p>
      </section>
      <section>
        <h2>Como se prepara cada pagina</h2>
        <p>
          Se eligen asuntos de interés editorial y se generan análisis con IA, sin búsqueda web en tiempo real. Cuando se aportan fuentes explícitas, se pueden citar. Sin ellas, se explica el contexto o posibles escenarios, sin inventar referencias.
          Despues se comprueba su estructura, longitud, citas y posible
          duplicidad. Estos controles automaticos no garantizan la exactitud de
          cada afirmacion: el contenido puede contener errores y debe
          contrastarse con las fuentes originales.
        </p>
      </section>
      <section>
        <h2>Revision y temas sensibles</h2>
        <p>
          Los artículos se generan y publican automáticamente, sin revisión
          humana previa. Los controles técnicos descartan contenido inválido,
          citas sin respaldo y duplicados detectados. Los temas sensibles se
          señalan como avisos editoriales; no sustituyen el asesoramiento
          profesional. Cada artículo muestra sus fechas reales; la información de revisión se conserva en la administración.
        </p>
      </section>
      <section>
        <h2>Fuentes y correcciones</h2>
        <p>
          Las fuentes se enlazan al final de cada seccion y del articulo. No se
          deben reproducir textos de terceros ni inventar citas, cifras o
          fechas. Las correcciones deben registrarse como una nueva revision,
          manteniendo la fecha original de publicacion.
        </p>
      </section>
      <section id="autor">
        <h2>Responsabilidad editorial</h2>
        <p>
          {siteConfig.author.name} es el autor y responsable editorial de
          Origen. La firma identifica la autoria del proyecto, no una revision
          humana de cada texto: la información sobre revisiones se conserva en la administración. El canal publico de correcciones esta pendiente de
          configurar.
        </p>
        <AuthorSignature />
      </section>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(aboutJsonLd()) }}
      />
    </article>
  );
}

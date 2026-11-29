import { pageMetadata } from "@/modules/seo";

export const metadata = pageMetadata(
  "Sobre Origen y politica editorial",
  "Como se prepara el contenido de Origen: inteligencia artificial, fuentes, controles de calidad y criterios editoriales.",
  "/sobre-origen",
);

/** Politica editorial visible, sin atribuciones ni revisiones humanas inventadas. */
export default function AboutPage() {
  return (
    <article className="article-body">
      <header className="page-heading">
        <h1>Sobre Origen</h1>
        <p className="eyebrow">El proyecto</p>
        <p>Un punto de partida para entender y seguir explorando.</p>
      </header>
      <section>
        <h2>Que es Origen</h2>
        <p>
          Origen es un proyecto editorial en desarrollo sobre ciencia,
          tecnologia y espacio. Su contenido se genera con inteligencia
          artificial a partir de material recuperado de fuentes identificadas.
          No somos los autores de las investigaciones o noticias citadas.
        </p>
      </section>
      <section>
        <h2>Como se prepara cada pagina</h2>
        <p>
          Antes de generar un texto se reunen fuentes. Despues se comprueba su
          estructura, longitud, citas y posible duplicidad. Estos controles
          automaticos no garantizan la exactitud de cada afirmacion: el
          contenido puede contener errores y debe contrastarse con las fuentes
          originales.
        </p>
      </section>
      <section>
        <h2>Revision y temas sensibles</h2>
        <p>
          La publicacion automatica esta desactivada durante el arranque. Los
          temas de salud, finanzas, derecho y politica requieren revision
          humana. Cada articulo indica si tiene una revision registrada y
          muestra sus fechas reales de publicacion y actualizacion.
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
      <section>
        <h2>Responsabilidad editorial</h2>
        <p>
          El proyecto aun no tiene identificados publicamente un responsable
          editorial ni un canal de contacto. Su publicacion e indexacion
          definitivas quedan pendientes de completar estos datos.
        </p>
      </section>
    </article>
  );
}

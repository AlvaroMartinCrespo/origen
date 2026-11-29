import Link from "next/link";
import { ArrowDownRight, ArrowLeft, ArrowRight, Orbit } from "lucide-react";
import { pipelineConfig } from "@/config/pipeline";
import type { Article } from "@/types/content";

/** Formatea fechas reales con una zona horaria estable entre servidor y navegador. */
export function displayDate(value: string): string {
  return new Intl.DateTimeFormat("es", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Madrid",
  }).format(new Date(value));
}

/** Feed semantico y paginado, tambien navegable sin JavaScript. */
export function Feed({
  articles,
  page,
  hasMore,
  basePath = "/",
}: {
  /** Paginas publicadas. */ articles: Article[];
  /** Pagina actual. */ page: number;
  /** Si existe pagina siguiente. */ hasMore: boolean;
  /** Ruta del listado. */ basePath?: string;
}) {
  return (
    <>
      {articles.length ? (
        <ol className="feed">
          {articles.map((article) => (
            <li key={article.id}>
              <article className="feed-item">
                <div className="feed-meta">
                  <Link href={`/tema/${article.topicSlug}`}>
                    {pipelineConfig.topics.find(
                      (topic) => topic.slug === article.topicSlug,
                    )?.name ?? article.topicSlug}
                  </Link>
                  <time dateTime={article.publishedAt}>
                    {displayDate(article.publishedAt)}
                  </time>
                </div>
                <div>
                  <h2>
                    <Link href={`/${article.slug}`}>
                      {article.content.title}
                      <ArrowDownRight aria-hidden="true" size={22} />
                    </Link>
                  </h2>
                  <p>{article.content.answerSummary}</p>
                </div>
              </article>
            </li>
          ))}
        </ol>
      ) : (
        <div className="empty-state">
          <span className="empty-symbol" aria-hidden="true">
            <Orbit />
          </span>
          <div>
            <h2>Todavía no hay publicaciones</h2>
            <p>El próximo punto de partida está por llegar.</p>
          </div>
        </div>
      )}
      {(page > 1 || hasMore) && (
        <nav className="pagination" aria-label="Paginacion">
          {page > 1 && (
            <Link
              href={page === 2 ? basePath : `${basePath}?page=${page - 1}`}
              rel="prev"
            >
              <ArrowLeft size={18} /> Anterior
            </Link>
          )}
          {hasMore && (
            <Link href={`${basePath}?page=${page + 1}`} rel="next">
              Siguiente <ArrowRight size={18} />
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

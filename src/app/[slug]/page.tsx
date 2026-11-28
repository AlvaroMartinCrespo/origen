import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { pipelineConfig } from "@/config/pipeline";
import { displayDate, Feed } from "@/components/feed";
import { getPublishedPage, getLinkedPages } from "@/modules/publishing";
import { relatedPages } from "@/modules/linking";
import { articleJsonLd, pageMetadata, serializeJsonLd } from "@/modules/seo";

export const revalidate = 300;

/** Permite generar y conservar cada articulo bajo demanda, sin precargar todo el catalogo. */
export function generateStaticParams(): { slug: string }[] {
  return [];
}

/** Comparte una lectura entre metadatos y HTML dentro de la misma peticion. */
const readPage = cache(getPublishedPage);

/** Metadatos exclusivos del articulo y fechas reales para Open Graph. */
export async function generateMetadata({
  params,
}: {
  /** URL definitiva. */ params: Promise<{ slug: string }>;
}) {
  const article = await readPage((await params).slug);
  if (!article) notFound();
  const metadata = pageMetadata(
    article.content.metaTitle,
    article.content.metaDescription,
    `/${article.slug}`,
  );
  return {
    ...metadata,
    openGraph: {
      ...metadata.openGraph,
      type: "article",
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
    },
  };
}

/** Articulo extraible por robots: respuesta primero, fuentes, fechas y navegacion real. */
export default async function ArticlePage({
  params,
}: {
  /** Slug solicitado. */ params: Promise<{ slug: string }>;
}) {
  const article = await readPage((await params).slug);
  if (!article) notFound();
  const topic = pipelineConfig.topics.find(
    (entry) => entry.slug === article.topicSlug,
  );
  const related = relatedPages(article, await getLinkedPages(article.id));
  return (
    <>
      <article className="article-body">
        <header className="page-heading">
          <nav className="breadcrumbs" aria-label="Migas de pan">
            <Link href="/">Origen</Link>
            <span>/</span>
            <Link href={`/tema/${article.topicSlug}`}>
              {topic?.name ?? article.topicSlug}
            </Link>
          </nav>
          <h1>{article.content.title}</h1>
          <p className="article-dates">
            Publicado{" "}
            <time dateTime={article.publishedAt}>
              {displayDate(article.publishedAt)}
            </time>{" "}
            · Actualizado{" "}
            <time dateTime={article.updatedAt}>
              {displayDate(article.updatedAt)}
            </time>
          </p>
          <p className="disclosure">
            Generado con IA ·{" "}
            {article.lastReviewedAt
              ? `Revision editorial: ${displayDate(article.lastReviewedAt)}`
              : "Sin revision humana registrada"}{" "}
            · <Link href="/sobre-origen">Politica editorial</Link>
          </p>
        </header>
        <p className="answer-summary">{article.content.answerSummary}</p>
        {article.content.sections.map((section, index) => (
          <section key={index}>
            <h2>{section.heading}</h2>
            {section.paragraphs.map((paragraph, paragraphIndex) => (
              <p key={paragraphIndex}>{paragraph}</p>
            ))}
            <p className="section-sources">
              Fuentes:{" "}
              {section.sourceUrls.map((url, sourceIndex) => (
                <a href={url} key={url} rel="noopener noreferrer">
                  [{sourceIndex + 1}]{" "}
                  {article.sources.find((source) => source.url === url)
                    ?.title ?? new URL(url).hostname}{" "}
                </a>
              ))}
            </p>
          </section>
        ))}
        {article.content.faq.length > 0 && (
          <section>
            <h2>Preguntas frecuentes</h2>
            {article.content.faq.map((entry) => (
              <section key={entry.question}>
                <h3>{entry.question}</h3>
                <p>{entry.answer}</p>
              </section>
            ))}
          </section>
        )}
        <section className="source-list">
          <h2>Fuentes consultadas</h2>
          <ol>
            {article.sources.map((source) => (
              <li key={source.url}>
                <a href={source.url} rel="noopener noreferrer">
                  {source.title}
                </a>
                <span>Consultada el {displayDate(source.accessedAt)}</span>
              </li>
            ))}
          </ol>
        </section>
        <Link className="text-link" href={`/tema/${article.topicSlug}`}>
          Mas sobre {topic?.name ?? article.topicSlug} →
        </Link>
      </article>
      {related.length > 0 && (
        <section>
          <div className="section-heading">
            <h2>Sigue explorando</h2>
          </div>
          <Feed articles={related} page={1} hasMore={false} />
        </section>
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(articleJsonLd(article)),
        }}
      />
    </>
  );
}

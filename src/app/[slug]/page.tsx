import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { logError } from "@/lib/logger";
import type { Article } from "@/types/content";
import { resolveTopic } from "@/config/pipeline";
import { displayDate, Feed } from "@/components/feed";
import {
  getPublishedPage,
  getLinkedPages,
  getSitemapPages,
} from "@/modules/publishing";
import { relatedPages } from "@/modules/linking";
import {
  absoluteUrl,
  articleJsonLd,
  pageMetadata,
  serializeJsonLd,
} from "@/modules/seo";
import { siteConfig } from "@/config/site";
import { AuthorSignature } from "@/components/author-signature";

export const revalidate = 300;

/** Prerenderiza articulos publicados conocidos y permite resolver nuevos slugs bajo demanda. */
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return (await getSitemapPages()).map((page) => ({ slug: page.slug }));
}

/** Comparte una lectura entre metadatos y HTML dentro de la misma peticion. */
const readPage = cache(async (slug: string) => {
  try {
    return await getPublishedPage(slug);
  } catch (error) {
    logError("article", error, { step: "read-published-page", slug });
    throw error;
  }
});

/** Los relacionados son complementarios: un fallo de Firestore no bloquea el articulo. */
async function readRelatedPages(article: Article): Promise<Article[]> {
  try {
    return relatedPages(article, await getLinkedPages(article.id));
  } catch (error) {
    logError("article", error, {
      step: "read-related-pages",
      slug: article.slug,
      pageId: article.id,
      topic: article.topicSlug,
    });
    return [];
  }
}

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
    authors: [
      {
        name: siteConfig.author.name,
        url: absoluteUrl(siteConfig.author.path),
      },
    ],
    keywords: article.content.entities,
    category: resolveTopic(article.topicSlug)?.name,
    openGraph: {
      ...metadata.openGraph,
      type: "article",
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
      authors: [absoluteUrl(siteConfig.author.path)],
      tags: article.content.entities,
      section: resolveTopic(article.topicSlug)?.name,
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
  const topic = resolveTopic(article.topicSlug);
  const related = await readRelatedPages(article);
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
            <span>/</span>
            <span aria-current="page">{article.content.title}</span>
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
        {!article.sources.length && (
          <p className="disclosure">Análisis de contexto generado con IA, sin verificación de noticias recientes.</p>
        )}
        <p className="answer-summary">{article.content.answerSummary}</p>
        {article.content.sections.map((section, index) => (
          <section key={index}>
            <h2>{section.heading}</h2>
            {section.paragraphs.map((paragraph, paragraphIndex) => (
              <p key={paragraphIndex}>{paragraph}</p>
            ))}
            {section.sourceUrls.length > 0 && (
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
            )}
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
          <h2>
            {article.sources.length
              ? "Fuentes consultadas"
              : "Sobre este analisis"}
          </h2>
          {article.sources.length ? (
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
          ) : (
            <p>
              Este articulo no incluye fuentes verificadas. Es un analisis de
              contexto y posibles escenarios futuros, no una confirmacion de
              hechos recientes.
            </p>
          )}
        </section>
        <Link className="text-link" href={`/tema/${article.topicSlug}`}>
          Mas sobre {topic?.name ?? article.topicSlug} →
        </Link>
        <AuthorSignature />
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

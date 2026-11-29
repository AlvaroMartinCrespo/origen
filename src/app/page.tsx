import Link from "next/link";
import Image from "next/image";
import aurora from "../../public/images/origen-aurora.jpg";
import { notFound } from "next/navigation";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { pipelineConfig, resolveTopic } from "@/config/pipeline";
import { siteConfig } from "@/config/site";
import { Feed } from "@/components/feed";
import { getPublishedPages, getSitemapPages } from "@/modules/publishing";
import { collectionJsonLd, pageMetadata, serializeJsonLd } from "@/modules/seo";

export const revalidate = 300;

/** Canonical propio para cada pagina del feed, sin duplicar la portada. */
export async function generateMetadata({
  searchParams,
}: {
  /** Parametros de listado. */ searchParams: Promise<{ page?: string }>;
}) {
  const page = Number((await searchParams).page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) notFound();
  return pageMetadata(
    page > 1 ? `Publicaciones, pagina ${page}` : "Actualidad con contexto",
    page > 1
      ? `Pagina ${page} de publicaciones de Origen. Descubre los asuntos importantes de actualidad, con análisis y contexto.`
      : siteConfig.description,
    page > 1 ? `/?page=${page}` : "/",
  );
}

/** Portada minima centrada en publicaciones y hubs. */
export default async function Home({
  searchParams,
}: {
  /** Paginacion solicitada. */ searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const page = Number(params.page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) notFound();
  const [{ articles, hasMore }, catalog] = await Promise.all([
    getPublishedPages(page, undefined, pipelineConfig.homeFeedPageSize),
    getSitemapPages(),
  ]);
  const known = new Set<string>(pipelineConfig.topics.map((topic) => topic.slug));
  const extra = [...new Set(catalog.map((entry) => entry.topicSlug))]
    .filter((slug) => !known.has(slug))
    .flatMap((slug) => {
      const topic = resolveTopic(slug);
      return topic ? [topic] : [];
    })
    .sort((left, right) => left.name.localeCompare(right.name, "es"));
  const topics = [...pipelineConfig.topics, ...extra];
  const visibleTopics = 4;
  if (page > 1 && !articles.length) notFound();
  return (
    <>
      <section className="masthead">
        <Image
          className="masthead-image"
          src={aurora}
          alt=""
          fill
          sizes="100vw"
          loading="eager"
          fetchPriority="high"
        />
        <div className="masthead-inner shell">
          <h1>
            Origen<span>.</span>
          </h1>
          <p className="masthead-description">
            Lo importante de la actualidad.
            <br />
            Actualidad para mirar un poco más allá.
          </p>
          <div className="masthead-note">
            <span>Actualidad con contexto</span>
            <ArrowUpRight size={20} aria-hidden="true" />
          </div>
        </div>
      </section>
      <nav className="topic-nav" aria-label="Explorar por tema">
        <span>Explorar</span>
        {topics.slice(0, visibleTopics).map((topic) => (
          <Link key={topic.slug} href={`/tema/${topic.slug}`}>
            {topic.name}
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        ))}
        {topics.length > visibleTopics && (
          <details className="topic-more">
            <summary>
              <span className="topic-more-label">Mostrar más temas ({topics.length - visibleTopics})</span>
              <span className="topic-less-label">Mostrar menos temas</span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className="topic-more-list">
              {topics.slice(visibleTopics).map((topic) => (
                <Link key={topic.slug} href={`/tema/${topic.slug}`}>
                  {topic.name}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              ))}
            </div>
          </details>
        )}
      </nav>
      <section aria-labelledby="latest">
        <div className="section-heading">
          <h2 id="latest">{page === 1 ? "Últimas publicaciones" : "Publicaciones anteriores"}</h2>
          <span>De lo reciente a lo relevante</span>
        </div>
        <Feed articles={articles} page={page} hasMore={hasMore} />
      </section>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(
            collectionJsonLd(
              "Publicaciones de Origen",
              siteConfig.description,
              page > 1 ? `/?page=${page}` : "/",
              articles,
            ),
          ),
        }}
      />
    </>
  );
}

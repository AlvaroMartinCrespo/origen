import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { pipelineConfig } from "@/config/pipeline";
import { Feed } from "@/components/feed";
import { getPublishedPages } from "@/modules/publishing";
import { pageMetadata } from "@/modules/seo";

export const revalidate = 300;

/** Canonical propio para cada pagina del feed, sin duplicar la portada. */
export async function generateMetadata({
  searchParams,
}: {
  /** Parametros de listado. */ searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  return pageMetadata(
    "Actualidad con contexto",
    "Ciencia, tecnologia y espacio: las ultimas publicaciones de Origen, conectadas y con fuentes.",
    page && page !== "1" ? `/?page=${page}` : "/",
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
  const { articles, hasMore } = await getPublishedPages(page);
  if (page > 1 && !articles.length) notFound();
  return (
    <>
      <section className="masthead">
        <div className="masthead-inner shell">
          <h1>
            Origen<span>.</span>
          </h1>
          <p className="masthead-description">
            Ciencia, tecnología y espacio.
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
        {pipelineConfig.topics.map((topic) => (
          <Link key={topic.slug} href={`/tema/${topic.slug}`}>
            {topic.name}
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        ))}
      </nav>
      <section aria-labelledby="latest">
        <div className="section-heading">
          <h2 id="latest">Últimas publicaciones</h2>
          <span>De lo reciente a lo relevante</span>
        </div>
        <Feed articles={articles} page={page} hasMore={hasMore} />
      </section>
    </>
  );
}

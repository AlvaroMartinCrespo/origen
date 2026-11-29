import Link from "next/link";
import { notFound } from "next/navigation";
import { logError } from "@/lib/logger";
import { pipelineConfig, resolveTopic } from "@/config/pipeline";
import { Feed } from "@/components/feed";
import { getPublishedPages } from "@/modules/publishing";
import { collectionJsonLd, pageMetadata, serializeJsonLd } from "@/modules/seo";

export const revalidate = 300;

/** Declara los hubs editoriales conocidos sin cerrar futuras rutas de contenido. */
export function generateStaticParams() {
  return pipelineConfig.topics.map((topic) => ({ topic: topic.slug }));
}

/** Metadatos independientes de cada hub y de su paginacion. */
export async function generateMetadata({
  params,
  searchParams,
}: {
  /** Hub solicitado. */ params: Promise<{ topic: string }>;
  /** Pagina del listado. */ searchParams: Promise<{ page?: string }>;
}) {
  const { topic: slug } = await params;
  const topic = resolveTopic(slug);
  if (!topic) notFound();
  const page = Number((await searchParams).page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) notFound();
  return {
    ...pageMetadata(
      page > 1 ? `${topic.name}, pagina ${page}` : topic.name,
      page > 1
        ? `Pagina ${page}: ${topic.description}`.slice(0, 160)
        : topic.description,
      `/tema/${topic.slug}${page > 1 ? `?page=${page}` : ""}`,
    ),
    keywords: [topic.name, "Origen", "actualidad", "fuentes originales"],
  };
}

/** Hub tematico con enlaces hacia todas sus paginas mediante paginacion. */
export default async function TopicPage({
  params,
  searchParams,
}: {
  /** Segmento de tema. */ params: Promise<{ topic: string }>;
  /** Paginacion. */ searchParams: Promise<{ page?: string }>;
}) {
  const { topic: slug } = await params;
  const topic = resolveTopic(slug);
  if (!topic) notFound();
  const page = Number((await searchParams).page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) notFound();
  const { articles, hasMore } = await getPublishedPages(page, topic.slug).catch((error: unknown) => {
    logError("topic", error, { topic: topic.slug, page });
    throw error;
  });
  if (
    !articles.length &&
    (page > 1 || !pipelineConfig.topics.some((entry) => entry.slug === slug))
  )
    notFound();
  return (
    <>
      <header className="page-heading">
        <nav className="breadcrumbs" aria-label="Migas de pan">
          <Link href="/">Origen</Link>
          <span>/</span>
          <span aria-current="page">{topic.name}</span>
        </nav>
        <h1>{topic.name}</h1>
        <p>{topic.description}</p>
      </header>
      <Feed
        articles={articles}
        page={page}
        hasMore={hasMore}
        basePath={`/tema/${topic.slug}`}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(
            collectionJsonLd(
              topic.name,
              topic.description,
              `/tema/${topic.slug}${page > 1 ? `?page=${page}` : ""}`,
              articles,
            ),
          ),
        }}
      />
    </>
  );
}

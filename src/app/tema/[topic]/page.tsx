import Link from "next/link";
import { notFound } from "next/navigation";
import { pipelineConfig } from "@/config/pipeline";
import { Feed } from "@/components/feed";
import { getPublishedPages } from "@/modules/publishing";
import { pageMetadata } from "@/modules/seo";

export const revalidate = 300;

/** Metadatos independientes de cada hub y de su paginacion. */
export async function generateMetadata({
  params,
  searchParams,
}: {
  /** Hub solicitado. */ params: Promise<{ topic: string }>;
  /** Pagina del listado. */ searchParams: Promise<{ page?: string }>;
}) {
  const { topic: slug } = await params;
  const topic = pipelineConfig.topics.find((entry) => entry.slug === slug);
  if (!topic) notFound();
  const { page } = await searchParams;
  return pageMetadata(
    topic.name,
    topic.description,
    `/tema/${topic.slug}${page && page !== "1" ? `?page=${page}` : ""}`,
  );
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
  const topic = pipelineConfig.topics.find((entry) => entry.slug === slug);
  if (!topic) notFound();
  const page = Number((await searchParams).page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) notFound();
  const { articles, hasMore } = await getPublishedPages(page, topic.slug);
  if (page > 1 && !articles.length) notFound();
  return (
    <>
      <header className="page-heading">
        <Link href="/">Origen / Temas</Link>
        <h1>{topic.name}</h1>
        <p>{topic.description}</p>
      </header>
      <Feed
        articles={articles}
        page={page}
        hasMore={hasMore}
        basePath={`/tema/${topic.slug}`}
      />
    </>
  );
}

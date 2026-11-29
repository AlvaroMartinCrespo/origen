import { getPublishedPages } from "@/modules/publishing";
import { absoluteUrl, escapeXml } from "@/modules/seo";
import { siteConfig } from "@/config/site";

export const revalidate = 300;

/** RSS del ultimo lote publicado; escapa datos externos y conserva las fechas originales. */
export async function GET(): Promise<Response> {
  const { articles } = await getPublishedPages();
  const lastModified = articles.length
    ? new Date(
        Math.max(...articles.map((article) => Date.parse(article.updatedAt))),
      ).toUTCString()
    : null;
  const items = articles
    .map((article) => {
      const url = escapeXml(absoluteUrl(`/${article.slug}`));
      return `<item>
<title>${escapeXml(article.content.title)}</title>
<link>${url}</link><guid isPermaLink="true">${url}</guid>
<description>${escapeXml(article.content.metaDescription)}</description>
<pubDate>${new Date(article.publishedAt).toUTCString()}</pubDate>
${[article.topicSlug, ...article.content.entities].map((tag) => `<category>${escapeXml(tag)}</category>`).join("\n")}
</item>`;
    })
    .join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Origen - Actualidad con contexto</title>
<link>${escapeXml(absoluteUrl())}</link>
<description>${escapeXml(siteConfig.description)}</description>
<language>es-ES</language>
${lastModified ? `<lastBuildDate>${lastModified}</lastBuildDate>` : ""}
<atom:link href="${escapeXml(absoluteUrl("/feed.xml"))}" rel="self" type="application/rss+xml"/>
${items}
</channel></rss>`;
  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
      ...(!siteConfig.indexingEnabled ? { "X-Robots-Tag": "noindex" } : {}),
    },
  });
}

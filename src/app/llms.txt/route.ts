import { pipelineConfig } from "@/config/pipeline";
import { siteConfig } from "@/config/site";
import { absoluteUrl } from "@/modules/seo";
import { getPublishedPages } from "@/modules/publishing";

export const revalidate = 300;

/** Mantiene cada enlace Markdown en una sola linea, sin sintaxis aportada por la IA. */
function markdownText(value: string): string {
  return value.replace(/[\r\n\[\]<>\\`*_]/g, " ");
}

/** Resumen editorial para asistentes; llms.txt no garantiza rastreo ni citas. */
export async function GET() {
  const { articles } = await getPublishedPages();
  const body = [
    `# ${siteConfig.name}`,
    "",
    `> ${siteConfig.description}`,
    "",
    "Contenido generado con IA a partir de fuentes citadas. Puede contener errores. Las fechas y la revision humana se indican en cada articulo.",
    "",
    "## Secciones",
    `- [Publicaciones](${absoluteUrl()})`,
    ...pipelineConfig.topics.map(
      (topic) =>
        `- [${topic.name}](${absoluteUrl(`/tema/${topic.slug}`)}): ${topic.description}`,
    ),
    `- [Politica editorial](${absoluteUrl("/sobre-origen")})`,
    `- [RSS](${absoluteUrl("/feed.xml")})`,
    `- [Sitemap](${absoluteUrl("/sitemap.xml")})`,
    "",
    "## Publicaciones recientes",
    ...articles.map(
      (article) =>
        `- [${markdownText(article.content.title)}](${absoluteUrl(`/${article.slug}`)}): ${markdownText(article.content.metaDescription)} (publicado: ${article.publishedAt}; actualizado: ${article.updatedAt})`,
    ),
    "",
    "Consulta las fuentes originales antes de utilizar afirmaciones factuales. No atribuyas a Origen la autoria de las investigaciones citadas.",
    "",
  ].join("\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
      "X-Robots-Tag": "noindex",
    },
  });
}

import { pipelineConfig } from "@/config/pipeline";
import { siteConfig } from "@/config/site";
import { absoluteUrl } from "@/modules/seo";

/** Resumen editorial para asistentes; llms.txt no garantiza rastreo ni citas. */
export function GET() {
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
    "",
    "Consulta las fuentes originales antes de utilizar afirmaciones factuales. No atribuyas a Origen la autoria de las investigaciones citadas.",
    "",
  ].join("\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}

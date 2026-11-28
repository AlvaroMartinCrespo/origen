import { load } from "cheerio";
import { pipelineConfig } from "@/config/pipeline";
import { webUrlSchema, type SourceMaterial } from "@/types/content";
import { similarity } from "@/lib/text";

/** Referencia de descubrimiento antes de descargar el articulo completo. */
export interface SourceCandidate {
  /** Identificador del candidato. */
  id: string;
  /** Titular del documento original. */
  title: string;
  /** Hub editorial asignado. */
  topic_slug: string;
  /** URL normalizada de la fuente. */
  source_url: string;
}

/** Selecciona dos documentos relacionados; no mezcla asuntos solo por compartir hub. */
export function selectSourcePair(
  candidates: SourceCandidate[],
): [SourceCandidate, SourceCandidate] | null {
  for (const candidate of candidates) {
    const related = candidates
      .filter(
        (other) =>
          other.id !== candidate.id &&
          other.source_url !== candidate.source_url &&
          other.topic_slug === candidate.topic_slug,
      )
      .map((other) => ({
        other,
        score: similarity(candidate.title, other.title),
      }))
      .filter((entry) => entry.score >= pipelineConfig.sourcePairSimilarity)
      .sort((left, right) => right.score - left.score)[0];
    if (related) return [candidate, related.other];
  }
  return null;
}

/** Restringe recuperacion a fuentes editoriales explicitas, sin destinos privados ni redirecciones. */
export function sourceUrl(value: string): URL {
  const url = new URL(webUrlSchema.parse(value));
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    !pipelineConfig.sourceHosts.some((host) => host === url.hostname)
  )
    throw new Error("Dominio de fuente no autorizado");
  url.hash = "";
  return url;
}

/** Descarga con limites de tiempo y bytes, TLS verificado y sin seguir redirecciones. */
export async function fetchSourceText(value: string): Promise<string> {
  const url = sourceUrl(value);
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(pipelineConfig.sourceTimeoutMs),
    headers: {
      "User-Agent": "Origen/0.1 (editorial source retrieval)",
      Accept:
        "text/html, application/rss+xml, application/xml, text/xml, application/json",
    },
  });
  if (!response.ok || !response.body)
    throw new Error(`Fuente HTTP ${response.status}`);
  const length = Number(response.headers.get("content-length"));
  if (length > pipelineConfig.sourceMaxBytes) {
    await response.body.cancel();
    throw new Error("Fuente demasiado grande");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      total += chunk.byteLength;
      if (total > pipelineConfig.sourceMaxBytes)
        throw new Error("Fuente demasiado grande");
      chunks.push(chunk);
    }
  } finally {
    await reader.cancel();
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** Extrae material de lectura con un parser HTML, descartando scripts y navegacion. */
export function extractSource(html: string, value: string): SourceMaterial {
  const url = sourceUrl(value).href;
  const document = load(html);
  document("script,style,nav,header,footer,aside,noscript,form").remove();
  const title =
    document("title").first().text().trim() || new URL(url).hostname;
  const article = document("article").first();
  const main = document("main").first();
  const root = article.length ? article : main.length ? main : document("body");
  const text = root
    .find("h1,h2,h3,p,li")
    .map((_, element) => document(element).text().trim())
    .get()
    .join("\n")
    .replace(/[\t ]+/g, " ")
    .slice(0, pipelineConfig.sourceMaxCharacters)
    .trim();
  if (text.length < 100)
    throw new Error("La fuente no contiene material suficiente");
  return {
    title: title.slice(0, 300),
    url,
    text,
    accessedAt: new Date().toISOString(),
  };
}

/** Recupera contenido de una fuente autorizada para incorporarlo al brief. */
export async function retrieveSource(value: string): Promise<SourceMaterial> {
  return extractSource(await fetchSourceText(value), value);
}

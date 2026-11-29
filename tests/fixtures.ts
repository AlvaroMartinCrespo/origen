import type { ArticleContent, SourceMaterial } from "@/types/content";

/** Contenido valido para controles y persistencia sin llamar a un proveedor externo. */
export function articleFixture(): ArticleContent {
  return {
    title: "Como se exploran nuevos planetas del sistema solar",
    metaTitle: "Como se exploran nuevos planetas",
    metaDescription:
      "Explora como se estudian los planetas mediante telescopios, sondas y fuentes originales, con contexto sobre sus instrumentos y limites de observacion.",
    answerSummary:
      "La exploracion de planetas combina telescopios, sondas y observaciones repetidas para contrastar las mediciones de los instrumentos.",
    sections: [
      "Como se observa un planeta",
      "Que instrumentos se utilizan",
      "Que limites tienen las observaciones",
    ].map((heading) => ({
      heading,
      paragraphs: [
        "La observacion permite comparar mediciones mediante instrumentos calibrados y contrastar los resultados con otras fuentes independientes. ".repeat(
          10,
        ),
      ],
      sourceUrls: ["https://science.nasa.gov/", "https://www.esa.int/"],
    })),
    faq: [],
    entities: ["NASA", "ESA"],
    relatedTopics: ["Astronomia"],
    sensitive: false,
  };
}

/** Evidencias de prueba que no exigen descargar fuentes reales. */
export const sourceFixtures: SourceMaterial[] = [
  "https://science.nasa.gov/",
  "https://www.esa.int/",
].map((url) => ({
  title: "Observacion",
  url,
  text: "Material contrastado de observacion planetaria. ".repeat(8),
  accessedAt: "2026-01-01T00:00:00Z",
}));

/** Referencias procedentes de metadatos de Google Search simulados. */
export const groundedFixtures: SourceMaterial[] = sourceFixtures.map((source) => ({
  ...source,
  text: "",
  grounded: true,
}));

/** Analisis de texto puro, sin citas de actualidad verificadas. */
export function textArticleFixture(): ArticleContent {
  const content = articleFixture();
  return { ...content, sections: content.sections.map((section) => ({ ...section, sourceUrls: [] })) };
}

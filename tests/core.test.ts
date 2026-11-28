import { describe, expect, it } from "vitest";
import { slugify, similarity } from "@/lib/text";
import { evaluateQuality } from "@/modules/quality";
import {
  contentSchema,
  webUrlSchema,
  type ArticleContent,
} from "@/types/content";

/** Genera un articulo valido y suficientemente extenso sin depender de APIs. */
export function articleFixture(): ArticleContent {
  return {
    title: "Como se exploran nuevos planetas del sistema solar",
    metaTitle: "Como se exploran nuevos planetas",
    metaDescription:
      "Una explicacion de las tecnicas de observacion y los instrumentos utilizados en la exploracion de planetas.",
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

/** Fuentes de prueba que simulan material ya recuperado. */
const sources = ["https://science.nasa.gov/", "https://www.esa.int/"].map(
  (url) => ({
    title: "Observacion",
    url,
    text: "Material contrastado de observacion planetaria. ".repeat(8),
    accessedAt: "2026-01-01T00:00:00Z",
  }),
);

describe("URLs y contratos", () => {
  it("normaliza acentos sin generar segmentos vacios accidentales", () => {
    expect(slugify(" ¿Qué es la exploración espacial? ")).toBe(
      "que-es-la-exploracion-espacial",
    );
    expect(similarity("Exploracion espacial", "Exploración espacial")).toBe(1);
  });
  it("rechaza esquemas ejecutables y contenido incompleto", () => {
    expect(webUrlSchema.safeParse("javascript:alert(1)").success).toBe(false);
    expect(contentSchema.safeParse({ title: "incompleto" }).success).toBe(
      false,
    );
  });
});

describe("barrera editorial", () => {
  it("acepta estructura valida con fuentes recuperadas", () => {
    expect(evaluateQuality(articleFixture(), sources, []).eligible).toBe(true);
  });
  it("bloquea citas inventadas, duplicados y temas sensibles", () => {
    const article = articleFixture();
    expect(evaluateQuality(article, [], []).eligible).toBe(false);
    expect(evaluateQuality(article, sources, [article.title]).eligible).toBe(
      false,
    );
    expect(
      evaluateQuality(
        { ...article, title: "Tratamiento y salud con nuevas tecnicas" },
        sources,
        [],
      ).eligible,
    ).toBe(false);
    expect(
      evaluateQuality({ ...article, sensitive: true }, sources, []).eligible,
    ).toBe(false);
  });
});

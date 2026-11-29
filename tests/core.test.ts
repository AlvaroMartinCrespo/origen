import { describe, expect, it } from "vitest";
import { slugify, similarity } from "@/lib/text";
import { canPublishAutomatically, evaluateQuality } from "@/modules/quality";
import { contentSchema, webUrlSchema } from "@/types/content";
import { articleFixture, sourceFixtures as sources } from "./fixtures";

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
  it("permite publicar sin fuentes pero no con referencias inventadas", () => {
    const article = articleFixture();
    const withoutReferences = {
      ...article,
      sections: article.sections.map((section) => ({
        ...section,
        sourceUrls: [],
      })),
    };
    expect(contentSchema.safeParse(withoutReferences).success).toBe(true);
    expect(evaluateQuality(withoutReferences, [], []).eligible).toBe(true);
    expect(evaluateQuality(article, [], []).eligible).toBe(false);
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

describe("publicacion automatica", () => {
  it("permite un articulo apto sin inventar una revision humana", () => {
    const quality = evaluateQuality(articleFixture(), sources, []);
    expect(canPublishAutomatically(quality.checks, quality.score)).toBe(true);
  });
  it("bloquea controles ausentes, fallidos y puntuaciones insuficientes", () => {
    const quality = evaluateQuality(articleFixture(), sources, []);
    expect(canPublishAutomatically([], 100)).toBe(false);
    expect(
      canPublishAutomatically(
        quality.checks.filter((check) => check.check !== "sources"),
        100,
      ),
    ).toBe(false);
    expect(
      canPublishAutomatically(
        quality.checks.map((check) => ({
          ...check,
          passed: check.check !== "sensitive",
        })),
        100,
      ),
    ).toBe(false);
    expect(canPublishAutomatically(quality.checks, 80)).toBe(false);
  });
});

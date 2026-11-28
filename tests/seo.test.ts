import { describe, expect, it } from "vitest";
import { articleJsonLd, serializeJsonLd, pageMetadata } from "@/modules/seo";
import { relatedPages } from "@/modules/linking";
import type { Article } from "@/types/content";

/** Articulo minimo para comprobar enlaces y metadatos sin base de datos. */
const article = {
  id: "first",
  slug: "exploracion",
  topicSlug: "espacio",
  publishedAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-02T00:00:00Z",
  lastReviewedAt: null,
  sources: [],
  content: {
    title: "Exploracion espacial",
    metaDescription: "Descripcion",
    entities: ["NASA"],
    faq: [],
  },
} as unknown as Article;

describe("SEO y circulacion", () => {
  it("escapa cierres de script dentro de JSON-LD", () => {
    expect(
      serializeJsonLd({ title: "</script><script>alert(1)</script>" }),
    ).not.toContain("<");
  });
  it("no inventa FAQ ni altera las fechas reales", () => {
    const graph = articleJsonLd(article)["@graph"];
    expect(graph).toHaveLength(2);
    expect(graph[0]).toMatchObject({
      dateModified: article.updatedAt,
      datePublished: article.publishedAt,
    });
  });
  it("excluye la propia pagina y candidatos duplicados", () => {
    const candidate = { ...article, id: "second", slug: "otra" };
    expect(relatedPages(article, [article, candidate, candidate])).toEqual([
      candidate,
    ]);
  });
  it("mantiene localhost fuera de indexacion", () => {
    expect(pageMetadata("Titulo", "Descripcion", "/").robots).toMatchObject({
      index: false,
    });
  });
});

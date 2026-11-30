import { describe, expect, it } from "vitest";
import {
  articleJsonLd,
  authorJsonLd,
  serializeJsonLd,
  pageMetadata,
  organizationJsonLd,
  collectionJsonLd,
  aboutJsonLd,
  escapeXml,
} from "@/modules/seo";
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
    answerSummary: "Resumen de la exploracion",
    sections: [
      {
        heading: "Instrumentos",
        paragraphs: ["Telescopios y sondas"],
        sourceUrls: [],
      },
    ],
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
    expect(graph).toHaveLength(3);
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
  it("incluye portada social y limita las vistas previas de paginas privadas", () => {
    const metadata = pageMetadata("Titulo", "Descripcion", "/admin", false);
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image" });
    expect(metadata.openGraph).toMatchObject({
      images: [
        { width: 1200, height: 630, alt: "Origen: actualidad con contexto" },
      ],
    });
    expect(metadata.robots).toMatchObject({
      index: false,
      follow: false,
      googleBot: { index: false, follow: false },
    });
  });
  it("conecta la organizacion, el sitio y la politica editorial por identificadores", () => {
    const graph = organizationJsonLd()["@graph"];
    expect(graph.map((entry) => entry["@type"])).toEqual([
      "Organization",
      "WebSite",
      "Person",
    ]);
    expect(graph[1]).toMatchObject({ publisher: { "@id": graph[0]["@id"] } });
    expect(aboutJsonLd()["@graph"][0]).toMatchObject({
      "@type": "AboutPage",
      mainEntity: { "@id": graph[0]["@id"] },
    });
  });
  it("identifica a Álvaro Martín Crespo como autor personal con su foto y sus redes reales", () => {
    const author = authorJsonLd();
    expect(author).toMatchObject({
      "@type": "Person",
      name: "Álvaro Martín Crespo",
      sameAs: [
        "https://devalvaro.vercel.app/about",
        "https://www.linkedin.com/in/alvaromartincrespo/",
        "https://www.instagram.com/alvaro.martin.crespo.00/",
        "https://bsky.app/profile/alvaromartincrespo.bsky.social",
        "https://www.tiktok.com/@alvaro.martin.crespo",
        "https://github.com/AlvaroMartinCrespo",
        "https://x.com/ReactAlvaro",
        "https://devalvaro.vercel.app/",
      ],
      alternateName: "AMC",
      jobTitle: "Desarrollador Frontend",
      worksFor: { "@type": "Organization", name: "DSS Network" },
      address: { addressLocality: "Sevilla", addressCountry: "ES" },
      url: "https://devalvaro.vercel.app/about",
      image: expect.stringContaining("/images/alvaro-martin-crespo.webp"),
    });
    expect(articleJsonLd(article)["@graph"][0]).toMatchObject({
      author,
      publisher: { "@id": expect.stringContaining("#organization") },
    });
    expect(pageMetadata("Titulo", "Descripcion", "/").authors).toEqual([
      { name: author.name, url: "https://devalvaro.vercel.app/about" },
    ]);
  });
  it("describe el listado visible y sus migas sin crear enlaces a otras paginas", () => {
    const graph = collectionJsonLd(
      "Espacio",
      "Descripcion",
      "/tema/espacio?page=2",
      [article],
    )["@graph"];
    expect(graph[1]).toMatchObject({
      "@type": "ItemList",
      numberOfItems: 1,
      itemListElement: [{ position: 1, name: article.content.title }],
    });
    expect(graph[2]).toMatchObject({ "@type": "BreadcrumbList" });
    expect(
      collectionJsonLd("Inicio", "Descripcion", "/", [])["@graph"],
    ).toHaveLength(2);
  });
  it("incluye el cuerpo visible, la seccion y una imagen valida en el articulo", () => {
    expect(articleJsonLd(article)["@graph"][0]).toMatchObject({
      articleSection: "Espacio",
      keywords: "NASA",
      articleBody: expect.stringContaining("Telescopios y sondas"),
      image: {
        width: 1200,
        height: 630,
        url: expect.stringContaining("/images/og-cover.jpg"),
      },
    });
  });
  it("escapa caracteres especiales XML para texto y URLs con parametros", () => {
    expect(escapeXml('https://example.com/?a=1&b=<"x">')).toBe(
      "https://example.com/?a=1&amp;b=&lt;&quot;x&quot;&gt;",
    );
  });
});

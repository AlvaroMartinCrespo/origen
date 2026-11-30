import { beforeEach, describe, expect, it, vi } from "vitest";
import Parser from "rss-parser";
import type { Article } from "@/types/content";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { articleFixture, sourceFixtures, textArticleFixture } from "./fixtures";

/** Consultas simuladas: las rutas nunca acceden a borradores ni a servicios reales. */
const publishing = vi.hoisted(() => ({
  getPublishedPages: vi.fn(),
  getSitemapPages: vi.fn(),
  getPublishedPage: vi.fn(),
  getLinkedPages: vi.fn(),
}));
/** Identidad de produccion ficticia; permite comprobar ambos estados de indexacion. */
const site = vi.hoisted(() => ({
  name: "Origen",
  description: "Ciencia & espacio",
  url: "https://origen.example",
  locale: "es_ES",
  language: "es",
  social: [],
  author: {
    name: "Álvaro Martín Crespo",
    path: "/sobre-origen#autor",
    profileUrl: "https://devalvaro.vercel.app/about",
    alternateName: "AMC",
    jobTitle: "Desarrollador Frontend",
    knowsAbout: ["React"],
    worksFor: "DSS Network",
    location: { locality: "Sevilla", country: "ES" },
    image: null as `/${string}` | null,
    social: [] as { name: string; url: string }[],
  },
  indexingEnabled: true,
}));
vi.mock("@/modules/publishing", () => publishing);
vi.mock("@/config/site", () => ({ siteConfig: site }));

import { GET as feed } from "@/app/feed.xml/route";
import { GET as llms } from "@/app/llms.txt/route";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import manifest from "@/app/manifest";
import ArticlePage, { generateMetadata } from "@/app/[slug]/page";
import { AuthorSignature } from "@/components/author-signature";
import ErrorPage from "@/app/error";

/** Contenido con caracteres que rompen XML o Markdown si se interpolan sin escapar. */
const article = {
  slug: "ciencia-espacio",
  topicSlug: "espacio",
  publishedAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-03T00:00:00Z",
  content: {
    title: 'Ciencia & espacio <nuevos> "hallazgos"',
    metaDescription: "Observacion & contexto <sin inventar>",
    entities: ["NASA & ESA"],
  },
} as Article;

beforeEach(() => {
  vi.clearAllMocks();
  site.indexingEnabled = true;
  site.author.image = null;
  site.author.social = [];
  publishing.getLinkedPages.mockResolvedValue([]);
  publishing.getPublishedPages.mockResolvedValue({
    articles: [article],
    hasMore: false,
  });
  publishing.getSitemapPages.mockResolvedValue([
    {
      slug: article.slug,
      topicSlug: article.topicSlug,
      updatedAt: article.updatedAt,
    },
  ]);
});

describe("rutas SEO y GEO", () => {
  it("muestra la firma y el enlace tematico sin avisos editoriales publicos", async () => {
    publishing.getPublishedPage.mockResolvedValue({
      ...article,
      id: "published",
      content: textArticleFixture(),
      sources: [],
      lastReviewedAt: null,
    });
    const params = Promise.resolve({ slug: article.slug });
    const html = renderToStaticMarkup(await ArticlePage({ params }));
    expect(html).toContain("Álvaro Martín Crespo");
    expect(html).toMatch(
      /<p class="author-name"><a href="https:\/\/devalvaro\.vercel\.app\/about" target="_blank" rel="author noopener noreferrer"[^>]*>Álvaro Martín Crespo<svg/,
    );
    expect(html).not.toContain('href="/sobre-origen#autor"');
    expect(html).not.toContain("Generado con IA");
    expect(html).not.toContain("Sin revision humana registrada");
    expect(html).not.toContain("Análisis de contexto generado");
    expect(html).not.toContain("Sobre este analisis");
    expect(html).not.toContain('class="disclosure"');
    expect(html).not.toContain('class="source-list"');
    expect(html).toContain('href="/tema/espacio"');
    expect(html).toContain("Más sobre Espacio");
    expect(await generateMetadata({ params })).toMatchObject({
      authors: [
        {
          name: "Álvaro Martín Crespo",
          url: "https://devalvaro.vercel.app/about",
        },
      ],
      openGraph: { authors: ["https://devalvaro.vercel.app/about"] },
    });
  });
  it("conserva las fuentes cuando se han aportado al articulo", async () => {
    publishing.getPublishedPage.mockResolvedValue({ ...article, id: "published", content: articleFixture(), sources: sourceFixtures, lastReviewedAt: null });
    const html = renderToStaticMarkup(await ArticlePage({ params: Promise.resolve({ slug: article.slug }) }));
    expect(html).toContain("Fuentes consultadas");
    expect(html).toContain('href="https://science.nasa.gov/"');
  });
  it("sirve el articulo publicado aunque falle el indice de relacionados", async () => {
    const content = textArticleFixture();
    const current = { ...article, id: "published", content, sources: [], lastReviewedAt: null };
    publishing.getPublishedPage.mockResolvedValue(current);
    publishing.getLinkedPages.mockRejectedValueOnce(
      Object.assign(new Error("The query requires an index"), { code: 9 }),
    );
    const params = Promise.resolve({ slug: article.slug });
    const html = renderToStaticMarkup(await ArticlePage({ params }));
    expect(html).toContain(content.title);
    expect(html).toContain(content.answerSummary);
    expect(html).toContain('type="application/ld+json"');
    expect(html).not.toContain("Sigue explorando");
    expect(publishing.getLinkedPages).toHaveBeenCalledWith(current.id);
    expect(await generateMetadata({ params })).toMatchObject({
      title: { absolute: `${content.metaTitle} | Origen` },
    });
  });
  it("conserva los relacionados cuando Firestore responde correctamente", async () => {
    const current = { ...article, id: "published", content: textArticleFixture(), sources: [], lastReviewedAt: null };
    const related = { ...current, id: "related", slug: "otro-articulo", content: { ...current.content, title: "Otro articulo de ciencia" } };
    publishing.getPublishedPage.mockResolvedValue(current);
    publishing.getLinkedPages.mockResolvedValueOnce([related]);
    const html = renderToStaticMarkup(await ArticlePage({ params: Promise.resolve({ slug: article.slug }) }));
    expect(html).toContain("Sigue explorando");
    expect(html).toContain('href="/otro-articulo"');
  });
  it("no oculta errores de la lectura principal", async () => {
    const error = new Error("No se puede leer el articulo");
    publishing.getPublishedPage.mockRejectedValueOnce(error);
    await expect(ArticlePage({ params: Promise.resolve({ slug: article.slug }) })).rejects.toThrow(error.message);
  });
  it("muestra solo la referencia opaca del error, no sus detalles privados", () => {
    const error = Object.assign(new Error("detalle privado"), { digest: "12345" });
    const html = renderToStaticMarkup(createElement(ErrorPage, { error, reset: vi.fn() }));
    expect(html).toContain("12345");
    expect(html).not.toContain("detalle privado");
  });
  it("solo muestra el retrato y las redes cuando se configuran datos reales", () => {
    const empty = renderToStaticMarkup(createElement(AuthorSignature));
    expect(empty).not.toContain("<img");
    expect(empty).not.toContain("<nav");
    site.author.image = "/images/test-author.jpg";
    site.author.social = [
      { name: "Perfil", url: "https://social.example/alvaro" },
    ];
    const configured = renderToStaticMarkup(createElement(AuthorSignature));
    expect(configured).toContain('alt="Álvaro Martín Crespo"');
    expect(configured).toContain('width="64"');
    expect(configured).toContain('href="https://social.example/alvaro"');
    expect(configured).toContain('rel="me noopener noreferrer"');
  });
  it("genera RSS parseable conservando texto, enlaces y fechas reales", async () => {
    const response = await feed();
    const xml = await response.text();
    const parsed = await new Parser().parseString(xml);
    expect(response.headers.get("Content-Type")).toContain(
      "application/rss+xml",
    );
    expect(xml).toContain("Ciencia &amp; espacio &lt;nuevos&gt;");
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].title).toBe(article.content.title);
    expect(parsed.items[0].link).toBe("https://origen.example/ciencia-espacio");
    expect(parsed.items[0].isoDate).toBe(
      new Date(article.publishedAt).toISOString(),
    );
    expect(xml).toContain(new Date(article.updatedAt).toUTCString());
  });
  it("no inventa fechas ni elementos con el catalogo vacio", async () => {
    publishing.getPublishedPages.mockResolvedValue({
      articles: [],
      hasMore: false,
    });
    const xml = await (await feed()).text();
    expect((await new Parser().parseString(xml)).items).toHaveLength(0);
    expect(xml).not.toContain("lastBuildDate");
  });
  it("llms.txt enlaza publicaciones reales y neutraliza sintaxis de Markdown", async () => {
    publishing.getPublishedPages.mockResolvedValue({
      articles: [
        {
          ...article,
          content: { ...article.content, title: "Titulo [enlace]\ninyectado" },
        },
      ],
    });
    const response = await llms();
    const body = await response.text();
    expect(response.headers.get("Content-Type")).toContain("text/markdown");
    expect(body).toContain("https://origen.example/ciencia-espacio");
    expect(body).toContain("https://origen.example/feed.xml");
    expect(body).not.toContain("[enlace]");
    expect(body).not.toContain("\ninyectado");
  });
  it("sitemap publica solo URLs del catalogo y conserva su ultima modificacion", async () => {
    const entries = await sitemap();
    expect(
      entries.find((entry) => entry.url.endsWith("/ciencia-espacio")),
    ).toMatchObject({
      lastModified: article.updatedAt,
      images: ["https://origen.example/images/og-cover.jpg"],
    });
    expect(entries.some((entry) => entry.url.endsWith("/tema/espacio"))).toBe(
      true,
    );
    expect(
      entries.some(
        (entry) => entry.url.includes("/admin") || entry.url.includes("/api/"),
      ),
    ).toBe(false);
    expect(robots().rules).toMatchObject({
      allow: "/",
      disallow: ["/api/", "/admin"],
    });
    expect(robots().sitemap).toBe("https://origen.example/sitemap.xml");
  });
  it("mantiene el bloqueo de indexacion y no consulta el sitemap en previews", async () => {
    site.indexingEnabled = false;
    expect(await sitemap()).toEqual([]);
    expect(publishing.getSitemapPages).not.toHaveBeenCalled();
    expect(robots().rules).toMatchObject({ disallow: "/" });
    expect((await feed()).headers.get("X-Robots-Tag")).toBe("noindex");
  });
  it("declara iconos instalables y la identidad editorial real", () => {
    expect(manifest()).toMatchObject({
      short_name: "Origen",
      start_url: "/",
      lang: "es-ES",
      icons: [
        { src: "/icon-192.png", sizes: "192x192" },
        { src: "/icon-512.png", sizes: "512x512" },
      ],
    });
  });
});

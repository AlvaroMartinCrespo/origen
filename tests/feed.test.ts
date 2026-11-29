import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Feed } from "@/components/feed";

vi.mock("server-only", () => ({}));
vi.mock("@/modules/publishing", () => ({
  getPublishedPages: async () => ({ articles: [], hasMore: false }),
  getSitemapPages: async () => [{ slug: "articulo", updatedAt: "2026-01-01", topicSlug: "educacion-internacional" }],
}));

import Home from "@/app/page";

/**
 * Renderiza el listado vacio sin navegador ni base de datos.
 * @param page Pagina actual del listado.
 * @param hasMore Indica si existe una pagina siguiente.
 * @param basePath Ruta del tema o de la portada.
 * @returns HTML del estado vacio y su navegacion.
 */
function renderFeed(page = 1, hasMore = false, basePath = "/"): string {
  return renderToStaticMarkup(
    createElement(Feed, { articles: [], page, hasMore, basePath }),
  );
}

describe("presentacion y navegacion del feed", () => {
  it("expone la imagen LCP en el HTML con prioridad alta y variantes responsive", async () => {
    const markup = renderToStaticMarkup(
      await Home({ searchParams: Promise.resolve({}) }),
    );
    expect(markup).toContain('class="masthead-image"');
    expect(markup).toContain('fetchPriority="high"');
    expect(markup).toContain('loading="eager"');
    expect(markup).toContain('sizes="100vw"');
    expect(markup).toContain("srcSet=");
  });
  it("muestra mas temas bajo un desplegable que incluye categorias dinamicas", async () => {
    const markup = renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) }));
    expect(markup).toContain('class="topic-more"');
    expect(markup).toContain("Mostrar más temas");
    expect(markup).toContain('href="/tema/educacion-internacional"');
    expect(markup).toContain("Mostrar menos temas");
  });
  it("conserva el mensaje vacio y oculta el simbolo decorativo a lectores de pantalla", () => {
    const markup = renderFeed();
    expect(markup).toContain("Todavía no hay publicaciones");
    expect(markup).toContain("El próximo punto de partida está por llegar.");
    expect(markup).toContain('class="empty-symbol" aria-hidden="true"');
    expect(markup).not.toContain('class="pagination"');
  });

  it("mantiene el enlace a la siguiente pagina de portada", () => {
    const markup = renderFeed(1, true);
    expect(markup).toContain('aria-label="Paginacion"');
    expect(markup).toContain('href="/?page=2"');
    expect(markup).toContain('rel="next"');
    expect(markup).not.toContain('rel="prev"');
  });

  it("regresa a la primera pagina del tema sin parametro redundante", () => {
    const markup = renderFeed(2, false, "/tema/ciencia");
    expect(markup).toContain('href="/tema/ciencia"');
    expect(markup).toContain('rel="prev"');
    expect(markup).not.toContain("?page=1");
    expect(markup).not.toContain('rel="next"');
  });
});

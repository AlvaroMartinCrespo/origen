import { afterEach, describe, expect, it, vi } from "vitest";
import { pipelineConfig } from "@/config/pipeline";
import {
  extractSource,
  fetchSourceText,
  sourceUrl,
  selectSourcePair,
} from "@/modules/discovery/sources";

afterEach(() => vi.unstubAllGlobals());

describe("frontera de recuperacion de fuentes", () => {
  it("autoriza los feeds generalistas y sus paginas sin permitir hosts arbitrarios", () => {
    for (const feed of pipelineConfig.feeds)
      expect(() => sourceUrl(feed.url)).not.toThrow();
    for (const url of [
      "https://elpais.com/cultura/",
      "https://www.bbc.com/mundo/",
      "https://www.dw.com/es/",
    ]) {
      expect(() => sourceUrl(url)).not.toThrow();
    }
    expect(() => sourceUrl("https://elpais.com.evil.test/noticia")).toThrow();
  });
  it("espera a tener dos fuentes relacionadas y evita URLs duplicadas", () => {
    const candidate = {
      id: "one",
      title: "NASA prepara nueva mision lunar Artemis",
      topic_slug: "espacio",
      source_url: "https://www.nasa.gov/one",
    };
    const related = {
      ...candidate,
      id: "two",
      title: "Nueva mision lunar Artemis prepara sus instrumentos",
      source_url: "https://www.nasa.gov/two",
    };
    expect(selectSourcePair([candidate])).toBeNull();
    expect(
      selectSourcePair([
        candidate,
        { ...related, source_url: candidate.source_url },
      ]),
    ).toBeNull();
    expect(
      selectSourcePair([
        candidate,
        { ...related, title: "Descubren nueva especie marina tropical" },
      ]),
    ).toBeNull();
    expect(selectSourcePair([candidate, related])).toEqual([
      candidate,
      related,
    ]);
  });
  it("bloquea IPs privadas, credenciales, puertos y hosts no autorizados", () => {
    for (const url of [
      "http://127.0.0.1/",
      "https://localhost/",
      "https://www.nasa.gov.evil.test/",
      "https://user:pass@www.nasa.gov/",
      "https://www.nasa.gov:1234/",
    ])
      expect(() => sourceUrl(url)).toThrow();
    expect(sourceUrl("https://www.nasa.gov/news/#content").href).toBe(
      "https://www.nasa.gov/news/",
    );
  });
  it("extrae texto y descarta scripts, navegacion y HTML", () => {
    const html = `<title>Fuente NASA</title><article><script>NO_INCLUIR</script><nav>MENU</nav><h1>Observaciones planetarias</h1><p>${"Instrumentos y mediciones verificables. ".repeat(10)}</p></article>`;
    const source = extractSource(html, "https://www.nasa.gov/");
    expect(source.title).toBe("Fuente NASA");
    expect(source.text).not.toContain("NO_INCLUIR");
    expect(source.text).not.toContain("MENU");
    expect(source.text).not.toContain("<p>");
  });
  it("rechaza respuestas demasiado grandes sin leerlas", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response("texto", { headers: { "content-length": "999999999" } }),
        ),
    );
    await expect(fetchSourceText("https://www.nasa.gov/")).rejects.toThrow(
      "demasiado grande",
    );
  });
  it("no sigue redirecciones y exige suficiente material", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("<p>Breve</p>")),
    );
    await fetchSourceText("https://www.nasa.gov/");
    expect(fetch).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({ redirect: "error" }),
    );
    expect(() =>
      extractSource("<p>Breve</p>", "https://www.nasa.gov/"),
    ).toThrow();
  });
});

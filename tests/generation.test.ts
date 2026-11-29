import { afterEach, describe, expect, it, vi } from "vitest";
import { buildBrief } from "@/modules/generation";
import { GeminiProvider } from "@/providers/ai/gemini";
import { isAuthorized } from "@/lib/http";
import * as environment from "@/lib/env";
import { articleFixture } from "./fixtures";

vi.mock("server-only", () => ({}));

/** Fuente local suficiente para construir un brief sin red. */
const source = {
  title: "NASA",
  url: "https://www.nasa.gov/",
  text: "Observaciones de planetas mediante instrumentos calibrados. ".repeat(
    4,
  ),
  accessedAt: "2026-01-01T00:00:00.000Z",
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("brief y proveedor", () => {
  it("acepta temas generales y rechaza segmentos tematicos invalidos", () => {
    expect(
      buildBrief("Exploracion planetaria", "espacio", [], []),
    ).toMatchObject({
      intent: "analizar",
      sources: [],
      asOf: expect.any(String),
    });
    expect(
      buildBrief("La actualidad de las finanzas", "finanzas", [source], [])
        .topicSlug,
    ).toBe("finanzas");
    expect(
      buildBrief("Seleccion editorial de actualidad", "actualidad", [], [])
        .autonomous,
    ).toBe(true);
    expect(() =>
      buildBrief("Exploracion planetaria", "../finanzas", [source], []),
    ).toThrow();
    expect(
      buildBrief("Exploracion planetaria", "espacio", [source], []).sources,
    ).toEqual([source]);
  });
  it("no expone rutas cron si el secreto no esta configurado", () => {
    expect(
      isAuthorized(new Request("http://localhost/api/cron/generate")),
    ).toBe(false);
  });
  it("expone limites conservadores y una identidad estable", () => {
    const provider = new GeminiProvider();
    expect(provider.name).toBe("gemini");
    expect(provider.limits.requestsPerDay).toBeGreaterThan(0);
  });
  it("investiga y redacta en una sola llamada, con citas de los metadatos y no del JSON", async () => {
    vi.spyOn(environment, "requireEnv").mockReturnValue("test-key-not-for-production");
    vi.stubEnv("GEMINI_PUBLIC_GROUNDING_AUTHORIZED", "true");
    const article = articleFixture();
    article.sections[0].sourceUrls = ["https://inventada.example/"];
    const text = JSON.stringify({ ...article, topicSlug: "espacio" });
    const refs = ["https://science.nasa.gov/", "https://www.esa.int/"];
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text }] },
        groundingMetadata: {
          webSearchQueries: ["actualidad exploracion planetaria"],
          groundingChunks: refs.map((uri) => ({ web: { uri, title: "Observacion" } })),
          groundingSupports: [{ segment: { text: article.sections[0].paragraphs[0] }, groundingChunkIndices: [0, 1] }],
        },
      }],
    })));
    vi.stubGlobal("fetch", fetchMock);
    const result = await new GeminiProvider().generate(buildBrief("Seleccion editorial de actualidad", "actualidad", [], []));
    expect(fetchMock).toHaveBeenCalledOnce();
    const request = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(request.tools).toEqual([{ google_search: {} }]);
    expect(request.generationConfig).not.toHaveProperty("responseMimeType");
    expect(result.sources?.map((source) => source.url)).toEqual(refs);
    expect(result.content.sections[0].sourceUrls).toEqual(refs);
    expect(result.sources?.every((source) => source.grounded)).toBe(true);
  });

  it("rechaza una noticia con enlaces inventados y sin grounding real", async () => {
    vi.stubEnv("GEMINI_PUBLIC_GROUNDING_AUTHORIZED", "true");
    vi.spyOn(environment, "requireEnv").mockReturnValue("test-key-not-for-production");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({ ...articleFixture(), topicSlug: "espacio" }) }] } }] }))));
    await expect(new GeminiProvider().generate(buildBrief("Seleccion editorial de actualidad", "actualidad", [], []))).rejects.toThrow("Google Search");
  });

  it("no usa Google Search para redistribuir resultados sin autorizacion", async () => {
    vi.stubEnv("GEMINI_PUBLIC_GROUNDING_AUTHORIZED", "false");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(new GeminiProvider().generate(buildBrief("Seleccion editorial de actualidad", "actualidad", [], []))).rejects.toThrow("autorizacion");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([139, 140, 160, 161])(
    "valida la longitud SEO de una nueva descripcion de %i caracteres",
    async (length) => {
      vi.spyOn(environment, "requireEnv").mockReturnValue(
        "test-key-not-for-production",
      );
      const content = {
        topicSlug: "economia",
        title: "La exploracion planetaria",
        metaTitle: "La exploracion planetaria",
        metaDescription: "Contexto sobre exploracion planetaria. "
          .repeat(5)
          .slice(0, length),
        answerSummary: source.text,
        sections: [
          {
            heading: "Como se exploran los planetas",
            paragraphs: [source.text],
            sourceUrls: [source.url],
          },
        ],
        faq: [],
        entities: ["NASA"],
        relatedTopics: [],
        sensitive: false,
      };
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: "STOP",
                content: { parts: [{ text: JSON.stringify(content) }] },
              },
            ],
          }),
        ),
      );
      vi.stubGlobal("fetch", fetchMock);
      const result = new GeminiProvider().generate(
        buildBrief("Exploracion planetaria", "espacio", [source], []),
      );
      if (length >= 140 && length <= 160) {
        await expect(result).resolves.toMatchObject({
          topicSlug: "economia",
          content: { metaDescription: content.metaDescription },
        });
      } else {
        await expect(result).rejects.toThrow();
      }
      const request = JSON.parse(fetchMock.mock.calls[0][1].body);
      expect(
        request.generationConfig.responseJsonSchema.properties.metaDescription,
      ).toMatchObject({ minLength: 140, maxLength: 160 });
      expect(request.systemInstruction.parts[0].text).toContain(
        "blog generalista",
      );
      expect(request.generationConfig.responseJsonSchema.required).toContain(
        "topicSlug",
      );
    },
  );
});

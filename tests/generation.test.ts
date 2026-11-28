import { afterEach, describe, expect, it, vi } from "vitest";
import { buildBrief } from "@/modules/generation";
import { GeminiProvider } from "@/providers/ai/gemini";
import { isAuthorized } from "@/lib/http";

/** Fuente local suficiente para construir un brief sin red. */
const source = {
  title: "NASA",
  url: "https://www.nasa.gov/",
  text: "Observaciones de planetas mediante instrumentos calibrados. ".repeat(
    4,
  ),
  accessedAt: "2026-01-01T00:00:00.000Z",
};

afterEach(() => vi.unstubAllGlobals());

describe("brief y proveedor", () => {
  it("rechaza material ausente y hubs no autorizados", () => {
    expect(() =>
      buildBrief("Exploracion planetaria", "espacio", [], []),
    ).toThrow();
    expect(() =>
      buildBrief("Exploracion planetaria", "finanzas", [source], []),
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
});

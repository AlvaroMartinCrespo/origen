import { describe, expect, it } from "vitest";
import { jobPayloadSchema } from "@/modules/jobs/payload";
import type { SourceMaterial } from "@/types/content";
import { groundedFixtures, sourceFixtures } from "./fixtures";

const payload = {
  title: "Seleccion editorial de actualidad",
  topicSlug: "actualidad",
};

describe("contrato de fuentes de la cola editorial", () => {
  it("acepta la solicitud autonoma sin fuentes previas", () => {
    expect(jobPayloadSchema.parse({ ...payload, sources: [] }).sources).toEqual([]);
  });

  it("mantiene la compatibilidad con trabajos anteriores", () => {
    expect(jobPayloadSchema.parse({ ...payload, sources: sourceFixtures }).sources)
      .toEqual(sourceFixtures);
  });

  it("conserva grounded y permite referencias sin texto descargado", () => {
    const sources: SourceMaterial[] = jobPayloadSchema.parse({
      ...payload,
      sources: groundedFixtures,
    }).sources;
    expect(sources).toEqual(groundedFixtures);
    expect(sources.every((source) => source.grounded === true)).toBe(true);
  });

  it("rechaza extractos vacios sin grounding, marcadores invalidos y URLs inseguras", () => {
    for (const source of [
      { ...sourceFixtures[0], text: "" },
      { ...groundedFixtures[0], grounded: false },
      { ...groundedFixtures[0], grounded: "true" },
      { ...groundedFixtures[0], url: "javascript:alert(1)" },
    ]) {
      expect(jobPayloadSchema.safeParse({ ...payload, sources: [source] }).success)
        .toBe(false);
    }
  });
});

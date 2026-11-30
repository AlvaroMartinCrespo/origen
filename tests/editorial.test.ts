import { beforeEach, describe, expect, it, vi } from "vitest";
import { articleFixture, sourceFixtures, textArticleFixture } from "./fixtures";
import { slugify } from "@/lib/text";
import { resolveTopic } from "@/config/pipeline";

/** Integraciones simuladas del pipeline editorial sin red, IA ni base de datos real. */
const mocks = vi.hoisted(() => ({
  daily: vi.fn(),
  candidates: vi.fn(),
  feed: vi.fn(),
  retrieve: vi.fn(),
  enqueue: vi.fn(),
  titles: vi.fn(),
  claim: vi.fn(),
  reserve: vi.fn(),
  complete: vi.fn(),
  update: vi.fn(),
  usage: vi.fn(),
  generate: vi.fn(),
  publicPages: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase", () => ({
  documentKey: (value: string) => value,
  adminDatabase: () => {
    const query = {
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      get: mocks.candidates,
    };
    return {
      doc: () => ({ get: mocks.daily }),
      collection: (name: string) =>
        name === "ai_usage" ? { doc: () => ({ update: mocks.usage }) } : query,
    };
  },
}));
vi.mock("@/modules/jobs/storage", () => ({
  existingEditorialHistory: mocks.titles,
  claimGenerationJob: mocks.claim,
  reserveAIRequest: mocks.reserve,
  completeGeneration: mocks.complete,
  updateClaimedJob: mocks.update,
}));
vi.mock("@/modules/jobs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/jobs")>()),
  enqueueGeneration: mocks.enqueue,
}));
vi.mock("@/modules/discovery/sources", () => ({
  fetchSourceText: mocks.feed,
  retrieveSource: mocks.retrieve,
  sourceUrl: (value: string) => new URL(value),
}));
vi.mock("@/providers/ai", () => ({
  getAIProvider: () => ({
    limits: { requestsPerMinute: 2, requestsPerDay: 10 },
    generate: mocks.generate,
  }),
}));
vi.mock("@/modules/publishing", () => ({
  getPublishedPages: mocks.publicPages,
}));

import { discoverTopics } from "@/modules/discovery";
import { runGenerationJob } from "@/modules/jobs";
import TopicPage, { generateMetadata } from "@/app/tema/[topic]/page";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.daily.mockResolvedValue({ get: () => undefined });
  mocks.candidates.mockResolvedValue({ docs: [] });
  mocks.feed.mockResolvedValue(
    '<rss version="2.0"><channel><title>Actualidad</title></channel></rss>',
  );
  mocks.enqueue.mockResolvedValue({
    queued: true,
    slug: "seleccion-editorial",
  });
  mocks.titles.mockResolvedValue([{ title: "Un asunto ya publicado", summary: "" }]);
  mocks.claim.mockResolvedValue({
    id: "job",
    attempts: 1,
    claim_token: "token",
    prompt_version: "1.2.0",
    payload: {
      title: "Seleccion editorial de actualidad",
      topicSlug: "actualidad",
      sources: sourceFixtures,
    },
  });
  mocks.reserve.mockResolvedValue("usage");
  mocks.generate.mockResolvedValue({
    content: textArticleFixture(),
    topicSlug: "cultura",
    inputTokens: 10,
    outputTokens: 20,
  });
  mocks.complete.mockResolvedValue({ status: "published", pageId: "page" });
  mocks.publicPages.mockResolvedValue({ articles: [], hasMore: false });
});

describe("descubrimiento autonomo compartido", () => {
  it("reserva el dia en automatico y prepara un brief abierto", async () => {
    await expect(discoverTopics()).resolves.toMatchObject({
      queued: 1,
      slug: "seleccion-editorial",
    });
    expect(mocks.daily).toHaveBeenCalledOnce();
    expect(mocks.enqueue).toHaveBeenCalledWith(
      expect.stringContaining("Seleccion editorial de actualidad"),
      "actualidad",
      [],
      new Date().toISOString().slice(0, 10),
    );
  });

  it("no repite el descubrimiento automatico reservado", async () => {
    mocks.daily.mockResolvedValue({
      get: (field: string) => field === "job_id" ? "reserved-job" : new Date().toISOString().slice(0, 10),
    });
    await expect(discoverTopics()).resolves.toMatchObject({
      queued: 0,
      status: "already-queued",
      jobId: "reserved-job",
    });
    expect(mocks.enqueue).not.toHaveBeenCalled();
    expect(mocks.feed).not.toHaveBeenCalled();
  });

  it("prepara solicitudes manuales independientes sin leer ni consumir la reserva diaria", async () => {
    await discoverTopics(true);
    await discoverTopics(true);
    expect(mocks.daily).not.toHaveBeenCalled();
    expect(mocks.enqueue).toHaveBeenCalledTimes(2);
    expect(mocks.enqueue).toHaveBeenCalledWith(
      expect.any(String),
      "actualidad",
      [],
      undefined,
    );
    expect(mocks.enqueue.mock.calls[0][0]).not.toBe(
      mocks.enqueue.mock.calls[1][0],
    );
  });

  it("no consulta RSS, candidatos ni descarga fuentes, aunque existan errores externos", async () => {
    mocks.feed.mockRejectedValue(new Error("No disponible"));
    await expect(discoverTopics(true)).resolves.toMatchObject({
      status: "gemini-text-queued", errors: [], queued: 1,
    });
    expect(mocks.feed).not.toHaveBeenCalled();
    expect(mocks.candidates).not.toHaveBeenCalled();
    expect(mocks.retrieve).not.toHaveBeenCalled();
    expect(mocks.enqueue).toHaveBeenCalledWith(
      expect.any(String), "actualidad", [], undefined,
    );
  });
});

describe("seleccion editorial de Gemini", () => {
  it("ignora las fuentes de trabajos autonomos antiguos", async () => {
    const unused = {
      ...sourceFixtures[0],
      url: "https://www.bbc.com/mundo/otra-noticia",
    };
    mocks.claim.mockResolvedValue({
      id: "job",
      attempts: 1,
      payload: {
        title: "Seleccion editorial de actualidad",
        topicSlug: "actualidad",
        sources: [...sourceFixtures, unused],
      },
    });
    await runGenerationJob();
    const saved = mocks.complete.mock.calls[0][1];
    expect(saved.sources).not.toContainEqual(unused);
    expect(saved.sources).toEqual([]);
  });

  it("rechaza titulos que no permiten una URL valida", async () => {
    mocks.generate.mockResolvedValue({
      content: { ...articleFixture(), title: "????????????????????" },
      topicSlug: "cultura",
      inputTokens: 0,
      outputTokens: 0,
    });
    await expect(runGenerationJob()).resolves.toMatchObject({
      status: "retry-or-failed",
    });
    expect(mocks.complete).not.toHaveBeenCalled();
  });
  it("guarda el titulo y categoria elegidos, no el identificador interno", async () => {
    await runGenerationJob("manual-job");
    expect(mocks.claim).toHaveBeenCalledWith("manual-job");
    expect(mocks.generate).toHaveBeenCalledWith(
      expect.objectContaining({
        autonomous: true,
        existingTitles: ["Un asunto ya publicado"],
      }),
    );
    expect(mocks.complete).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        slug: slugify(articleFixture().title),
        topicSlug: "cultura",
      }),
    );
  });

  it("permite un analisis autonomo sin fuentes", async () => {
    mocks.claim.mockResolvedValue({
      id: "job",
      attempts: 1,
      payload: {
        title: "Seleccion editorial de actualidad",
        topicSlug: "actualidad",
        sources: [],
      },
    });
    const content = articleFixture();
    mocks.generate.mockResolvedValue({
      content: {
        ...content,
        sections: content.sections.map((section) => ({
          ...section,
          sourceUrls: [],
        })),
      },
      topicSlug: "cultura",
      inputTokens: 0,
      outputTokens: 0,
    });
    await expect(runGenerationJob()).resolves.toMatchObject({ status: "published" });
    expect(mocks.complete).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ sources: [], quality: expect.objectContaining({ eligible: true }) }));
  });

  it("no guarda un analisis que repite el resumen de otro articulo", async () => {
    mocks.titles.mockResolvedValue([{ title: "Otro titulo muy diferente", summary: textArticleFixture().answerSummary }]);
    await expect(runGenerationJob()).resolves.toMatchObject({ status: "retry-or-failed" });
    expect(mocks.complete).not.toHaveBeenCalled();
  });

  it.each(["Gemini HTTP 404: modelo inexistente", 'Gemini HTTP 429: {"quotaValue":"0"}'])("no reintenta un fallo permanente: %s", async (message) => {
    mocks.generate.mockRejectedValue(new Error(message));
    await runGenerationJob();
    expect(mocks.update).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ status: "failed" }));
  });

  it("respeta la cuota antes de pedir a Gemini la seleccion y redaccion", async () => {
    mocks.reserve.mockResolvedValue(null);
    await expect(runGenerationJob()).resolves.toEqual({ status: "deferred" });
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it("resuelve categorias nuevas sin convertir las destacadas en una lista cerrada", () => {
    expect(resolveTopic("educacion-internacional")).toMatchObject({
      slug: "educacion-internacional",
      name: "Educacion internacional",
    });
    expect(resolveTopic("../admin")).toBeNull();
  });
});

describe("categorias publicas abiertas", () => {
  it("sirve una categoria nueva con publicaciones y metadatos propios", async () => {
    mocks.publicPages.mockResolvedValue({
      articles: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          slug: "educacion-internacional",
          topicSlug: "educacion-internacional",
          content: articleFixture(),
          publishedAt: "2026-11-29T04:20:00.000Z",
          updatedAt: "2026-11-29T04:20:00.000Z",
          lastReviewedAt: null,
          sources: sourceFixtures,
        },
      ],
      hasMore: false,
    });
    const params = Promise.resolve({ topic: "educacion-internacional" });
    const searchParams = Promise.resolve({});
    await expect(TopicPage({ params, searchParams })).resolves.toBeTruthy();
    await expect(
      generateMetadata({ params, searchParams }),
    ).resolves.toMatchObject({
      title: { absolute: "Educacion internacional | Origen" },
    });
    expect(mocks.publicPages).toHaveBeenCalledWith(
      1,
      "educacion-internacional",
    );
  });

  it("no crea categorias vacias arbitrarias", async () => {
    await expect(
      TopicPage({
        params: Promise.resolve({ topic: "sin-publicaciones" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow();
  });
});

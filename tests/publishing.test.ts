import { beforeEach, describe, expect, it, vi } from "vitest";

/** Dobles privados para comprobar autorizacion antes de cualquier escritura. */
const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  get: vi.fn(),
  update: vi.fn(),
  set: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/lib/admin-auth", () => ({ requireAdmin: mocks.authorize }));
vi.mock("@/lib/firebase", () => ({
  adminDatabase: () => ({
    collection: () => ({ doc: (id: string) => ({ id }) }),
    doc: (path: string) => ({ path }),
    runTransaction: async (
      operation: (transaction: {
        get: typeof mocks.get;
        update: typeof mocks.update;
        set: typeof mocks.set;
      }) => Promise<unknown>,
    ) => operation({ get: mocks.get, update: mocks.update, set: mocks.set }),
  }),
}));
vi.mock("@/lib/monitoring/bots-monitor", () => ({
  monitoredOperation: async (
    _action: string,
    operation: () => Promise<unknown>,
  ) => operation(),
}));

import { publishDuePages, publishPageNow } from "@/modules/publishing/operations";
import { claimGenerationJob } from "@/modules/jobs/storage";
import { articleFixture, sourceFixtures } from "./fixtures";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorize.mockResolvedValue(undefined);
  mocks.get.mockResolvedValue({
    exists: true,
    get: (field: string) =>
      field === "status"
        ? "review"
        : ["schema", "structure", "sources", "duplicate", "sensitive"].map(
            (check) => ({ check, passed: check !== "sensitive" }),
          ),
  });
});

describe("publicacion manual aislada", () => {
  it("recupera una programacion antigua sin exigir revisor ni puntuacion editorial", async () => {
    mocks.get.mockResolvedValueOnce({
      exists: true,
      ref: { id: "manual-page" },
      get: (field: string) => field === "status" ? "scheduled" : "2020-01-01T00:00:00.000Z",
      data: () => ({
        slug: "manual-page", topic_slug: "ciencia", quality_score: 80,
        content: { ...articleFixture(), sensitive: true },
        page_sources: sourceFixtures.map(source => ({ title: source.title, url: source.url, accessed_at: source.accessedAt })),
        last_reviewed_at: null, auto_publish: false, published_at: null,
      }),
    });
    expect(await publishDuePages("manual-page")).toEqual({ published: 1 });
    expect(mocks.update).toHaveBeenCalledWith({ id: "manual-page" }, expect.objectContaining({ status: "published", scheduled_at: null, auto_publish: false }));
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("conserva el limite diario de las ejecuciones automaticas", async () => {
    mocks.get.mockResolvedValueOnce({
      get: () => new Date().toISOString().slice(0, 10),
    });
    expect(await publishDuePages()).toEqual({ published: 0 });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("publica solo el articulo indicado sin leer ni escribir la reserva diaria", async () => {
    mocks.get.mockResolvedValueOnce({
      exists: true,
      ref: { id: "manual-page" },
      get: (field: string) =>
        field === "status" ? "scheduled" : "2020-01-01T00:00:00.000Z",
      data: () => ({
        slug: "manual-page",
        topic_slug: "ciencia",
        quality_score: 100,
        quality_checks: [
          "schema",
          "structure",
          "sources",
          "duplicate",
          "sensitive",
        ].map((check) => ({ check, passed: true, details: "OK" })),
        last_reviewed_at: null,
        auto_publish: true,
        content: articleFixture(),
        page_sources: sourceFixtures.map(source => ({ title: source.title, url: source.url, accessed_at: source.accessedAt })),
        published_at: null,
      }),
    });
    expect(await publishDuePages("manual-page")).toEqual({ published: 1 });
    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(mocks.get).toHaveBeenCalledWith({ id: "manual-page" });
    expect(mocks.update).toHaveBeenCalledWith(
      { id: "manual-page" },
      expect.objectContaining({ status: "published" }),
    );
    expect(mocks.set).not.toHaveBeenCalled();
    expect(mocks.revalidate).toHaveBeenCalledWith("/manual-page");
  });

  it.each(["review", "published", "archived"])(
    "no publica un articulo en estado %s",
    async (status) => {
      mocks.get.mockResolvedValueOnce({ exists: true, get: () => status });
      expect(await publishDuePages("manual-page")).toEqual({ published: 0 });
      expect(mocks.update).not.toHaveBeenCalled();
      expect(mocks.set).not.toHaveBeenCalled();
    },
  );

  it("devuelve cero si no existe el articulo solicitado", async () => {
    mocks.get.mockResolvedValueOnce({ exists: false });
    expect(await publishDuePages("missing")).toEqual({ published: 0 });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe("reclamacion manual aislada", () => {
  it("reclama solo el trabajo solicitado y conserva el cercado transaccional", async () => {
    const data = {
      status: "pending",
      run_after: "2020-01-01T00:00:00.000Z",
      attempts: 0,
      payload: {},
      prompt_version: "1.1.0",
    };
    mocks.get.mockResolvedValueOnce({
      id: "manual-job",
      exists: true,
      ref: { id: "manual-job" },
      get: (field: string) => data[field as keyof typeof data],
      data: () => data,
    });
    expect(await claimGenerationJob("manual-job")).toEqual(
      expect.objectContaining({ id: "manual-job", attempts: 1 }),
    );
    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(mocks.get).toHaveBeenCalledWith({ id: "manual-job" });
    expect(mocks.update).toHaveBeenCalledWith(
      { id: "manual-job" },
      expect.objectContaining({
        status: "running",
        claim_token: expect.any(String),
      }),
    );
  });

  it.each(["completed", "failed", "running"])(
    "no toma otro trabajo si el solicitado esta %s",
    async (status) => {
      mocks.get.mockResolvedValueOnce({
        exists: true,
        get: (field: string) =>
          field === "status" ? status : new Date().toISOString(),
      });
      expect(await claimGenerationJob("manual-job")).toBeNull();
      expect(mocks.get).toHaveBeenCalledTimes(1);
      expect(mocks.update).not.toHaveBeenCalled();
    },
  );

  it("no toma otro trabajo cuando la solicitud manual no existe", async () => {
    mocks.get.mockResolvedValueOnce({ exists: false });
    expect(await claimGenerationJob("missing")).toBeNull();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe("publicacion inmediata privada", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  function pageDocument(status: string, publishedAt: string | null = null) {
    return {
      exists: true,
      get: (field: string) => field === "status" ? status : null,
      data: () => ({
        slug: "manual-page", topic_slug: "ciencia",
        content: { ...articleFixture(), sensitive: true },
        page_sources: sourceFixtures.map(source => ({ title: source.title, url: source.url, accessed_at: source.accessedAt })),
        published_at: publishedAt, scheduled_at: "2099-01-01T00:00:00.000Z",
        quality_score: 80, last_reviewed_at: null, reviewed_by: null,
      }),
    };
  }
  it("no escribe si la sesion no esta autorizada", async () => {
    mocks.authorize.mockRejectedValue(new Error("No autorizado"));
    await expect(publishPageNow(id)).rejects.toThrow("No autorizado");
    expect(mocks.get).not.toHaveBeenCalled();
  });
  it("valida identificador antes de llamar a Firestore", async () => {
    await expect(publishPageNow("123")).rejects.toThrow();
    expect(mocks.get).not.toHaveBeenCalled();
  });
  it.each(["scheduled", "review"])("publica %s incluso si la fecha es futura y sin revisor", async (status) => {
    mocks.get.mockResolvedValueOnce(pageDocument(status));
    expect(await publishPageNow(id)).toEqual({ status: "published", published: 1 });
    expect(mocks.update).toHaveBeenCalledWith({ id }, expect.objectContaining({ status: "published", scheduled_at: null, auto_publish: false, published_at: expect.any(String) }));
    expect(mocks.update.mock.calls[0][1]).not.toHaveProperty("reviewed_by");
    expect(mocks.update.mock.calls[0][1]).not.toHaveProperty("last_reviewed_at");
    expect(mocks.set).not.toHaveBeenCalled();
    expect(mocks.revalidate).toHaveBeenCalledWith("/manual-page");
  });
  it("es idempotente si ya se publico", async () => {
    mocks.get.mockResolvedValueOnce(pageDocument("published", "2026-01-01T00:00:00Z"));
    expect(await publishPageNow(id)).toEqual({ status: "published", published: 0 });
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("no recupera articulos archivados", async () => {
    mocks.get.mockResolvedValueOnce(pageDocument("archived"));
    expect(await publishPageNow(id)).toEqual({ status: "unavailable", published: 0 });
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("rechaza contenido incompleto o citas sin fuente", async () => {
    const doc = pageDocument("review");
    mocks.get.mockResolvedValueOnce({ ...doc, data: () => ({ ...doc.data(), page_sources: [] }) });
    expect(await publishPageNow(id)).toEqual({ status: "invalid", published: 0 });
    mocks.get.mockResolvedValueOnce({ ...doc, data: () => ({ ...doc.data(), content: {} }) });
    expect(await publishPageNow(id)).toEqual({ status: "invalid", published: 0 });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

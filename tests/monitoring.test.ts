import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/** Etapas editoriales simuladas; ningun test invoca IA ni una base remota. */
const pipeline = vi.hoisted(() => ({
  discover: vi.fn(),
  generate: vi.fn(),
  publish: vi.fn(),
}));
vi.mock("@/modules/discovery", () => ({ discoverTopics: pipeline.discover }));
vi.mock("@/modules/jobs", () => ({ runDailyGenerationJob: pipeline.generate }));
vi.mock("@/modules/publishing", () => ({ publishDuePages: pipeline.publish }));

/** Credenciales ficticias y configuracion mutable para probar el cliente sin red. */
const config = vi.hoisted(() => ({
  BOTS_MONITOR_URL: "https://monitor.example/",
  BOTS_SHARED_KEY: "test-key-not-for-production",
  BOT_NAME: "origen-test",
  CRON_SECRET: "cron-test-not-for-production-123456",
}));
vi.mock("@/lib/env", () => ({ env: config }));

import {
  monitoredOperation,
  reportEvent,
  reportPing,
} from "@/lib/monitoring/bots-monitor";
import { cronResponse } from "@/lib/http";
import { GET as daily } from "@/app/api/cron/daily/route";

beforeEach(() => {
  vi.clearAllMocks();
  pipeline.discover.mockResolvedValue({ discovered: 0, queued: 1, slug: "seleccion-editorial", jobId: "daily-job-id", errors: [] });
  pipeline.generate.mockResolvedValue({ status: "published", pageId: "page-id" });
  pipeline.publish.mockResolvedValue({ published: 0 });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("bots-monitor", () => {
  it("no inicia el pipeline diario sin autorizacion", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(
      (await daily(new Request("https://origen.example/api/cron/daily")))
        .status,
    ).toBe(401);
    expect(pipeline.discover).not.toHaveBeenCalled();
    expect(pipeline.generate).not.toHaveBeenCalled();
    expect(pipeline.publish).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("encadena las tres etapas y reporta cada una antes de terminar el cron", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    const response = await daily(
      new Request("https://origen.example/api/cron/daily", {
        headers: { authorization: `Bearer ${config.CRON_SECRET}` },
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      published: 1,
      status: "published",
      generationStatus: "published",
    });
    expect(pipeline.generate).toHaveBeenCalledWith("daily-job-id");
    expect(pipeline.discover.mock.invocationCallOrder[0]).toBeLessThan(
      pipeline.generate.mock.invocationCallOrder[0],
    );
    expect(pipeline.generate.mock.invocationCallOrder[0]).toBeLessThan(
      pipeline.publish.mock.invocationCallOrder[0],
    );
    const events = fetchMock.mock.calls
      .filter(([url]) => url.endsWith("/api/event"))
      .map(([, request]) => JSON.parse(request.body).action);
    expect(events).toEqual([
      "discover_topics",
      "generate_article",
      "publish_articles",
      "daily_editorial_pipeline",
    ]);
  });
  it("distingue la recuperacion historica de una generacion nueva fallida", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}")));
    pipeline.generate.mockResolvedValue({ status: "deferred" });
    pipeline.publish.mockResolvedValue({ published: 1 });
    const response = await daily(new Request("https://origen.example/api/cron/daily", {
      headers: { authorization: `Bearer ${config.CRON_SECRET}` },
    }));
    expect(await response.json()).toMatchObject({ published: 1, generationStatus: "deferred" });
  });
  it("no deja que una consulta historica fallida invalide una nueva publicacion", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    pipeline.publish.mockRejectedValue(Object.assign(new Error("missing index"), { code: 9 }));
    const response = await daily(new Request("https://origen.example/api/cron/daily", {
      headers: { authorization: `Bearer ${config.CRON_SECRET}` },
    }));
    expect(await response.json()).toMatchObject({ published: 1, status: "published" });
    const reports = fetchMock.mock.calls.map(([url, request]) => ({ url, ...JSON.parse(request.body) }));
    expect(reports).toContainEqual(expect.objectContaining({ action: "publish_articles", details: { reason: "firestore-missing-index" } }));
    expect(reports).toContainEqual(expect.objectContaining({ action: "daily_editorial_pipeline", url: expect.stringContaining("/api/event") }));
  });
  it("reutiliza la reserva en la segunda ejecucion sin publicar dos veces", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}")));
    pipeline.discover.mockResolvedValue({ discovered: 0, queued: 0, jobId: "daily-job-id", errors: [] });
    pipeline.generate.mockResolvedValue({ status: "already-published", jobId: "daily-job-id" });
    const response = await daily(new Request("https://origen.example/api/cron/daily", {
      headers: { authorization: `Bearer ${config.CRON_SECRET}` },
    }));
    expect(pipeline.generate).toHaveBeenCalledWith("daily-job-id");
    expect(await response.json()).toMatchObject({ published: 0, status: "already-published" });
  });
  it("interrumpe el pipeline y reporta una excepcion sin publicarla ni exponer datos", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    pipeline.generate.mockRejectedValue(new Error("error-privado-de-prueba"));
    const response = await daily(
      new Request("https://origen.example/api/cron/daily", {
        headers: { authorization: `Bearer ${config.CRON_SECRET}` },
      }),
    );
    expect(response.status).toBe(503);
    expect(pipeline.publish).not.toHaveBeenCalled();
    expect(await response.text()).not.toContain("error-privado-de-prueba");
    expect(
      fetchMock.mock.calls.some(([url]) => url.endsWith("/api/error")),
    ).toBe(true);
  });
  it("envia el contrato correcto y un heartbeat opcional", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await reportPing(86400);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://monitor.example/api/ping",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "x-api-key": config.BOTS_SHARED_KEY,
          "x-bot-name": "origen-test",
        }),
        body: JSON.stringify({ heartbeat_interval_seconds: 86400 }),
        signal: expect.any(AbortSignal),
        redirect: "error",
      }),
    );
  });
  it("no llama al monitor si falta configuracion", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const previous = config.BOTS_SHARED_KEY;
    try {
      config.BOTS_SHARED_KEY = "";
      await reportEvent("test");
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      config.BOTS_SHARED_KEY = previous;
    }
  });
  it("tolera fallos de red, timeout y respuestas no satisfactorias", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
      .mockResolvedValueOnce(new Response("", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(reportEvent("test")).resolves.toBeUndefined();
    await expect(reportEvent("test")).resolves.toBeUndefined();
  });
  it("reporta fallos parciales sin enviar payloads ni errores originales", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    const result = {
      status: "retry-or-failed",
      errors: ["dato privado"],
      payload: "secreto",
    };
    await expect(
      monitoredOperation("generate_article", async () => result),
    ).resolves.toBe(result);
    expect(fetchMock.mock.calls[0][0]).toContain("/api/error");
    expect(fetchMock.mock.calls[0][1].body).not.toMatch(/dato privado|secreto/);
    await expect(
      monitoredOperation("test", async () => {
        throw new Error("privado");
      }),
    ).rejects.toThrow("privado");
    expect(fetchMock.mock.calls[1][1].body).not.toContain('privado"');
  });
  it("no ejecuta ni reporta peticiones no autorizadas", async () => {
    const operation = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await cronResponse(
      new Request("https://origen.example/api/cron/generate"),
      operation,
      "generate_article",
    );
    expect(response.status).toBe(401);
    expect(operation).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("notifica un rechazo editorial como error y no como exito", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      monitoredOperation("approve_article", async () => false),
    ).resolves.toBe(false);
    expect(fetchMock.mock.calls[0][0]).toContain("/api/error");
  });
  it("conserva respuestas de exito y error del cron con reportes esperados", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://origen.example/api/cron/publish", {
      headers: { authorization: `Bearer ${config.CRON_SECRET}` },
    });
    const response = await cronResponse(
      request,
      async () => ({ published: 2 }),
      "publish_articles",
    );
    expect(await response.json()).toEqual({ published: 2 });
    expect(fetchMock.mock.calls[0][0]).toContain("/api/event");
    const failed = await cronResponse(
      request,
      async () => {
        throw new Error("secret");
      },
      "publish_articles",
    );
    expect(failed.status).toBe(503);
    expect(fetchMock.mock.calls[1][0]).toContain("/api/error");
  });
});

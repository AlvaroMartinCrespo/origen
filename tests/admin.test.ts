import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createAdminSession, validAdminSession } from "@/lib/admin-session";

/** Integraciones sustituidas para probar acciones sin red ni credenciales. */
const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  isAdmin: vi.fn(),
  dashboard: vi.fn(),
  discover: vi.fn(),
  generate: vi.fn(),
  publish: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({
  requireAdmin: mocks.authorize,
  isAdmin: mocks.isAdmin,
}));
vi.mock("@/lib/firebase", () => ({
  documentKey: (value: string) => `key:${value}`,
}));
vi.mock("@/modules/jobs", () => ({
  runGenerationJob: mocks.generate,
}));
vi.mock("@/modules/discovery", () => ({ discoverTopics: mocks.discover }));
vi.mock("@/modules/publishing", () => ({
  archiveReviewedPage: vi.fn(),
  publishPageNow: mocks.publish,
  getAdminDashboard: mocks.dashboard,
  getAdminPages: vi.fn(),
  getAdminJobs: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));

import { createPublication, publishPage } from "@/app/admin/actions";
import AdminPage from "@/app/admin/page";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.isAdmin.mockResolvedValue(true);
  mocks.dashboard.mockResolvedValue({
    pages: [],
    jobs: [],
    pagesCursor: null,
    jobsCursor: null,
  });
  mocks.discover.mockResolvedValue({ queued: 1, slug: "seleccion-editorial" });
  mocks.generate.mockResolvedValue({ status: "published", pageId: "page-id" });
  mocks.publish.mockResolvedValue({ status: "published", published: 1 });
});

describe("creacion manual", () => {
  it("muestra un unico boton de creacion sin pedir titulo ni tema", async () => {
    const markup = renderToStaticMarkup(
      await AdminPage({ searchParams: Promise.resolve({}) }),
    );
    expect(markup).not.toContain('name="title"');
    expect(markup).not.toContain('name="topic"');
    expect(markup).toContain("Nueva publicación");
    expect(markup.match(/Nueva publicación/g)).toHaveLength(1);
    expect(markup).not.toContain("Intentos IA");
    expect(markup).not.toContain("Impresiones");
    expect(markup).not.toContain("Mostrar más");
    expect(markup).toContain('aria-busy="false"');
  });

  it("muestra diez filas y un control independiente por listado si quedan registros", async () => {
    const date = "2026-11-30T04:20:00.000Z";
    const pages = Array.from({ length: 10 }, (_, i) => ({ id: `page-${i}`, title: `Articulo ${i}`, status: "published", quality_score: 90, updated_at: date }));
    const jobs = Array.from({ length: 10 }, (_, i) => ({ id: `job-${i}`, status: "completed", attempts: 1, error_message: null, created_at: date }));
    mocks.dashboard.mockResolvedValue({ pages, jobs, pagesCursor: { date, id: pages[9].id }, jobsCursor: { date, id: jobs[9].id } });
    const markup = renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({}) }));
    expect(markup.match(/<tr>/g)).toHaveLength(22);
    expect(markup).toContain('aria-controls="recent-pages"');
    expect(markup).toContain('aria-controls="recent-jobs"');
    expect(markup).toContain("10 páginas");
    expect(markup).toContain("10 trabajos");
  });

  it("oculta el formulario y no consulta datos privados sin sesion", async () => {
    mocks.isAdmin.mockResolvedValue(false);
    const markup = renderToStaticMarkup(
      await AdminPage({ searchParams: Promise.resolve({}) }),
    );
    expect(markup).not.toContain('name="title"');
    expect(mocks.dashboard).not.toHaveBeenCalled();
  });

  it("autoriza antes de encolar o generar", async () => {
    mocks.authorize.mockRejectedValue(new Error("No autorizado"));
    await expect(createPublication()).rejects.toThrow("No autorizado");
    expect(mocks.discover).not.toHaveBeenCalled();
  });

  it("genera y publica solo la solicitud manual sin reservar el dia", async () => {
    await expect(createPublication()).rejects.toThrow(
      "/admin/page-id?creation=published",
    );
    expect(mocks.discover).toHaveBeenCalledWith(true);
    expect(mocks.generate).toHaveBeenCalledWith("key:seleccion-editorial");
    expect(mocks.publish).not.toHaveBeenCalled();
    expect(mocks.revalidate).toHaveBeenCalledWith("/admin");
  });

  it("no necesita una segunda escritura si la generacion ya publico atomicamente", async () => {
    mocks.generate.mockResolvedValue({ status: "published", pageId: "page-id" });
    await expect(createPublication()).rejects.toThrow("/admin/page-id?creation=published");
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("no ejecuta otra solicitud si no se ha encolado una nueva", async () => {
    mocks.discover.mockResolvedValue({ queued: 0 });
    await expect(createPublication()).rejects.toThrow("creation=pending");
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("informa de fallo de generacion sin solicitar aprobacion", async () => {
    mocks.generate.mockResolvedValue({ status: "retry-or-failed", retry: false });
    await expect(createPublication()).rejects.toThrow("creation=failed&step=generation");
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("publica una pagina existente con solo su id", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    const form = new FormData();
    form.set("id", id);
    await expect(publishPage(form)).rejects.toThrow(`/admin/${id}?creation=published`);
    expect(mocks.publish).toHaveBeenCalledWith(id);
  });

  it("muestra Publicar ahora para scheduled y review, nunca para published", async () => {
    mocks.dashboard.mockResolvedValue({ pages: ["scheduled", "review", "published"].map(status => ({ id: status, title: status, status, quality_score: 80 })), jobs: [], pagesCursor: null, jobsCursor: null });
    const markup = renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({}) }));
    expect(markup.match(/Publicar ahora/g)).toHaveLength(2);
    expect(markup).not.toContain('name="reviewer"');
  });

  it.each([
    ["deferred", "deferred"],
    ["retry-or-failed", "pending"],
    ["idle", "pending"],
  ])("informa del estado %s sin publicar", async (status, message) => {
    mocks.generate.mockResolvedValue({ status });
    await expect(createPublication()).rejects.toThrow(`creation=${message}`);
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("no anuncia un reintento cuando el fallo es permanente", async () => {
    mocks.generate.mockResolvedValue({ status: "retry-or-failed", retry: false });
    await expect(createPublication()).rejects.toThrow("creation=failed&step=generation");
  });

  it("no expone errores internos al administrador", async () => {
    mocks.discover.mockRejectedValue(new Error("credencial privada"));
    const failure = createPublication();
    await expect(failure).rejects.toThrow("/admin?creation=failed");
    await expect(failure).rejects.not.toThrow("credencial privada");
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it.each([
    ["queue", () => mocks.discover.mockRejectedValue(new Error("fallo"))],
    ["generation", () => mocks.generate.mockRejectedValue(new Error("fallo"))],
    ["publication", () => mocks.publish.mockRejectedValue(new Error("fallo"))],
  ])("registra en consola el fallo y la fase %s", async (step, arrange) => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    arrange();
    await expect(createPublication()).rejects.toThrow(
      `/admin?creation=failed&step=${step}`,
    );
    const output = spy.mock.calls.map((call) => String(call[0])).join("\n");
    expect(output).toContain("[origen:manual-publication] ERROR");
    expect(output).toContain(`"step":"${step}"`);
    expect(output).toContain("fallo");
    spy.mockRestore();
  });

  it("indica la fase fallida en pantalla sin detalles internos", async () => {
    const markup = renderToStaticMarkup(
      await AdminPage({
        searchParams: Promise.resolve({
          creation: "failed",
          step: "generation",
        }),
      }),
    );
    expect(markup).toContain("durante la generacion con IA");
    const unknown = renderToStaticMarkup(
      await AdminPage({
        searchParams: Promise.resolve({
          creation: "failed",
          step: "<script>alert(1)</script>",
        }),
      }),
    );
    expect(unknown).toContain("Consulta la cola antes de reintentar");
    expect(unknown).not.toContain("<script>alert");
    const prototype = renderToStaticMarkup(
      await AdminPage({
        searchParams: Promise.resolve({ creation: "constructor" }),
      }),
    );
    expect(prototype).not.toContain('role="status"');
  });

  it("avisa de que una generacion fallida se reintentara", async () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.generate.mockResolvedValue({ status: "retry-or-failed", jobId: "j" });
    await expect(createPublication()).rejects.toThrow(
      "creation=pending&step=generation",
    );
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("sesiones de administracion", () => {
  it("admite solo cookies firmadas, vigentes y con configuracion", () => {
    const secret = "test-credential-not-for-production";
    const now = 100000000;
    const token = createAdminSession(secret, now);
    expect(validAdminSession(token, secret, now)).toBe(true);
    expect(validAdminSession(token, "otra-credencial", now)).toBe(false);
    expect(validAdminSession(`${token}a`, secret, now)).toBe(false);
    expect(validAdminSession(token, secret, now + 9 * 3600_000)).toBe(false);
    expect(validAdminSession(token, undefined, now)).toBe(false);
    expect(validAdminSession(undefined, secret, now)).toBe(false);
  });
});

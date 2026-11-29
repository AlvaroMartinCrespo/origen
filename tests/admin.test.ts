import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createAdminSession, validAdminSession } from "@/lib/admin-session";

/** Integraciones sustituidas para probar acciones sin red ni credenciales. */
const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  isAdmin: vi.fn(),
  dashboard: vi.fn(),
  enqueue: vi.fn(),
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
  enqueueGeneration: mocks.enqueue,
  runGenerationJob: mocks.generate,
}));
vi.mock("@/modules/publishing", () => ({
  approveReviewedPage: vi.fn(),
  archiveReviewedPage: vi.fn(),
  publishDuePages: mocks.publish,
  getAdminDashboard: mocks.dashboard,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));

import { createPublication } from "@/app/admin/actions";
import AdminPage from "@/app/admin/page";

/** Prepara una solicitud valida equivalente al formulario privado. */
function publicationForm() {
  const form = new FormData();
  form.set("title", "El futuro de las misiones espaciales");
  form.set("topic", "espacio");
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.isAdmin.mockResolvedValue(true);
  mocks.dashboard.mockResolvedValue({
    pages: [],
    jobs: [],
    metrics: [],
    usage: [],
  });
  mocks.enqueue.mockResolvedValue({ queued: true, slug: "misiones" });
  mocks.generate.mockResolvedValue({ status: "scheduled", pageId: "page-id" });
  mocks.publish.mockResolvedValue({ published: 1 });
});

describe("creacion manual", () => {
  it("muestra el formulario privado con titulo, tema y boton de creacion", async () => {
    const markup = renderToStaticMarkup(
      await AdminPage({ searchParams: Promise.resolve({}) }),
    );
    expect(markup).toContain('name="title"');
    expect(markup).toContain('minLength="12"');
    expect(markup).toContain('name="topic"');
    expect(markup).toContain('value="espacio"');
    expect(markup).toContain("Crear publicacion");
    expect(markup).toContain('aria-busy="false"');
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
    await expect(createPublication(publicationForm())).rejects.toThrow(
      "No autorizado",
    );
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it.each([
    ["title", "corto"],
    ["topic", "no-admitido"],
  ])("rechaza el campo %s invalido", async (field, value) => {
    const form = publicationForm();
    form.set(field, value);
    await expect(createPublication(form)).rejects.toThrow(
      "/admin?creation=invalid",
    );
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it("genera y publica solo la solicitud manual sin reservar el dia", async () => {
    await expect(createPublication(publicationForm())).rejects.toThrow(
      "/admin/page-id?creation=published",
    );
    expect(mocks.enqueue).toHaveBeenCalledWith(
      "El futuro de las misiones espaciales",
      "espacio",
      [],
    );
    expect(mocks.generate).toHaveBeenCalledWith("key:misiones");
    expect(mocks.publish).toHaveBeenCalledWith("page-id");
    expect(mocks.revalidate).toHaveBeenCalledWith("/admin");
  });

  it("no vuelve a generar titulos duplicados", async () => {
    mocks.enqueue.mockResolvedValue({ queued: false, slug: "misiones" });
    await expect(createPublication(publicationForm())).rejects.toThrow(
      "creation=duplicate",
    );
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("conserva la revision si el articulo no se publica", async () => {
    mocks.generate.mockResolvedValue({ status: "review", pageId: "page-id" });
    mocks.publish.mockResolvedValue({ published: 0 });
    await expect(createPublication(publicationForm())).rejects.toThrow(
      "/admin/page-id?creation=review",
    );
  });

  it.each([
    ["deferred", "deferred"],
    ["retry-or-failed", "pending"],
    ["idle", "pending"],
  ])("informa del estado %s sin publicar", async (status, message) => {
    mocks.generate.mockResolvedValue({ status });
    await expect(createPublication(publicationForm())).rejects.toThrow(
      `creation=${message}`,
    );
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("no expone errores internos al administrador", async () => {
    mocks.enqueue.mockRejectedValue(new Error("credencial privada"));
    await expect(createPublication(publicationForm())).rejects.toThrow(
      "/admin?creation=failed",
    );
    expect(mocks.publish).not.toHaveBeenCalled();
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

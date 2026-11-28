import { beforeEach, describe, expect, it, vi } from "vitest";

/** Dobles privados para comprobar autorizacion antes de cualquier escritura. */
const mocks = vi.hoisted(() => ({ authorize: vi.fn(), rpc: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({ requireAdmin: mocks.authorize }));
vi.mock("@/lib/supabase", () => ({
  adminDatabase: () => ({ rpc: mocks.rpc }),
}));

import { approveReviewedPage } from "@/modules/publishing/admin";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorize.mockResolvedValue(undefined);
  mocks.rpc.mockResolvedValue({ error: null });
});

describe("aprobacion privada", () => {
  it("no escribe si la sesion no esta autorizada", async () => {
    mocks.authorize.mockRejectedValue(new Error("No autorizado"));
    await expect(approveReviewedPage("123", "Editor")).rejects.toThrow(
      "No autorizado",
    );
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("valida identificador y revisor antes de llamar a SQL", async () => {
    await expect(approveReviewedPage("123", "Editor")).rejects.toThrow();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("delega las condiciones de aprobacion en la funcion atomica", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(await approveReviewedPage(id, "Editor")).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("approve_page", {
      p_page_id: id,
      p_reviewer: "Editor",
    });
    mocks.rpc.mockResolvedValueOnce({ error: { message: "Control fallido" } });
    expect(await approveReviewedPage(id, "Editor")).toBe(false);
  });
});

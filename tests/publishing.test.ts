import { beforeEach, describe, expect, it, vi } from "vitest";

/** Dobles privados para comprobar autorizacion antes de cualquier escritura. */
const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  get: vi.fn(),
  update: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({ requireAdmin: mocks.authorize }));
vi.mock("@/lib/firebase", () => ({
  adminDatabase: () => ({
    collection: () => ({ doc: () => ({ id: "page" }) }),
    runTransaction: async (
      operation: (transaction: {
        get: typeof mocks.get;
        update: typeof mocks.update;
      }) => Promise<unknown>,
    ) => operation({ get: mocks.get, update: mocks.update }),
  }),
}));
vi.mock("@/lib/monitoring/bots-monitor", () => ({
  monitoredOperation: async (
    _action: string,
    operation: () => Promise<unknown>,
  ) => operation(),
}));

import { approveReviewedPage } from "@/modules/publishing/admin";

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

describe("aprobacion privada", () => {
  it("no escribe si la sesion no esta autorizada", async () => {
    mocks.authorize.mockRejectedValue(new Error("No autorizado"));
    await expect(approveReviewedPage("123", "Editor")).rejects.toThrow(
      "No autorizado",
    );
    expect(mocks.get).not.toHaveBeenCalled();
  });
  it("valida identificador y revisor antes de llamar a SQL", async () => {
    await expect(approveReviewedPage("123", "Editor")).rejects.toThrow();
    expect(mocks.get).not.toHaveBeenCalled();
  });
  it("programa atomicamente una revision humana y rechaza estados distintos", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(await approveReviewedPage(id, "Editor")).toBe(true);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        status: "scheduled",
        reviewed_by: "Editor",
        auto_publish: false,
      }),
    );
    mocks.get.mockResolvedValueOnce({ exists: true, get: () => "published" });
    expect(await approveReviewedPage(id, "Editor")).toBe(false);
  });
});

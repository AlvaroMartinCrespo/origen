import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { describeError, logError, logInfo, redact } from "@/lib/logger";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("registro de errores", () => {
  it("resume codigo, detalle, causa y errores de zod", () => {
    const cause = new Error("raiz");
    const firestore = Object.assign(
      new Error("9 FAILED_PRECONDITION: indice"),
      {
        code: 9,
        details: "The query requires an index",
        cause,
      },
    );
    expect(describeError(firestore)).toMatchObject({
      message: "9 FAILED_PRECONDITION: indice",
      code: 9,
      details: "The query requires an index",
      cause: { message: "raiz" },
    });
    const parsed = z.object({ title: z.string() }).safeParse({ title: 1 });
    expect(describeError(parsed.error).message).toContain("title");
    expect(describeError("texto")).toMatchObject({ message: "texto" });
    expect(describeError(undefined).message).toBe("sin detalle");
  });

  it("escribe causa, contexto y pila en console.error", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logError("prueba", new Error("fallo real"), { step: "generation" });
    const output = String(spy.mock.calls[0][0]);
    expect(output).toContain("[origen:prueba] ERROR fallo real");
    expect(output).toContain('"step":"generation"');
    expect(output).toContain("Error: fallo real");
  });

  it("nunca imprime secretos del entorno", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave-super-secreta-123");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    logError("prueba", new Error("fallo con clave-super-secreta-123"));
    logInfo("prueba", "ok", { header: "clave-super-secreta-123" });
    expect(String(error.mock.calls[0][0])).not.toContain("secreta");
    expect(String(info.mock.calls[0][0])).not.toContain("secreta");
    expect(redact("a clave-super-secreta-123 b")).toBe("a [oculto] b");
  });
});

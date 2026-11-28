import { describe, expect, it } from "vitest";
import { createAdminSession, validAdminSession } from "@/lib/admin-session";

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

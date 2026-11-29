import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CookieConsent, CookieConsentNotice } from "@/components/cookie-consent";
import {
  cookieConsentMaxAge,
  cookieConsentStorageKey,
  getCookieConsent,
  saveCookieConsent,
} from "@/lib/cookie-consent";

/** Almacenamiento simulado para no depender de un navegador ni de credenciales. */
const storage = { getItem: vi.fn(), setItem: vi.fn() };

beforeEach(() => {
  vi.resetAllMocks();
  storage.getItem.mockReturnValue(null);
  vi.stubGlobal("localStorage", storage);
});

afterEach(() => vi.unstubAllGlobals());

describe("preferencias de cookies", () => {
  it("solicita una eleccion en la primera visita", () => {
    expect(getCookieConsent()).toBeNull();
  });

  it.each(["accepted", "necessary"] as const)(
    "persiste y recupera la eleccion %s",
    (choice) => {
      expect(saveCookieConsent(choice, 1000)).toBe(true);
      expect(storage.setItem).toHaveBeenCalledWith(
        cookieConsentStorageKey,
        JSON.stringify({ version: 1, choice, updatedAt: 1000 }),
      );
      storage.getItem.mockReturnValue(storage.setItem.mock.calls[0][1]);
      expect(getCookieConsent(1001)).toBe(choice);
      expect(getCookieConsent(1000 + cookieConsentMaxAge - 1)).toBe(choice);
      expect(getCookieConsent(1000 + cookieConsentMaxAge)).toBeNull();
    },
  );

  it.each([
    "no es json",
    "null",
    "[]",
    '{"choice":"accepted"}',
    '{"version":2,"choice":"accepted","updatedAt":1000}',
    '{"version":1,"choice":"otra","updatedAt":1000}',
    '{"version":1,"choice":"accepted","updatedAt":"1000"}',
  ])("ignora datos invalidos: %s", (value) => {
    storage.getItem.mockReturnValue(value);
    expect(getCookieConsent(1001)).toBeNull();
  });

  it("rechaza elecciones con fecha futura", () => {
    storage.getItem.mockReturnValue(
      JSON.stringify({ version: 1, choice: "accepted", updatedAt: 2000 }),
    );
    expect(getCookieConsent(1000)).toBeNull();
  });

  it("no rompe la navegacion cuando el almacenamiento esta bloqueado", () => {
    storage.getItem.mockImplementation(() => {
      throw new Error("Bloqueado");
    });
    storage.setItem.mockImplementation(() => {
      throw new Error("Bloqueado");
    });
    expect(getCookieConsent()).toBeNull();
    expect(saveCookieConsent("necessary")).toBe(false);
  });

  it("no muestra un aviso incompleto en SSR antes de leer las preferencias", () => {
    const markup = renderToStaticMarkup(createElement(CookieConsent));
    expect(markup).toContain("Cookies");
    expect(markup).not.toContain('role="dialog"');
    expect(markup).not.toContain("Solo necesarias");
    expect(storage.getItem).not.toHaveBeenCalled();
  });

  it("monta juntos el titulo, texto y ambos botones del aviso", () => {
    const markup = renderToStaticMarkup(createElement(CookieConsentNotice, { choose: vi.fn(), dismiss: vi.fn() }));
    expect(markup).toContain('role="dialog"');
    expect(markup).toContain('aria-labelledby="cookie-title"');
    expect(markup).toContain('aria-describedby="cookie-description"');
    expect(markup).toContain('aria-label="Cerrar aviso de cookies sin aceptar cookies opcionales"');
    expect(markup).toContain('class="cookie-dialog-close"');
    expect(markup).toContain("Solo necesarias");
    expect(markup).toContain("Aceptar");
    expect(markup).toContain("Elige tus preferencias de cookies.");
    expect(markup).not.toContain("<dialog");
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});

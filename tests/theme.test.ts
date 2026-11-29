import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  getServerTheme,
  getTheme,
  subscribeToTheme,
  themeInitializationScript,
  themeStorageKey,
  toggleTheme,
} from "@/lib/theme";

/** Atributos del documento simulado, sin necesitar un entorno DOM completo. */
let dataset: Record<string, string>;

/** Almacenamiento simulado para comprobar persistencia y fallos del navegador. */
const storage = {
  getItem: vi.fn<() => string | null>(),
  setItem: vi.fn(),
};

beforeEach(() => {
  dataset = {};
  storage.getItem.mockReset().mockReturnValue(null);
  storage.setItem.mockReset();
  vi.stubGlobal("document", { documentElement: { dataset } });
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("localStorage", storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * Simula un cambio de almacenamiento enviado por otra pestaña.
 * @param key Clave modificada, o null si se ha vaciado el almacenamiento.
 * @param newValue Preferencia nueva, o null si se ha eliminado.
 */
function dispatchStorageChange(key: string | null, newValue: string | null): void {
  window.dispatchEvent(Object.assign(new Event("storage"), { key, newValue }));
}

describe("tema global", () => {
  it("usa oscuro por defecto tanto en servidor como sin preferencia", () => {
    expect(getServerTheme()).toBe("dark");
    expect(getTheme()).toBe("dark");
    runInNewContext(themeInitializationScript, { document, localStorage });
    expect(dataset.theme).toBe("dark");
  });

  it("restaura el modo claro antes de hidratar la pagina", () => {
    storage.getItem.mockReturnValue("light");
    runInNewContext(themeInitializationScript, { document, localStorage });
    expect(dataset.theme).toBe("light");
    expect(getTheme()).toBe("light");
  });

  it("ignora preferencias invalidas sin ejecutar su contenido", () => {
    storage.getItem.mockReturnValue("invalid-theme");
    runInNewContext(themeInitializationScript, { document, localStorage });
    expect(dataset.theme).toBe("dark");
  });

  it("inicializa oscuro aunque el almacenamiento este bloqueado", () => {
    storage.getItem.mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    runInNewContext(themeInitializationScript, { document, localStorage });
    expect(dataset.theme).toBe("dark");
  });

  it("alterna en ambos sentidos, guarda la preferencia y notifica al control", () => {
    const onChange = vi.fn();
    const unsubscribe = subscribeToTheme(onChange);
    toggleTheme();
    expect(getTheme()).toBe("light");
    expect(storage.setItem).toHaveBeenLastCalledWith(themeStorageKey, "light");
    toggleTheme();
    expect(getTheme()).toBe("dark");
    expect(storage.setItem).toHaveBeenLastCalledWith(themeStorageKey, "dark");
    expect(onChange).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it("permite cambiar de tema aunque no se pueda guardar la preferencia", () => {
    storage.setItem.mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    const onChange = vi.fn();
    const unsubscribe = subscribeToTheme(onChange);
    expect(() => toggleTheme()).not.toThrow();
    expect(getTheme()).toBe("light");
    expect(onChange).toHaveBeenCalledOnce();
    unsubscribe();
  });

  it("sincroniza otras pestañas e ignora claves ajenas al tema", () => {
    const onChange = vi.fn();
    const unsubscribe = subscribeToTheme(onChange);
    dispatchStorageChange("other-key", "light");
    expect(onChange).not.toHaveBeenCalled();
    dispatchStorageChange(themeStorageKey, "light");
    expect(getTheme()).toBe("light");
    dispatchStorageChange(null, null);
    expect(getTheme()).toBe("dark");
    expect(onChange).toHaveBeenCalledTimes(2);
    unsubscribe();
    dispatchStorageChange(themeStorageKey, "light");
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(getTheme()).toBe("dark");
  });

  it("renderiza el boton accesible con oscuro activado e icono decorativo", () => {
    const markup = renderToStaticMarkup(createElement(ThemeToggle));
    expect(markup).toContain('aria-label="Modo oscuro"');
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).toContain('title="Cambiar a modo claro"');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain('type="button"');
  });
});
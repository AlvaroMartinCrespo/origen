/** Clave de la preferencia visual local; no contiene datos personales. */
export const themeStorageKey = "origen-theme";

/** Temas disponibles en la interfaz. */
export type Theme = "dark" | "light";

/** Evento que sincroniza los controles de tema dentro de la misma pestaña. */
const themeChangeEvent = "origen-theme-change";

/** Inicializa el tema antes del primer pintado; una preferencia invalida usa oscuro. */
export const themeInitializationScript = `try{document.documentElement.dataset.theme=localStorage.getItem(${JSON.stringify(themeStorageKey)})==="light"?"light":"dark"}catch{document.documentElement.dataset.theme="dark"}`;

/** Devuelve el tema efectivo del documento en el navegador. */
export function getTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

/** Devuelve el tema inicial estable durante el renderizado de servidor y la hidratacion. */
export function getServerTheme(): Theme {
  return "dark";
}

/** Alterna el tema y conserva la eleccion cuando el navegador permite almacenamiento. */
export function toggleTheme(): void {
  const nextTheme = getTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = nextTheme;
  try {
    localStorage.setItem(themeStorageKey, nextTheme);
  } catch {
    window.dispatchEvent(new Event(themeChangeEvent));
    return;
  }
  window.dispatchEvent(new Event(themeChangeEvent));
}

/**
 * Sincroniza el control con cambios locales y con la preferencia de otras pestañas.
 * @param onChange Notifica a React que debe releer el tema.
 * @returns Funcion que elimina las suscripciones al desmontar el control.
 */
export function subscribeToTheme(onChange: () => void): () => void {
  /**
   * Aplica las preferencias de otra pestaña sin escribir el almacenamiento.
   * @param event Cambio de preferencia o vaciado del almacenamiento local.
   */
  function handleStorage(event: StorageEvent): void {
    if (event.key !== themeStorageKey && event.key !== null) return;
    document.documentElement.dataset.theme =
      event.newValue === "light" ? "light" : "dark";
    onChange();
  }

  window.addEventListener(themeChangeEvent, onChange);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(themeChangeEvent, onChange);
    window.removeEventListener("storage", handleStorage);
  };
}
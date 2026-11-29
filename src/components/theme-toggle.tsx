"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import {
  getServerTheme,
  getTheme,
  subscribeToTheme,
  toggleTheme,
} from "@/lib/theme";

/** Control accesible del tema global, con oscuro activado por defecto. */
export function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getTheme,
    getServerTheme,
  );
  return (
    <button
      className="icon-button theme-toggle"
      type="button"
      aria-label="Modo oscuro"
      aria-pressed={theme === "dark"}
      title={
        theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"
      }
      onClick={toggleTheme}
    >
      {theme === "dark" ? (
        <Sun size={19} aria-hidden="true" />
      ) : (
        <Moon size={19} aria-hidden="true" />
      )}
    </button>
  );
}

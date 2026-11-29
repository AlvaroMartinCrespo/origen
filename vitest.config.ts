import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    /** Oculta los registros operativos de [origen:*]; los tests los comprueban con espias. */
    onConsoleLog: (log) => (log.includes("[origen:") ? false : undefined),
  },
});

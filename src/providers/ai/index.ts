import { env } from "@/lib/env";
import { GeminiProvider } from "./gemini";
import type { AIProvider } from "./types";

export type { AIProvider, GenerationInput, GenerationOutput } from "./types";

/** Punto unico de seleccion del proveedor, validado por el contrato de entorno. */
export function getAIProvider(): AIProvider {
  switch (env.AI_PROVIDER) {
    case "gemini":
      return new GeminiProvider();
  }
}

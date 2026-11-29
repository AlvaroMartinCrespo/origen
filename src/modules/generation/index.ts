import { editorialFocus } from "@/config/editorial";
import { slugify } from "@/lib/text";
import type { GenerationInput } from "@/providers/ai";
import { topicSlugSchema, type SourceMaterial } from "@/types/content";

/** Prepara un brief tematico abierto; actualidad delega la eleccion editorial en el modelo. */
export function buildBrief(
  title: string,
  topicSlug: string,
  sources: SourceMaterial[],
  existingTitles: string[],
  attempt = 1,
): GenerationInput {
  if (title.trim().length < 12 || !slugify(title))
    throw new Error("El tema debe ser concreto y tener al menos 12 caracteres");
  topicSlugSchema.parse(topicSlug);
  return {
    title: title.trim(),
    topicSlug,
    autonomous: topicSlug === "actualidad",
    ...(topicSlug === "actualidad" ? { editorialFocus: editorialFocus(title, attempt) } : {}),
    intent: sources.length ? "explicar" : "analizar",
    asOf: new Date().toISOString(),
    questions: [
      `Que sabemos sobre ${title}?`,
      "Que contexto es necesario para entenderlo?",
      "Que limites tienen las fuentes disponibles?",
    ],
    sources,
    existingTitles,
  };
}

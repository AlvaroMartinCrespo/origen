import { pipelineConfig } from "@/config/pipeline";
import { slugify } from "@/lib/text";
import type { GenerationInput } from "@/providers/ai";
import type { SourceMaterial } from "@/types/content";

/** Prepara un brief explicito; rechaza temas fuera del alcance inicial. */
export function buildBrief(
  title: string,
  topicSlug: string,
  sources: SourceMaterial[],
  existingTitles: string[],
): GenerationInput {
  if (title.trim().length < 12 || !slugify(title))
    throw new Error("El tema debe ser concreto y tener al menos 12 caracteres");
  if (!pipelineConfig.topics.some((topic) => topic.slug === topicSlug))
    throw new Error("Tema fuera del alcance editorial");
  if (
    !sources.length ||
    sources.every((source) => source.text.trim().length < 100)
  )
    throw new Error("No hay material suficiente para preparar un brief");
  return {
    title: title.trim(),
    topicSlug,
    intent: "explicar",
    questions: [
      `Que sabemos sobre ${title}?`,
      "Que contexto es necesario para entenderlo?",
      "Que limites tienen las fuentes disponibles?",
    ],
    sources,
    existingTitles,
  };
}

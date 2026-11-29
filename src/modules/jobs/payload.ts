import { z } from "zod";
import { pipelineConfig } from "@/config/pipeline";
import { sourceMaterialSchema, topicSlugSchema } from "@/types/content";

/** Una referencia de grounding no incluye el texto descargado de la fuente. */
const jobSourceSchema = sourceMaterialSchema
  .extend({ text: z.string().max(pipelineConfig.sourceMaxCharacters) })
  .refine((source) => source.grounded === true || source.text.length >= 100, {
    path: ["text"],
    message: "La fuente recuperada debe contener al menos 100 caracteres",
  });

/** Contrato persistido, tambien validado al recuperar trabajos anteriores. */
export const jobPayloadSchema = z.object({
  title: z.string().min(12).max(200),
  topicSlug: topicSlugSchema,
  sources: z.array(jobSourceSchema).max(8),
  publishImmediately: z.boolean().optional(),
});

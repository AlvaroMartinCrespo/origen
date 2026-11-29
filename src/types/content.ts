import { z } from "zod";

/** Segmento tematico abierto, apto para URLs y consultas de contenido. */
export const topicSlugSchema = z
  .string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

/** Solo se aceptan enlaces web seguros, nunca protocolos ejecutables. */
export const webUrlSchema = z
  .url()
  .refine(
    (value) => ["https:", "http:"].includes(new URL(value).protocol),
    "URL web requerida",
  );

/** Contrato publico del contenido estructurado devuelto por la IA. */
export const contentSchema = z.object({
  title: z.string().min(12).max(120),
  metaTitle: z.string().min(12).max(65),
  metaDescription: z.string().min(60).max(165),
  answerSummary: z.string().min(80).max(700),
  sections: z
    .array(
      z.object({
        heading: z.string().min(5).max(160),
        paragraphs: z.array(z.string().min(20).max(5000)).min(1).max(8),
        sourceUrls: z.array(webUrlSchema).max(8),
      }),
    )
    .min(1)
    .max(12),
  faq: z
    .array(
      z.object({ question: z.string().min(8), answer: z.string().min(20) }),
    )
    .max(6),
  entities: z.array(z.string().min(2)).min(1).max(30),
  relatedTopics: z.array(z.string().min(2)).max(8),
  sensitive: z.boolean(),
});

/** Contenido validado; no contiene HTML ni Markdown ejecutable. */
export type ArticleContent = z.infer<typeof contentSchema>;

/** Contrato comun de fuentes recuperadas o referencias de Google Search. */
export const sourceMaterialSchema = z.object({
  /** Referencia de grounding obtenida de metadatos del proveedor. */
  grounded: z.literal(true).optional(),
  title: z.string(),
  url: webUrlSchema,
  /** Extracto recuperado; vacio para referencias de grounding. */
  text: z.string(),
  accessedAt: z.iso.datetime(),
});

/** Una sola definicion para validacion en runtime y tipos TypeScript. */
export type SourceMaterial = z.infer<typeof sourceMaterialSchema>;

/** Representacion publica de una pagina persistida. */
export interface Article {
  /** Identificador persistente. */
  id: string;
  /** Segmento permanente de URL. */
  slug: string;
  /** Contenido estructurado. */
  content: ArticleContent;
  /** Hub tematico. */
  topicSlug: string;
  /** Primera publicacion real. */
  publishedAt: string;
  /** Ultima modificacion real. */
  updatedAt: string;
  /** Ultima revision humana, si existe. */
  lastReviewedAt: string | null;
  /** Material original citado. */
  sources: SourceMaterial[];
}

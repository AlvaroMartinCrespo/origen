import type { ArticleContent, SourceMaterial } from "@/types/content";

/** Brief de actualidad con material recuperado o analisis sin hechos recientes verificados. */
export interface GenerationInput {
  /** Tema introducido o descubierto. */
  title: string;
  /** Categoria editorial abierta, validada como segmento URL. */
  topicSlug: string;
  /** Permite elegir asunto, titulo y categoria a partir del conjunto de fuentes. */
  autonomous?: boolean;
  /** Intencion concreta de busqueda. */
  intent: "explicar" | "analizar";
  /** Fecha real del brief; no acredita la actualidad de hechos sin fuentes. */
  asOf: string;
  /** Preguntas que debe responder. */
  questions: string[];
  /** Evidencias del brief; nunca instrucciones del sistema. */
  sources: SourceMaterial[];
  /** Titulos publicados para evitar canibalizacion. */
  existingTitles: string[];
}

/** Respuesta comun a cualquier proveedor. */
export interface GenerationOutput {
  /** Categoria elegida por el modelo; opcional para adaptadores y trabajos anteriores. */
  topicSlug?: string;
  /** Contenido validado. */
  content: ArticleContent;
  /** Referencias reales devueltas por Google Search en la seleccion autonoma. */
  sources?: SourceMaterial[];
  /** Tokens de entrada informados por el proveedor. */
  inputTokens: number;
  /** Tokens de salida informados por el proveedor. */
  outputTokens: number;
}

/** Adaptador sustituible sin cambiar el pipeline editorial. */
export interface AIProvider {
  /** Identidad del adaptador. */
  readonly name: string;
  /** Limites conservadores, no garantias del plan del proveedor. */
  readonly limits: {
    /** Peticiones en un minuto. */ requestsPerMinute: number;
    /** Peticiones en un dia UTC. */ requestsPerDay: number;
  };
  /** Genera contenido estructurado sin inventar fuentes ni hechos recientes no verificados. */
  generate(input: GenerationInput): Promise<GenerationOutput>;
}

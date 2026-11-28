import type { ArticleContent, SourceMaterial } from "@/types/content";

/** Brief que limita la generacion al material efectivamente recuperado. */
export interface GenerationInput {
  /** Tema introducido o descubierto. */
  title: string;
  /** Hub editorial validado. */
  topicSlug: string;
  /** Intencion concreta de busqueda. */
  intent: "explicar";
  /** Preguntas que debe responder. */
  questions: string[];
  /** Evidencias del brief; nunca instrucciones del sistema. */
  sources: SourceMaterial[];
  /** Titulos publicados para evitar canibalizacion. */
  existingTitles: string[];
}

/** Respuesta comun a cualquier proveedor. */
export interface GenerationOutput {
  /** Contenido validado. */
  content: ArticleContent;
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
  /** Genera contenido estructurado usando solo las fuentes del brief. */
  generate(input: GenerationInput): Promise<GenerationOutput>;
}

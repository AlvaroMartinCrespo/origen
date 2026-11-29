import { pipelineConfig } from "@/config/pipeline";
import { normalizeText, similarity, editorialSimilarity } from "@/lib/text";
import {
  contentSchema,
  type ArticleContent,
  type SourceMaterial,
} from "@/types/content";

/** Resultado auditable de un control editorial. */
export interface QualityCheck {
  /** Regla evaluada. */
  check: string;
  /** Si se cumple la regla. */
  passed: boolean;
  /** Explicacion para revision. */
  details: string;
}

/** Calcula una calificacion editorial estricta; no es una puerta de aprobacion. */
export function canPublishAutomatically(
  checks: QualityCheck[],
  score: number,
): boolean {
  return (
    score >= pipelineConfig.minimumQualityScore &&
    checks.every((check) => check.passed) &&
    ["schema", "structure", "sources", "duplicate", "sensitive"].every((name) =>
      checks.some((check) => check.check === name && check.passed),
    )
  );
}

/** Evalua estructura, fuentes recuperadas, duplicidad y sensibilidad; nunca sustituye verificar hechos. */
export function evaluateQuality(
  content: ArticleContent,
  sources: SourceMaterial[],
  existingTitles: string[],
  existingSummaries: string[] = [],
) {
  const text = [
    content.title,
    content.answerSummary,
    ...content.sections.flatMap((section) => [
      section.heading,
      ...section.paragraphs,
    ]),
    ...content.faq.flatMap((entry) => [entry.question, entry.answer]),
    ...content.entities,
    ...content.relatedTopics,
  ].join(" ");
  const normalized = normalizeText(text);
  const allowedSources = new Set(
    sources
      .filter((source) => source.grounded === true || source.text.trim().length >= 100)
      .map((source) => source.url),
  );
  const sensitive =
    content.sensitive ||
    pipelineConfig.sensitiveTerms.some((term) =>
      new RegExp(`\\b${term}\\b`, "i").test(normalized),
    );
  const checks: QualityCheck[] = [
    {
      check: "schema",
      passed: contentSchema.safeParse(content).success,
      details: "JSON validado contra el contrato editorial",
    },
    {
      check: "structure",
      passed:
        content.sections.length >= pipelineConfig.minimumSections &&
        text.split(/\s+/).length >= pipelineConfig.minimumWords,
      details: "Minimos de secciones y palabras utiles",
    },
    {
      check: "sources",
      passed:
        allowedSources.size >= pipelineConfig.minimumSources &&
        content.sections.every((section) =>
          section.sourceUrls.every((url) => allowedSources.has(url)),
        ),
      details:
        "Las citas incluidas deben proceder de material recuperado o grounding del proveedor",
    },
    {
      check: "duplicate",
      passed: existingTitles.every(
        (title) =>
          similarity(content.title, title) < pipelineConfig.duplicateThreshold &&
          editorialSimilarity(content.title, title) < 0.65,
      ) && existingSummaries.every((summary) =>
        !summary || editorialSimilarity(content.answerSummary, summary) < 0.65,
      ),
      details: "Comparacion de titulos y resumenes por terminos significativos; no garantiza equivalencia semantica",
    },
    {
      check: "sensitive",
      passed: !sensitive,
      details: "Tema sensible: aviso editorial; no implica revision humana",
    },
  ];
  const score = Math.round(
    (checks.filter((check) => check.passed).length / checks.length) * 100,
  );
  return {
    checks,
    score,
    eligible: canPublishAutomatically(checks, score),
  };
}

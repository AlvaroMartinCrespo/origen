/** Normaliza texto para comparar terminos y generar URLs estables. */
export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Convierte un titulo en un segmento de URL legible. */
export function slugify(value: string): string {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100)
    .replace(/-$/, "");
}

/** Calcula similitud Jaccard de palabras para deduplicacion conservadora. */
export function similarity(left: string, right: string): number {
  const leftWords = new Set(normalizeText(left).match(/[a-z0-9]{3,}/g) ?? []);
  const rightWords = new Set(normalizeText(right).match(/[a-z0-9]{3,}/g) ?? []);
  const union = new Set([...leftWords, ...rightWords]);
  return union.size
    ? [...leftWords].filter((word) => rightWords.has(word)).length / union.size
    : 0;
}

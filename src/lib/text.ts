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

/** Similitud editorial de términos significativos, independiente del orden y de palabras vacías. */
export function editorialSimilarity(left: string, right: string): number {
  const stop = new Set(["que", "como", "para", "por", "con", "del", "las", "los", "una", "uno", "unos", "unas", "sobre", "sus", "mas", "este", "esta", "estos", "estas", "entre", "desde", "son", "ser", "han", "hay", "puede", "pueden", "cual", "cuales", "cuando", "donde", "nuevos", "nuevas"]);
  const tokens = (text: string) => new Set((normalizeText(text).match(/[a-z0-9]{3,}/g) ?? [])
    .filter((word) => !stop.has(word)));
  const a = tokens(left);
  const b = tokens(right);
  const union = new Set([...a, ...b]);
  return union.size ? [...a].filter((word) => b.has(word)).length / union.size : 0;
}

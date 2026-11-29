import { topicSlugSchema } from "@/types/content";

/** Limites editoriales y operativos; ajustar tras verificar las cuotas del proveedor. */
export const pipelineConfig = {
  minimumWords: 350,
  minimumSections: 3,
  minimumSources: 0,
  minimumQualityScore: 90,
  duplicateThreshold: 0.72,
  requestsPerMinute: 2,
  requestsPerDay: 10,
  maxAttempts: 3,
  retryBaseSeconds: 60,
  maxRelatedPages: 4,
  feedPageSize: 12,
  homeFeedPageSize: 3,
  discoveryLimit: 10,
  sourcePairSimilarity: 0.2,
  sourceTimeoutMs: 10_000,
  sourceMaxBytes: 512_000,
  sourceMaxCharacters: 18_000,
  sourceHosts: [
    "www.nasa.gov",
    "science.nasa.gov",
    "www.esa.int",
    "www.agenciasinc.es",
    "es.wikipedia.org",
    "en.wikipedia.org",
    "trends.google.com",
    "news.google.com",
    "feeds.elpais.com",
    "elpais.com",
    "feeds.bbci.co.uk",
    "www.bbc.com",
    "www.bbc.co.uk",
    "rss.dw.com",
    "www.dw.com",
  ],
  promptVersion: "1.4.1",
  sensitiveTerms: [
    "salud",
    "medicina",
    "cancer",
    "tratamiento",
    "finanzas",
    "inversion",
    "credito",
    "legal",
    "ley",
    "politica",
    "elecciones",
    "gobierno",
  ],
  feeds: [
    {
      name: "El Pais Actualidad",
      url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada",
      topic: "actualidad",
    },
    {
      name: "BBC Mundo",
      url: "https://feeds.bbci.co.uk/mundo/rss.xml",
      topic: "actualidad",
    },
    {
      name: "DW Actualidad",
      url: "https://rss.dw.com/rdf/rss-sp-all",
      topic: "actualidad",
    },
    {
      name: "Google News Actualidad",
      url: "https://news.google.com/rss?hl=es&gl=ES&ceid=ES:es",
      topic: "actualidad",
    },
    {
      name: "Google News Tecnologia",
      url: "https://news.google.com/rss/search?q=inteligencia+artificial+OR+computacion+cuantica+OR+robotica+when:7d&hl=es&gl=ES&ceid=ES:es",
      topic: "tecnologia",
    },
    {
      name: "Agencia SINC",
      url: "https://www.agenciasinc.es/var/ezwebin_site/storage/rss/rss_portada.xml",
      topic: "ciencia",
    },
    { name: "NASA", url: "https://www.nasa.gov/feed/", topic: "espacio" },
  ],
  topics: [
    {
      slug: "actualidad",
      name: "Actualidad",
      description:
        "Los asuntos importantes del momento, con contexto, fuentes y una mirada abierta a lo que sucede en el mundo.",
    },
    {
      slug: "sociedad",
      name: "Sociedad",
      description:
        "Cambios sociales, educación y asuntos públicos para entender cómo vivimos y qué está cambiando.",
    },
    {
      slug: "economia",
      name: "Economía",
      description:
        "Economía y actualidad financiera explicadas con contexto, sin recomendaciones de inversión ni promesas.",
    },
    {
      slug: "cultura",
      name: "Cultura",
      description:
        "Cultura, arte, libros y acontecimientos que ayudan a comprender nuestra sociedad y sus ideas.",
    },
    {
      slug: "deportes",
      name: "Deportes",
      description:
        "Actualidad deportiva, sus protagonistas y su impacto más allá de los resultados.",
    },
    {
      slug: "medio-ambiente",
      name: "Medio ambiente",
      description:
        "Medio ambiente, clima y sostenibilidad con contexto y referencias a las fuentes originales.",
    },
    {
      slug: "ciencia",
      name: "Ciencia",
      description:
        "Investigación y descubrimientos científicos con contexto. Explora sus implicaciones, las preguntas abiertas y las fuentes originales en Origen.",
    },
    {
      slug: "tecnologia",
      name: "Tecnología",
      description:
        "Tecnología, herramientas e innovación con contexto. Entiende los cambios digitales, sus implicaciones y las fuentes detrás de cada avance en Origen.",
    },
    {
      slug: "espacio",
      name: "Espacio",
      description:
        "Exploración espacial, astronomía y nuevas misiones con contexto. Descubre qué sabemos del universo y consulta las fuentes originales en Origen.",
    },
    {
      slug: "demografia",
      name: "Demografía",
      description: "Población, natalidad, envejecimiento y cambios demográficos explicados con contexto.",
    },
  ],
} as const;

/**
 * Resuelve categorias destacadas o cualquier categoria nueva con un slug seguro.
 * @param slug Segmento tematico de la URL o de un articulo.
 * @returns Identidad de la categoria, o null si el segmento no es valido.
 */
export function resolveTopic(slug: string) {
  if (!topicSlugSchema.safeParse(slug).success) return null;
  const known = pipelineConfig.topics.find((topic) => topic.slug === slug);
  if (known) return known;
  const label = slug.replaceAll("-", " ");
  const name = label.charAt(0).toUpperCase() + label.slice(1);
  return {
    slug,
    name,
    description: `Actualidad sobre ${label}, con contexto, explicaciones y fuentes para comprender los asuntos importantes de este tema en Origen.`,
  };
}

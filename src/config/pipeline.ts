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
  ],
  promptVersion: "1.1.0",
  automaticPublishing: true,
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
  ],
} as const;

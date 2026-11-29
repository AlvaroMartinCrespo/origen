import { env } from "@/lib/env";

/** Identidad editorial y URLs; las redes se anaden solo cuando existen perfiles reales. */
export const siteConfig = {
  name: "Origen",
  description:
    "Actualidad con contexto sobre ciencia, tecnologia y espacio. Explora descubrimientos, sus implicaciones y las fuentes originales de cada publicacion.",
  url: new URL(env.NEXT_PUBLIC_SITE_URL).origin,
  locale: "es_ES",
  language: "es",
  author: {
    /** Nombre publico del autor y responsable editorial. */
    name: "Alvaro Martin Crespo",
    /** Destino visible de la identidad personal. */
    path: "/sobre-origen#autor",
    /** Ruta local al retrato en public; null hasta recibir la foto real. */
    image: null as `/${string}` | null,
    /** Perfiles personales reales; se muestran en la firma y en Person.sameAs. */
    social: [] as {
      /** Nombre de la red. */ name: string;
      /** URL publica del perfil. */ url: string;
    }[],
  },
  social: [] as { name: string; url: string }[],
  indexingEnabled:
    env.INDEXING_ENABLED === "true" &&
    env.VERCEL_ENV !== "preview" &&
    !["localhost", "127.0.0.1"].includes(
      new URL(env.NEXT_PUBLIC_SITE_URL).hostname,
    ),
} as const;

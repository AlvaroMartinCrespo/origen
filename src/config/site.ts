import { env } from "@/lib/env";

/** Identidad editorial y URLs; las redes del autor son perfiles reales. */
export const siteConfig = {
  name: "Origen",
  description:
    "Temas de interés y análisis con contexto; fuentes cuando están disponibles. Sociedad, cultura, economia, ciencia y cualquier tema que ayude a entender el mundo.",
  url: new URL(env.NEXT_PUBLIC_SITE_URL).origin,
  locale: "es_ES",
  language: "es",
  author: {
    /** Nombre publico del autor y responsable editorial. */
    name: "Alvaro Martin Crespo",
    /** Identificador canonico del autor en metadatos y JSON-LD; la firma visible no enlaza a el. */
    path: "/sobre-origen#autor",
    /** Ruta local al retrato en public. */
    image: "/images/alvaro-martin-crespo.webp" as `/${string}` | null,
    /** Perfiles personales reales; se muestran en la firma y en Person.sameAs. */
    social: [
      {
        name: "LinkedIn",
        url: "https://www.linkedin.com/in/alvaromartincrespo/",
      },
      {
        name: "Instagram",
        url: "https://www.instagram.com/alvaro.martin.crespo.00/",
      },
      {
        name: "Bluesky",
        url: "https://bsky.app/profile/alvaromartincrespo.bsky.social",
      },
      {
        name: "TikTok",
        url: "https://www.tiktok.com/@alvaro.martin.crespo",
      },
      { name: "Portfolio", url: "https://devalvaro.vercel.app/" },
    ] as {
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

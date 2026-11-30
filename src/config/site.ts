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
    name: "Álvaro Martín Crespo",
    /** Nombre corto con el que ya se le conoce en su portfolio. */
    alternateName: "AMC",
    /** Puesto y especialidades; coinciden con las de su portfolio para reforzar la entidad. */
    jobTitle: "Desarrollador Frontend",
    knowsAbout: [
      "React",
      "LitElement",
      "JavaScript",
      "Python",
      "HTML",
      "CSS",
      "Angular",
    ] as string[],
    worksFor: "DSS Network",
    /** Localidad publica, sin direccion postal. */
    location: { locality: "Sevilla", country: "ES" },
    /** Ancla local de la responsabilidad editorial; sirve de @id estable del autor en JSON-LD. */
    path: "/sobre-origen#autor",
    /** Pagina personal del autor: destino del nombre en la firma, `Person.url` y metadatos. */
    profileUrl: "https://devalvaro.vercel.app/about",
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
      { name: "GitHub", url: "https://github.com/AlvaroMartinCrespo" },
      { name: "X", url: "https://x.com/ReactAlvaro" },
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

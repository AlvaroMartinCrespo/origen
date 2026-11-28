import { env } from "@/lib/env";

/** Identidad editorial y URLs; las redes se anaden solo cuando existen perfiles reales. */
export const siteConfig = {
  name: "Origen",
  description:
    "Actualidad con contexto. Ciencia, tecnologia y espacio conectados por lo que importa.",
  url: new URL(env.NEXT_PUBLIC_SITE_URL).origin,
  locale: "es_ES",
  language: "es",
  social: [] as { name: string; url: string }[],
  indexingEnabled:
    env.INDEXING_ENABLED === "true" &&
    env.VERCEL_ENV !== "preview" &&
    !["localhost", "127.0.0.1"].includes(
      new URL(env.NEXT_PUBLIC_SITE_URL).hostname,
    ),
} as const;

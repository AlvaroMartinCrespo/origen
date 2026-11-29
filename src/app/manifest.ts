import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

/** Identidad instalable basica; no ofrece soporte offline ni instala un service worker. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Origen - Actualidad con contexto",
    short_name: siteConfig.name,
    description: siteConfig.description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#101b18",
    theme_color: "#101b18",
    lang: "es-ES",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}

import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { absoluteUrl } from "@/modules/seo";

/** Rastreo abierto en produccion autorizada; entornos de prueba excluidos por defecto. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      ...(siteConfig.indexingEnabled
        ? { allow: "/", disallow: ["/api/", "/admin"] }
        : { disallow: "/" }),
    },
    ...(siteConfig.indexingEnabled
      ? { sitemap: absoluteUrl("/sitemap.xml"), host: siteConfig.url }
      : {}),
  };
}

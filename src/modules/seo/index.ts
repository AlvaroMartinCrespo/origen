import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { pipelineConfig } from "@/config/pipeline";
import type { Article } from "@/types/content";

/** Construye URLs absolutas desde el dominio canonico configurado, nunca desde Host. */
export function absoluteUrl(path = "/"): string {
  return new URL(path, `${siteConfig.url}/`).href;
}

/** Metadatos comunes con canonical, Open Graph y robots coherentes. */
export function pageMetadata(
  title: string,
  description: string,
  path: string,
  index = true,
): Metadata {
  return {
    title: { absolute: `${title} | ${siteConfig.name}` },
    description,
    alternates: { canonical: absoluteUrl(path) },
    robots: { index: index && siteConfig.indexingEnabled, follow: true },
    openGraph: {
      title,
      description,
      url: absoluteUrl(path),
      siteName: siteConfig.name,
      locale: siteConfig.locale,
      type: "website",
    },
    twitter: { card: "summary", title, description },
  };
}

/** Serializa JSON-LD sin permitir cerrar la etiqueta script con contenido generado. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

/** Grafo del editor con perfiles reales unicamente. */
export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": absoluteUrl("/#organization"),
    name: siteConfig.name,
    url: siteConfig.url,
    logo: absoluteUrl("/icon.svg"),
    sameAs: siteConfig.social.map((profile) => profile.url),
  };
}

/** Article, migas y FAQ solo cuando corresponden al contenido visible. */
export function articleJsonLd(article: Article) {
  const topic = pipelineConfig.topics.find(
    (entry) => entry.slug === article.topicSlug,
  );
  const url = absoluteUrl(`/${article.slug}`);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${url}#article`,
        headline: article.content.title,
        description: article.content.metaDescription,
        datePublished: article.publishedAt,
        dateModified: article.updatedAt,
        inLanguage: "es",
        mainEntityOfPage: url,
        author: {
          "@id": absoluteUrl("/#organization"),
          "@type": "Organization",
          name: siteConfig.name,
          url: absoluteUrl("/sobre-origen"),
        },
        publisher: { "@id": absoluteUrl("/#organization") },
        citation: article.sources.map((source) => source.url),
        isAccessibleForFree: true,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Origen",
            item: absoluteUrl(),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: topic?.name ?? article.topicSlug,
            item: absoluteUrl(`/tema/${article.topicSlug}`),
          },
          {
            "@type": "ListItem",
            position: 3,
            name: article.content.title,
            item: url,
          },
        ],
      },
      ...(article.content.faq.length
        ? [
            {
              "@type": "FAQPage",
              mainEntity: article.content.faq.map((entry) => ({
                "@type": "Question",
                name: entry.question,
                acceptedAnswer: { "@type": "Answer", text: entry.answer },
              })),
            },
          ]
        : []),
    ],
  };
}

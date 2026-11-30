import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { resolveTopic } from "@/config/pipeline";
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
    authors: [
      {
        name: siteConfig.author.name,
        url: siteConfig.author.profileUrl,
      },
    ],
    creator: siteConfig.author.name,
    keywords: ["Origen", "actualidad", "sociedad", "cultura", "contexto"],
    alternates: {
      canonical: absoluteUrl(path),
      types: { "application/rss+xml": absoluteUrl("/feed.xml") },
    },
    robots: {
      index: index && siteConfig.indexingEnabled,
      follow: index,
      googleBot: {
        index: index && siteConfig.indexingEnabled,
        follow: index,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    openGraph: {
      title,
      description,
      url: absoluteUrl(path),
      siteName: siteConfig.name,
      locale: siteConfig.locale,
      type: "website",
      images: [
        {
          url: absoluteUrl("/images/og-cover.jpg"),
          width: 1200,
          height: 630,
          alt: "Origen: actualidad con contexto",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [
        {
          url: absoluteUrl("/images/og-cover.jpg"),
          alt: "Origen: actualidad con contexto",
        },
      ],
    },
  };
}

/** Serializa JSON-LD sin permitir cerrar la etiqueta script con contenido generado. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

/** Identidad personal del autor: `url` apunta a su pagina personal y `sameAs` agrupa sus perfiles reales. */
export function authorJsonLd() {
  const author = siteConfig.author;
  const sameAs = [
    ...new Set([author.profileUrl, ...author.social.map((p) => p.url)]),
  ];
  return {
    "@type": "Person",
    "@id": absoluteUrl(author.path),
    name: author.name,
    alternateName: author.alternateName,
    url: author.profileUrl,
    mainEntityOfPage: author.profileUrl,
    jobTitle: author.jobTitle,
    knowsAbout: author.knowsAbout,
    worksFor: { "@type": "Organization", name: author.worksFor },
    address: {
      "@type": "PostalAddress",
      addressLocality: author.location.locality,
      addressCountry: author.location.country,
    },
    sameAs,
    ...(author.image ? { image: absoluteUrl(author.image) } : {}),
  };
}

/** Grafo del editor y el autor con perfiles reales unicamente. */
export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": absoluteUrl("/#organization"),
        name: siteConfig.name,
        description: siteConfig.description,
        url: siteConfig.url,
        logo: {
          "@type": "ImageObject",
          url: absoluteUrl("/icon-512.png"),
          width: 512,
          height: 512,
        },
        founder: { "@id": absoluteUrl(siteConfig.author.path) },
        sameAs: siteConfig.social.map((profile) => profile.url),
      },
      {
        "@type": "WebSite",
        "@id": absoluteUrl("/#website"),
        name: siteConfig.name,
        url: absoluteUrl(),
        inLanguage: "es-ES",
        publisher: { "@id": absoluteUrl("/#organization") },
      },
      authorJsonLd(),
    ],
  };
}

/** Escapa texto y atributos XML exactamente una vez al generar RSS. */
export function escapeXml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[character]!,
  );
}

/** Construye migas estructuradas que corresponden a enlaces visibles. */
export function breadcrumbJsonLd(
  items: {
    /** Etiqueta visible. */ name: string;
    /** Ruta local. */ path: string;
  }[],
) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/** Describe exclusivamente los articulos visibles de una pagina del listado. */
export function collectionJsonLd(
  title: string,
  description: string,
  path: string,
  articles: Article[],
) {
  const url = absoluteUrl(path);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#webpage`,
        url,
        name: title,
        description,
        inLanguage: "es-ES",
        isPartOf: { "@id": absoluteUrl("/#website") },
        mainEntity: { "@id": `${url}#itemlist` },
      },
      {
        "@type": "ItemList",
        "@id": `${url}#itemlist`,
        name: title,
        numberOfItems: articles.length,
        itemListElement: articles.map((article, index) => ({
          "@type": "ListItem",
          position: index + 1,
          url: absoluteUrl(`/${article.slug}`),
          name: article.content.title,
        })),
      },
      ...(path.startsWith("/tema/")
        ? [
            breadcrumbJsonLd([
              { name: "Origen", path: "/" },
              { name: title, path: path.split("?")[0] },
            ]),
          ]
        : []),
    ],
  };
}

/** Describe la politica editorial sin inventar personas, perfiles ni contacto. */
export function aboutJsonLd() {
  const url = absoluteUrl("/sobre-origen");
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "AboutPage",
        "@id": `${url}#webpage`,
        url,
        name: "Sobre Origen y politica editorial",
        description:
          "Politica editorial, fuentes y controles de calidad de Origen.",
        inLanguage: "es-ES",
        mainEntity: { "@id": absoluteUrl("/#organization") },
        about: { "@id": absoluteUrl(siteConfig.author.path) },
        isPartOf: { "@id": absoluteUrl("/#website") },
      },
      breadcrumbJsonLd([
        { name: "Origen", path: "/" },
        { name: "Sobre Origen", path: "/sobre-origen" },
      ]),
    ],
  };
}

/** Article, migas y FAQ solo cuando corresponden al contenido visible. */
export function articleJsonLd(article: Article) {
  const topic = resolveTopic(article.topicSlug);
  const url = absoluteUrl(`/${article.slug}`);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${url}#article`,
        url,
        headline: article.content.title,
        description: article.content.metaDescription,
        image: {
          "@type": "ImageObject",
          "@id": `${url}#primaryimage`,
          url: absoluteUrl("/images/og-cover.jpg"),
          width: 1200,
          height: 630,
        },
        thumbnailUrl: absoluteUrl("/images/og-cover.jpg"),
        keywords: article.content.entities.join(", "),
        articleSection: topic?.name ?? article.topicSlug,
        articleBody: [
          article.content.answerSummary,
          ...article.content.sections.flatMap((section) => [
            section.heading,
            ...section.paragraphs,
          ]),
        ].join("\n\n"),
        datePublished: article.publishedAt,
        dateModified: article.updatedAt,
        inLanguage: "es-ES",
        mainEntityOfPage: { "@type": "WebPage", "@id": `${url}#webpage` },
        isPartOf: { "@id": `${url}#webpage` },
        author: authorJsonLd(),
        creator: { "@id": absoluteUrl(siteConfig.author.path) },
        publisher: { "@id": absoluteUrl("/#organization") },
        citation: article.sources.map((source) => source.url),
        isAccessibleForFree: true,
      },
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: article.content.metaTitle,
        description: article.content.metaDescription,
        inLanguage: "es-ES",
        isPartOf: { "@id": absoluteUrl("/#website") },
        primaryImageOfPage: { "@id": `${url}#primaryimage` },
        breadcrumb: { "@id": `${url}#breadcrumb` },
        datePublished: article.publishedAt,
        dateModified: article.updatedAt,
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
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
              "@id": `${url}#faq`,
              inLanguage: "es-ES",
              isPartOf: { "@id": `${url}#webpage` },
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

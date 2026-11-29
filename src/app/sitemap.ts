import type { MetadataRoute } from "next";
import { getSitemapPages } from "@/modules/publishing";
import { absoluteUrl } from "@/modules/seo";
import { siteConfig } from "@/config/site";

export const revalidate = 300;

/** Sitemap de URLs publicadas; sin fechas ficticias ni borradores. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!siteConfig.indexingEnabled) return [];
  const pages = await getSitemapPages();
  const topics = [...new Set(pages.map((page) => page.topicSlug))];
  return [
    { url: absoluteUrl(), changeFrequency: "daily", priority: 1 },
    {
      url: absoluteUrl("/sobre-origen"),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    ...topics.map((topic) => ({
      url: absoluteUrl(`/tema/${topic}`),
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...pages.map((page) => ({
      url: absoluteUrl(`/${page.slug}`),
      lastModified: page.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.9,
      images: [absoluteUrl("/images/og-cover.jpg")],
    })),
  ];
}

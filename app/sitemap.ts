import type { MetadataRoute } from "next";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";
import { getDiscoveredToolSlugMap, getProjectSlug } from "@/lib/project-slug";
import { siteUrl } from "@/lib/site-url";
import { getEligibleToolCategories, getEligibleToolSources } from "@/lib/seo-hubs";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [radarReport, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);

  const staticPages: MetadataRoute.Sitemap = [
    { url: siteUrl, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/explore`, changeFrequency: "daily", priority: 0.95 },
    { url: `${siteUrl}/trending`, changeFrequency: "daily", priority: 0.85 },
    { url: `${siteUrl}/news`, changeFrequency: "daily", priority: 0.8 },
    { url: `${siteUrl}/methodology`, changeFrequency: "monthly", priority: 0.6 },
    ...(getEligibleToolSources(toolsReport?.items ?? []).length > 0
      ? [{ url: `${siteUrl}/sources`, changeFrequency: "weekly" as const, priority: 0.55 }]
      : []),
  ];

  const discoveredToolSlugs = getDiscoveredToolSlugMap(toolsReport?.items ?? []);
  const detailPages: MetadataRoute.Sitemap = [
    ...(radarReport?.items ?? []).flatMap((item) => {
      const slug = getProjectSlug(item.title);
      return slug
        ? [{ url: `${siteUrl}/tools/${slug}`, changeFrequency: "weekly" as const, priority: 0.6 }]
        : [];
    }),
    ...(toolsReport?.items ?? []).flatMap((tool) => {
      const slug = discoveredToolSlugs.get(tool.url);
      return slug
        ? [{ url: `${siteUrl}/tools/discovered/${slug}`, changeFrequency: "weekly" as const, priority: 0.6 }]
        : [];
    }),
  ];

  const categoryPages: MetadataRoute.Sitemap = getEligibleToolCategories(toolsReport?.items ?? []).map(
    (category) => ({
      url: `${siteUrl}/tools/category/${category.slug}`,
      changeFrequency: "weekly",
      priority: 0.55,
    }),
  );

  const sourcePages: MetadataRoute.Sitemap = getEligibleToolSources(toolsReport?.items ?? []).map(
    (source) => ({
      url: `${siteUrl}/sources/${source.slug}`,
      changeFrequency: "weekly",
      priority: 0.5,
    }),
  );

  const seen = new Set<string>();
  return [...staticPages, ...detailPages, ...categoryPages, ...sourcePages].filter((entry) => {
    if (seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });
}

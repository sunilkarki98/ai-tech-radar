import type { MetadataRoute } from "next";
import { buildCatalogEntities } from "@/lib/entities";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";
import { siteUrl } from "@/lib/site-url";
import { getEligibleToolCategories, getEligibleToolSources } from "@/lib/seo-hubs";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [radarReport, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);
  const entities = buildCatalogEntities({
    tools: toolsReport?.items ?? [],
    items: radarReport?.items ?? [],
    modelTrends: radarReport?.trends?.model_trends?.models ?? [],
    openRouterTrends: radarReport?.trends?.openrouter_trends,
  });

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

  const enrichedToolPages: MetadataRoute.Sitemap = entities
    .filter((entity) => Boolean(entity.enrichment))
    .map((entity) => ({
      url: `${siteUrl}/tools/${entity.slug}`,
      changeFrequency: "weekly",
      priority: 0.75,
    }));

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
  return [...staticPages, ...enrichedToolPages, ...categoryPages, ...sourcePages].filter((entry) => {
    if (seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });
}

import type { MetadataRoute } from "next";
import { buildCatalogEntities } from "@/lib/entities";
import { profileSitemapLastModified, selectIndexableProfiles } from "@/lib/profile-seo";
import { getRadarReport } from "@/lib/radar";
import { latestValidDate } from "@/lib/sharing";
import { getToolsReport } from "@/lib/tool-discovery";
import { siteUrl } from "@/lib/site-url";
import { getEligibleCategories, getEligibleToolSources } from "@/lib/seo-hubs";
import { TASK_GUIDES } from "@/lib/task-recommender";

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
    includeCuratedApps: true,
  });

  // The catalog is recollected daily, so report timestamps are the honest
  // lastModified for pages built from them. Pages with no dated source
  // (methodology) omit it rather than claiming a fresh edit.
  const radarModified = latestValidDate([radarReport?.collected_at, radarReport?.date]);
  const toolsModified = latestValidDate([toolsReport?.generated_at]);
  const catalogModified = latestValidDate([radarModified, toolsModified]);

  const staticPages: MetadataRoute.Sitemap = [
    { url: siteUrl, lastModified: catalogModified, changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/explore`, lastModified: catalogModified, changeFrequency: "daily", priority: 0.95 },
    { url: `${siteUrl}/trending`, lastModified: catalogModified, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/news`, lastModified: radarModified ?? catalogModified, changeFrequency: "daily", priority: 0.8 },
    { url: `${siteUrl}/methodology`, changeFrequency: "monthly", priority: 0.6 },
    ...TASK_GUIDES.map((guide) => ({
      url: `${siteUrl}/tasks/${guide.id}`,
      lastModified: catalogModified,
      changeFrequency: "daily" as const,
      priority: 0.85,
    })),
    ...(getEligibleToolSources(toolsReport?.items ?? []).length > 0
      ? [{ url: `${siteUrl}/sources`, lastModified: toolsModified, changeFrequency: "weekly" as const, priority: 0.55 }]
      : []),
  ];

  // Exactly the profiles the quality gate allows Google to index
  // (lib/profile-seo) — the same set the profile page uses for its
  // robots meta, so sitemap and page can never disagree. Verified
  // profiles rank above gate-passing ones.
  const indexableProfiles = selectIndexableProfiles(entities);
  const toolPages: MetadataRoute.Sitemap = entities
    .filter((entity) => indexableProfiles.has(entity.slug))
    .map((entity) => ({
      url: `${siteUrl}/tools/${entity.slug}`,
      lastModified: profileSitemapLastModified(entity.updatedAt, catalogModified),
      changeFrequency: "weekly",
      priority: entity.enrichment ? 0.75 : 0.65,
    }));

  const categoryPages: MetadataRoute.Sitemap = getEligibleCategories(entities).map(
    (category) => ({
      url: `${siteUrl}/tools/category/${category.slug}`,
      lastModified: catalogModified,
      changeFrequency: "daily",
      priority: 0.7,
    }),
  );

  const sourcePages: MetadataRoute.Sitemap = getEligibleToolSources(toolsReport?.items ?? []).map(
    (source) => ({
      url: `${siteUrl}/sources/${source.slug}`,
      lastModified: toolsModified,
      changeFrequency: "weekly",
      priority: 0.5,
    }),
  );

  const seen = new Set<string>();
  return [...staticPages, ...toolPages, ...categoryPages, ...sourcePages].filter((entry) => {
    if (seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });
}

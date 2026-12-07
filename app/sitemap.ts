import type { MetadataRoute } from "next";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";
import { getProjectSlug } from "@/lib/project-slug";
import { siteUrl } from "@/lib/site-url";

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
  ];

  const detailPages: MetadataRoute.Sitemap = [
    ...(radarReport?.items ?? []).flatMap((item) => {
      const slug = getProjectSlug(item.title);
      return slug
        ? [{ url: `${siteUrl}/tools/${slug}`, changeFrequency: "weekly" as const, priority: 0.6 }]
        : [];
    }),
    ...(toolsReport?.items ?? []).flatMap((tool) => {
      const slug = getProjectSlug(tool.name);
      return slug
        ? [{ url: `${siteUrl}/tools/discovered/${slug}`, changeFrequency: "weekly" as const, priority: 0.6 }]
        : [];
    }),
  ];

  const seen = new Set<string>();
  return [...staticPages, ...detailPages].filter((entry) => {
    if (seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });
}

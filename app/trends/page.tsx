import type { Metadata } from "next";
import {
  RadarTrendsPage,
  type LiveProductRef,
  type TrendRepoMeta,
} from "@/components/trends/radar-trends-page";
import { stripDecorativeEmoji } from "@/lib/format";
import { getProjectSlug } from "@/lib/project-slug";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";
import {
  canonicalGithubUrl,
  resolveTrendDestination,
  type TrendLinkTarget,
} from "@/lib/trends";

export const metadata: Metadata = {
  title: "Radar momentum — Open-Source Repos & Live Apps",
  description:
    "Track open-source GitHub star and fork velocity, Hugging Face Space likes, and verified live product launches across snapshots.",
  alternates: { canonical: "/trends" },
  openGraph: {
    title: "Radar momentum — AI Tech Radar",
    description:
      "Compare GitHub repository velocity, interactive demo likes, and live AI product launches across observations.",
    url: "/trends",
    type: "website",
  },
};

export default async function TrendsPage() {
  const [report, toolsReport] = await Promise.all([getRadarReport(), getToolsReport()]);
  const trends = report?.trends ?? null;

  const radarSlugs = new Set((report?.items ?? []).map((item) => getProjectSlug(item.title)));
  const metaByUrl = new Map<string, TrendRepoMeta>();

  for (const item of report?.items ?? []) {
    const canonical = canonicalGithubUrl(item.url);
    if (!canonical) continue;
    const description =
      stripDecorativeEmoji(item.description) || stripDecorativeEmoji(item.readme_summary);
    metaByUrl.set(canonical, {
      ...(description ? { description } : {}),
      ...(item.language && item.language !== "Not listed" ? { language: item.language } : {}),
      ...(item.category ? { category: item.category } : {}),
    });
  }

  const discoveredByGithubUrl = new Map<string, string>();
  const liveProductByGithub: Record<string, LiveProductRef> = {};
  for (const tool of toolsReport?.items ?? []) {
    const toolSlug = getProjectSlug(tool.name);
    for (const candidateUrl of [tool.url, ...(tool.source_urls ?? [])]) {
      const canonical = canonicalGithubUrl(candidateUrl);
      if (canonical && !discoveredByGithubUrl.has(canonical)) {
        discoveredByGithubUrl.set(canonical, toolSlug);
        liveProductByGithub[canonical] = {
          name: tool.name,
          url: tool.url,
          slug: toolSlug,
          category: tool.categories[0] ?? "AI app",
        };
        if (!metaByUrl.has(canonical)) {
          const description = stripDecorativeEmoji(tool.description);
          metaByUrl.set(canonical, {
            ...(description ? { description } : {}),
            ...(tool.categories[0] ? { category: tool.categories[0] } : {}),
          });
        }
      }
    }
  }

  const linkTargets: Record<string, TrendLinkTarget> = {};
  const repoMeta: Record<string, TrendRepoMeta> = {};
  for (const project of trends?.projects ?? []) {
    const key = canonicalGithubUrl(project.url) ?? project.url;
    linkTargets[key] = resolveTrendDestination(
      project.url,
      project.title,
      radarSlugs,
      discoveredByGithubUrl,
    );
    const meta = metaByUrl.get(key);
    if (meta) {
      repoMeta[key] = meta;
    }
  }

  return (
    <RadarTrendsPage
      trends={trends}
      tools={toolsReport?.items ?? []}
      linkTargets={linkTargets}
      repoMeta={repoMeta}
      liveProductByGithub={liveProductByGithub}
    />
  );
}

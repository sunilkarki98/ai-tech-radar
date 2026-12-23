import { isAccountResaleListing } from "./trust-filter.ts";
import type {
  RadarItem,
  RadarProjectTrend,
  RadarReport,
  RadarTrendsReport,
  ToolDiscoveryReport,
} from "@/types/radar";

export interface FrontPageRepoHighlight {
  title: string;
  description: string;
  url: string;
  category: string;
  language?: string;
  license?: string;
  stars?: number;
  deltaStars: number | null;
  growthPercent: number | null;
  breakoutScore: number | null;
}

export interface FrontPageAppHighlight {
  name: string;
  description: string;
  liveUrl: string;
  iconUrl?: string;
  category: string;
  surfaceLabel: "Open-Source App" | "HF Space" | "SaaS / Web App";
  sourceTypes: string[];
  stars?: number;
  likes?: number;
  points?: number;
  deltaStars: number | null;
}

export interface FrontPageHighlights {
  updatedDate: string | null;
  totalRepos: number;
  totalApps: number;
  trackedTrends: number;
  trendingRepos: FrontPageRepoHighlight[];
  trendingApps: FrontPageAppHighlight[];
  featuredRepo: RadarItem | null;
}

export interface MappedCarouselItem {
  key: string;
  title: string;
  description: string;
  externalUrl: string;
  externalLabel: string;
  badge: string;
  tone?: string;
  velocityText: string | null;
  secondaryMetric: string | null;
  metaText: string | null;
  iconProps: {
    iconUrl?: string | null;
    category?: string | null;
    toolCategory?: string | null;
    language?: string | null;
    sourceTypes?: string[];
  };
}

function compactMetricCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(value);
}

function shortCarouselCategory(category: string): string {
  const lower = category.toLowerCase();
  if (lower.includes("established")) return "Established";
  if (lower.includes("emerging")) return "Emerging";
  if (lower.includes("new ai")) return "New AI";
  if (lower.includes("recently active")) return "Active";
  if (lower.includes("security")) return "Security";
  if (lower.includes("agent tools & integrations")) return "Agent tools";
  if (lower.includes("hugging face") && lower.includes("paper")) return "AI paper";
  if (lower.includes("hugging face")) return "HF Space";
  return category;
}

export function mapAppsToCarouselItems(apps: FrontPageAppHighlight[]): MappedCarouselItem[] {
  return apps.map((app) => {
    const velocityText =
      app.deltaStars !== null && app.deltaStars > 0
        ? `+${compactMetricCount(app.deltaStars)}`
        : null;
    const secondaryMetric =
      typeof app.likes === "number"
        ? `${compactMetricCount(app.likes)} likes`
        : typeof app.points === "number"
          ? `${compactMetricCount(app.points)} pts`
          : typeof app.stars === "number"
            ? `${compactMetricCount(app.stars)} stars`
            : null;
    const tone =
      app.surfaceLabel === "HF Space"
        ? "demo"
        : app.surfaceLabel === "SaaS / Web App"
          ? "established"
          : "new";
    return {
      key: app.liveUrl,
      title: app.name,
      description: app.description,
      externalUrl: app.liveUrl,
      externalLabel: "Try live",
      badge: app.surfaceLabel,
      tone,
      velocityText,
      secondaryMetric,
      metaText: app.category,
      iconProps: {
        iconUrl: app.iconUrl,
        toolCategory: app.category,
        sourceTypes: app.sourceTypes,
      },
    };
  });
}

export function mapReposToCarouselItems(repos: FrontPageRepoHighlight[]): MappedCarouselItem[] {
  return repos.map((repo) => {
    const velocityText =
      repo.deltaStars !== null && repo.deltaStars > 0
        ? `+${compactMetricCount(repo.deltaStars)}${
            repo.growthPercent !== null ? ` (${repo.growthPercent > 0 ? `+${repo.growthPercent}` : repo.growthPercent}%)` : ""
          }`
        : null;
    const secondaryMetric =
      typeof repo.stars === "number" ? `${compactMetricCount(repo.stars)} stars` : null;
    const metaParts = [
      typeof repo.stars === "number" ? `${compactMetricCount(repo.stars)} stars` : null,
      repo.language,
      repo.license,
    ].filter(Boolean);
    return {
      key: repo.url,
      title: repo.title,
      description: repo.description,
      externalUrl: repo.url,
      externalLabel: "GitHub",
      badge: shortCarouselCategory(repo.category),
      velocityText,
      secondaryMetric,
      metaText: metaParts.join(" · ") || null,
      iconProps: {
        category: repo.category,
        language: repo.language,
      },
    };
  });
}

function normalizeGithubKey(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.hostname.toLowerCase().replace(/^www\./, "") !== "github.com") return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    return `https://github.com/${parts[0].toLowerCase()}/${parts[1].replace(/\.git$/i, "").toLowerCase()}`;
  } catch {
    return null;
  }
}

function readObservedTrend(project: RadarProjectTrend): {
  delta: number;
  growthPercent: number | null;
} | null {
  if (project.change_7d?.stars) {
    const { start, delta } = project.change_7d.stars;
    return {
      delta,
      growthPercent: start >= 20 ? Number(((delta / start) * 100).toFixed(1)) : null,
    };
  }
  const numeric = project.observations.filter(
    (entry): entry is typeof entry & { stars: number } => typeof entry.stars === "number",
  );
  if (numeric.length < 2) return null;
  const first = numeric[0].stars;
  const latest = numeric[numeric.length - 1].stars;
  const delta = latest - first;
  return {
    delta,
    growthPercent: first >= 20 ? Number(((delta / first) * 100).toFixed(1)) : null,
  };
}

function buildTrendDeltaMap(
  trends?: RadarTrendsReport | null,
): Map<string, { delta: number; growthPercent: number | null }> {
  const map = new Map<string, { delta: number; growthPercent: number | null }>();
  for (const project of trends?.projects ?? []) {
    const key = normalizeGithubKey(project.url);
    if (!key) continue;
    const observed = readObservedTrend(project);
    if (observed) map.set(key, observed);
  }
  return map;
}

export const RISING_MAX_STARS = 25_000;

const PLACEHOLDER_DESCRIPTIONS = new Set([
  "no description provided.",
  "no description provided",
  "open-source ai repository.",
  "open-source ai repository",
]);

/** True when a card has a real description, not a collector placeholder. */
export function hasFrontPageDescription(value: string | null | undefined): boolean {
  const text = (value ?? "").trim();
  return text.length >= 12 && !PLACEHOLDER_DESCRIPTIONS.has(text.toLowerCase());
}

export function frontPageDescription(
  value: string | null | undefined,
  fallback: string,
): string {
  return hasFrontPageDescription(value) ? (value as string).trim() : fallback;
}

export function isRisingRepoCandidate(item: RadarItem): boolean {
  if (
    item.url.includes("huggingface.co/papers/") ||
    item.url.includes("news.ycombinator.com/")
  ) {
    return false;
  }
  const category = item.category.toLowerCase();
  if (category.includes("established")) return false;
  if (typeof item.stars === "number" && item.stars > RISING_MAX_STARS) return false;
  return true;
}

export function risingVelocityScore(
  stars: number | undefined,
  delta: number | null,
  growthPercent: number | null,
): number {
  if (typeof delta !== "number" || delta <= 0) return 0;
  if (typeof stars === "number" && stars > RISING_MAX_STARS) return 0;
  const pctBoost =
    typeof growthPercent === "number" && growthPercent > 0
      ? Math.min(growthPercent, 300) * 1.4
      : 0;
  const deltaBoost = Math.min(delta, 400) * 0.25;
  return pctBoost + deltaBoost;
}

function resolveAppSurfaceLabel(
  liveUrl: string,
  sourceTypes: string[],
): FrontPageAppHighlight["surfaceLabel"] {
  if (liveUrl.includes("huggingface.co/spaces/") || sourceTypes.includes("huggingface")) {
    return "HF Space";
  }
  if (sourceTypes.includes("product_hunt") || sourceTypes.includes("hacker_news")) {
    return "SaaS / Web App";
  }
  if (sourceTypes.includes("github")) return "Open-Source App";
  return "SaaS / Web App";
}

export function selectFrontPageHighlights(
  report: RadarReport | null,
  toolsReport: ToolDiscoveryReport | null,
  limit = 8,
): FrontPageHighlights {
  const deltaByGithub = buildTrendDeltaMap(report?.trends);
  const items = report?.items ?? [];

  const repoCandidates = items
    .filter((item) => isRisingRepoCandidate(item))
    .filter(
      (item) =>
        !isAccountResaleListing({
          title: item.title,
          description: item.description,
          url: item.url,
          homepage: item.homepage,
          topics: item.topics,
        }),
    )
    .map((item) => {
      const ghKey = normalizeGithubKey(item.url);
      const trend = ghKey ? deltaByGithub.get(ghKey) : undefined;
      const deltaStars = trend?.delta ?? null;
      const growthPercent = trend?.growthPercent ?? null;
      const isNewOrEmerging =
        item.category.includes("New AI") || item.category.includes("Emerging AI");
      return {
        item,
        deltaStars,
        growthPercent,
        // Cards without a real description rank below described peers.
        rankValue:
          (isNewOrEmerging ? 25 : 0) +
          risingVelocityScore(item.stars, deltaStars, growthPercent) +
          (item.breakout_score ?? item.score ?? 0) -
          (hasFrontPageDescription(item.readme_summary) ||
          hasFrontPageDescription(item.description)
            ? 0
            : 40),
      };
    })
    .sort((a, b) => {
      const hasGrowthA = a.deltaStars !== null && a.deltaStars > 0 ? 1 : 0;
      const hasGrowthB = b.deltaStars !== null && b.deltaStars > 0 ? 1 : 0;
      if (hasGrowthB !== hasGrowthA) return hasGrowthB - hasGrowthA;
      return b.rankValue - a.rankValue;
    });

  const trendingRepos: FrontPageRepoHighlight[] = repoCandidates.slice(0, limit).map(({ item, deltaStars, growthPercent }) => ({
    title: item.title,
    description: frontPageDescription(
      hasFrontPageDescription(item.readme_summary) ? item.readme_summary : item.description,
      `${item.agent_type || item.category} project on GitHub — open the repository to see what it does.`,
    ),
    url: item.url,
    category: item.agent_type || item.category,
    language: item.language && item.language !== "Not listed" ? item.language : undefined,
    license: item.license || undefined,
    stars: item.stars,
    deltaStars,
    growthPercent,
    breakoutScore: item.breakout_score ?? item.score ?? null,
  }));

  const appCandidates = (toolsReport?.items ?? [])
    .filter(
      (tool) =>
        !isAccountResaleListing({
          name: tool.name,
          description: tool.description,
          url: tool.url,
        }),
    )
    .map((tool) => {
      const ghKey = [tool.url, ...(tool.source_urls ?? [])]
        .map((entry) => normalizeGithubKey(entry))
        .find((entry): entry is string => Boolean(entry));
      const trend = ghKey ? deltaByGithub.get(ghKey) : undefined;
      const deltaStars = trend?.delta ?? null;
      const growthPercent = trend?.growthPercent ?? null;
      const sourceTypes = tool.discovery_sources.map((src) => src.type);
      const isMegaRepo = (tool.signals?.stars ?? 0) > RISING_MAX_STARS;
      const platformBoost =
        sourceTypes.includes("product_hunt")
          ? 900
          : sourceTypes.includes("hacker_news")
            ? 750
            : sourceTypes.includes("huggingface")
              ? 650
              : 0;
      const breakoutBoost =
        !isMegaRepo && deltaStars && deltaStars > 0
          ? 900 + risingVelocityScore(tool.signals?.stars, deltaStars, growthPercent)
          : 0;
      const sourceScore =
        platformBoost +
        breakoutBoost -
        (hasFrontPageDescription(tool.description) ? 0 : 150) +
        (tool.signals?.likes ?? 0) * 3 +
        (tool.signals?.points ?? 0) * 2 +
        Math.min(tool.signals?.stars ?? 0, RISING_MAX_STARS) * 0.005;

      return {
        tool,
        sourceTypes,
        deltaStars: isMegaRepo ? null : deltaStars,
        sourceScore,
      };
    })
    .sort((a, b) => b.sourceScore - a.sourceScore);

  const trendingApps: FrontPageAppHighlight[] = appCandidates
    .slice(0, limit)
    .map(({ tool, sourceTypes, deltaStars }) => ({
      name: tool.name,
      description: frontPageDescription(
        tool.description,
        `${tool.categories[0] ?? "AI"} app — open it to see what it does.`,
      ),
      liveUrl: tool.url,
      iconUrl: tool.icon_url,
      category: tool.categories[0] ?? "AI app",
      surfaceLabel: resolveAppSurfaceLabel(tool.url, sourceTypes),
      sourceTypes,
      stars: tool.signals?.stars,
      likes: tool.signals?.likes,
      points: tool.signals?.points,
      deltaStars,
    }));

  return {
    updatedDate: report?.date ?? toolsReport?.generated_at?.slice(0, 10) ?? null,
    totalRepos: report?.total ?? items.length,
    totalApps: toolsReport?.total ?? (toolsReport?.items?.length ?? 0),
    trackedTrends: report?.trends?.coverage.repositories_tracked ?? 0,
    trendingRepos,
    trendingApps,
    featuredRepo:
      repoCandidates[0]?.item ??
      [...(report?.top_discoveries ?? []), ...items].find(
        (item) =>
          !isAccountResaleListing({
            title: item.title,
            description: item.description,
            url: item.url,
            homepage: item.homepage,
            topics: item.topics,
          }),
      ) ??
      null,
  };
}

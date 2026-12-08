import type {
  DiscoveredTool,
  RadarItem,
  RadarReport,
  ToolDiscoveryReport,
  ToolDiscoverySourceType,
} from "../types/radar.ts";
import { getDiscoveredToolSlugMap } from "./project-slug.mjs";

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .split("/")
    .join("--")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{3,}/g, "--")
    .replace(/^-+|-+$/g, "");
}

function compactCount(value?: number): string | null {
  if (typeof value !== "number") return null;
  if (value < 1000) return String(value);
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: value >= 100000 ? 0 : 1,
  }).format(value);
}

function shortDate(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
  const parsed = new Date(isDateOnly ? `${trimmed}T00:00:00Z` : trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    ...(isDateOnly ? { timeZone: "UTC" } : {}),
  }).format(parsed);
}

function cleanText(text?: string | null): string {
  if (!text) return "";
  return text
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export type HeroShippedTab = "all" | "releases" | "launches";
export type HeroShippedKind = "release" | "launch";

export interface HeroShippedEntry {
  id: string;
  kind: HeroShippedKind;
  title: string;
  description: string;
  detailHref: string;
  externalUrl: string;
  badgeText: string;
  freshnessLabel: string;
  metricText: string | null;
  searchText: string;
  radarItem?: RadarItem;
  discoveredTool?: DiscoveredTool;
  sortTimestamp: number;
}

export interface HeroShippedFeed {
  all: HeroShippedEntry[];
  releases: HeroShippedEntry[];
  launches: HeroShippedEntry[];
  searchable: HeroShippedEntry[];
}

export interface FilteredHeroShippedResult {
  items: HeroShippedEntry[];
  totalMatched: number;
  isSearch: boolean;
}

const LAUNCH_BADGES: Record<ToolDiscoverySourceType, string> = {
  product_hunt: "Product Hunt",
  huggingface: "HF Space",
  hacker_news: "Show HN",
  github: "GitHub App",
  web: "Web App",
};

const SOURCE_PRIORITY: Record<ToolDiscoverySourceType, number> = {
  product_hunt: 4,
  huggingface: 3,
  web: 3,
  github: 2,
  hacker_news: 1,
};

function parseTimestamp(value?: string | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function normalizeIdentityUrl(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/\/+$/, "");
}

function collectToolIdentityKeys(tool: DiscoveredTool): string[] {
  return [tool.url, ...(tool.source_urls ?? [])]
    .filter(Boolean)
    .map(normalizeIdentityUrl);
}

function toDayScore(timestamp: number): number {
  if (!timestamp) return 0;
  return Math.floor(timestamp / 86_400_000);
}

function formatReleaseFreshness(ageDays?: number, publishedAt?: string | null): string {
  if (typeof ageDays === "number" && Number.isFinite(ageDays)) {
    if (ageDays <= 0) return "Today";
    if (ageDays === 1) return "1d ago";
    return `${ageDays}d ago`;
  }
  return shortDate(publishedAt) ?? "Recent";
}

function repoToHeroEntry(item: RadarItem, hasReleaseTag: boolean): HeroShippedEntry {
  const description = cleanText(
    item.description || item.readme_summary || "Open-source AI repository.",
  );
  const compactStars = compactCount(item.stars);
  const metricText = compactStars ? `${compactStars} stars` : item.category;
  const ageDays =
    typeof item.latest_release_age_days === "number"
      ? item.latest_release_age_days
      : 999;
  const freshnessLabel = hasReleaseTag
    ? formatReleaseFreshness(item.latest_release_age_days, item.latest_release_published_at)
    : shortDate(item.pushed_at ?? item.updated) ?? "Active";

  const timestamp = parseTimestamp(item.latest_release_published_at);

  return {
    id: `repo:${item.url}`,
    kind: "release",
    title: item.title,
    description,
    detailHref: `/tools/${toSlug(item.title)}`,
    externalUrl: item.url,
    badgeText:
      hasReleaseTag && item.latest_release_tag
        ? item.latest_release_tag
        : "Open source",
    freshnessLabel,
    metricText,
    searchText: [
      item.title,
      description,
      item.category,
      item.language,
      item.latest_release_tag,
      ...(item.topics ?? []),
      ...(item.tags ?? []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase(),
    radarItem: item,
    sortTimestamp: timestamp,
  };
}

function toolToHeroEntry(tool: DiscoveredTool, detailSlug: string): HeroShippedEntry {
  const primarySource = tool.discovery_sources[0]?.type ?? "github";
  const badgeText = LAUNCH_BADGES[primarySource] ?? "Live tool";
  const publishedAt = tool.published_at ?? null;

  const likes = compactCount(tool.signals?.likes);
  const stars = compactCount(tool.signals?.stars);
  const points = compactCount(tool.signals?.points);
  const metricText = likes
    ? `${likes} likes`
    : stars
      ? `${stars} stars`
      : points
        ? `${points} pts`
        : tool.categories[0] ?? "Live tool";

  const description = cleanText(tool.description || "Verified AI tool.");

  return {
    id: `tool:${tool.url}`,
    kind: "launch",
    title: cleanText(tool.name),
    description,
    detailHref: `/tools/discovered/${detailSlug}`,
    externalUrl: tool.url,
    badgeText,
    freshnessLabel: shortDate(publishedAt) ?? "Recent",
    metricText,
    searchText: [
      tool.name,
      description,
      badgeText,
      ...tool.categories,
      ...(tool.signals?.topics ?? []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase(),
    discoveredTool: tool,
    sortTimestamp: parseTimestamp(tool.published_at),
  };
}

function interleaveEntries(
  releases: HeroShippedEntry[],
  launches: HeroShippedEntry[],
): HeroShippedEntry[] {
  const mixed: HeroShippedEntry[] = [];
  const max = Math.max(releases.length, launches.length);
  for (let i = 0; i < max; i += 1) {
    if (i < releases.length) mixed.push(releases[i]);
    if (i < launches.length) mixed.push(launches[i]);
  }
  return mixed;
}

/**
 * Builds the Just Shipped hero lists (tagged repo releases, newly launched apps,
 * interleaved feed, and full cross-catalog searchable index).
 */
export function buildHeroShippedFeed(
  report: RadarReport | null,
  toolsReport: ToolDiscoveryReport | null,
): HeroShippedFeed {
  const radarItems = report?.items ?? [];

  const releaseItems = radarItems
    .filter(
      (item) =>
        Boolean(item.latest_release_tag?.trim()) &&
        !item.url.includes("huggingface.co/papers/"),
    )
    .sort((a, b) => {
      const ageA = a.latest_release_age_days ?? 999;
      const ageB = b.latest_release_age_days ?? 999;
      if (ageA !== ageB) return ageA - ageB;
      return (b.stars ?? 0) - (a.stars ?? 0);
    });

  const releases = releaseItems.map((item) => repoToHeroEntry(item, true));

  const launchTools = [...(toolsReport?.items ?? [])].sort((a, b) => {
    const timeA = parseTimestamp(
      a.published_at ?? a.repository_created_at ?? a.signals?.updated_at,
    );
    const timeB = parseTimestamp(
      b.published_at ?? b.repository_created_at ?? b.signals?.updated_at,
    );
    const dayA = toDayScore(timeA);
    const dayB = toDayScore(timeB);
    if (dayB !== dayA) return dayB - dayA;
    const prioA = SOURCE_PRIORITY[a.discovery_sources[0]?.type ?? "github"] ?? 0;
    const prioB = SOURCE_PRIORITY[b.discovery_sources[0]?.type ?? "github"] ?? 0;
    if (prioB !== prioA) return prioB - prioA;
    if (timeB !== timeA) return timeB - timeA;
    return (
      (b.signals?.likes ?? 0) +
      (b.signals?.points ?? 0) +
      (b.signals?.stars ?? 0) -
      ((a.signals?.likes ?? 0) + (a.signals?.points ?? 0) + (a.signals?.stars ?? 0))
    );
  });

  const toolSlugs = getDiscoveredToolSlugMap(toolsReport?.items ?? []);
  const launches = launchTools.map((tool) =>
    toolToHeroEntry(tool, toolSlugs.get(tool.url) ?? toSlug(tool.name)),
  );
  const releaseKeys = new Set(releases.map((entry) => normalizeIdentityUrl(entry.externalUrl)));
  const distinctLaunches = launches.filter((entry) => {
    if (!entry.discoveredTool) return true;
    return !collectToolIdentityKeys(entry.discoveredTool).some((key) =>
      releaseKeys.has(key),
    );
  });
  const all = interleaveEntries(releases, distinctLaunches);

  const seenUrls = new Set<string>();
  const searchable: HeroShippedEntry[] = [];

  for (const entry of releases) {
    seenUrls.add(entry.externalUrl.toLowerCase());
    searchable.push(entry);
  }
  for (const entry of launches) {
    const key = entry.externalUrl.toLowerCase();
    if (!seenUrls.has(key)) {
      seenUrls.add(key);
      searchable.push(entry);
    }
  }
  for (const item of radarItems) {
    if (item.url.includes("huggingface.co/papers/")) continue;
    const key = item.url.toLowerCase();
    if (seenUrls.has(key)) continue;
    seenUrls.add(key);
    searchable.push(repoToHeroEntry(item, Boolean(item.latest_release_tag?.trim())));
  }

  return { all, releases, launches, searchable };
}

/**
 * Filters Just Shipped entries by active tab or searches across every tracked repo & app.
 */
export function filterHeroShippedEntries(
  feed: HeroShippedFeed,
  options: { tab: HeroShippedTab; query: string; limit?: number },
): FilteredHeroShippedResult {
  const limit = options.limit ?? 5;
  const trimmed = options.query.trim().toLowerCase();

  if (!trimmed) {
    const source =
      options.tab === "releases"
        ? feed.releases
        : options.tab === "launches"
          ? feed.launches
          : feed.all;
    return {
      items: source.slice(0, limit),
      totalMatched: source.length,
      isSearch: false,
    };
  }

  const terms = trimmed.split(/\s+/).filter(Boolean);
  const matches = feed.searchable
    .filter((entry) => terms.every((term) => entry.searchText.includes(term)))
    .sort((a, b) => {
      const aTitle = a.title.toLowerCase();
      const bTitle = b.title.toLowerCase();
      const aExact = aTitle === trimmed ? 2 : aTitle.includes(trimmed) ? 1 : 0;
      const bExact = bTitle === trimmed ? 2 : bTitle.includes(trimmed) ? 1 : 0;
      if (bExact !== aExact) return bExact - aExact;
      return b.sortTimestamp - a.sortTimestamp;
    });

  return {
    items: matches.slice(0, limit),
    totalMatched: matches.length,
    isSearch: true,
  };
}

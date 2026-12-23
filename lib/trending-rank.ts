import { isAccountResaleListing } from "./trust-filter.ts";

/**
 * Trending leaderboard ranking rules (Trust Pack):
 *
 * 1. Account-resale listings never rank (see lib/trust-filter.ts).
 * 2. Duplicates of the same product are merged, keeping the strongest
 *    entry. Two entries are the same product when their normalized URL is
 *    identical, or when normalized title AND URL slug basename match
 *    (e.g. the same Hugging Face Space name re-uploaded by two owners), or
 *    when normalized title matches on the same host.
 * 3. Minimum signal for the top spots: an entry is "qualified" only with a
 *    real absolute gain and a non-trivial total —
 *      likes/points: delta >= 10 and end >= 25
 *      stars:        delta >= 25 and end >= 100
 *      downloads:    delta >= 1000 and end >= 10000
 *    Qualified entries always rank above unqualified ones, so a tiny-base
 *    percentage jump (e.g. 3 -> 9 likes) can never take #1 while any
 *    qualified entry exists. Unqualified entries still list below them so
 *    genuinely new small projects remain discoverable.
 * 4. Within a tier, relative-growth boards (apps) use a blended score,
 *    dailyRate / (start + 50), so percentage growth still matters but a
 *    near-zero base no longer dominates; other boards use daily rate.
 */

export type TrendingMetric = "stars" | "likes" | "points" | "downloads";

export interface TrendingRankChange {
  start: number;
  end: number;
  delta: number;
  elapsedDays: number;
}

export interface TrendingRankEntry {
  title: string;
  description?: string;
  externalUrl?: string;
  href?: string;
  metric?: TrendingMetric;
  change: TrendingRankChange;
}

export const TRENDING_MIN_SIGNAL: Record<TrendingMetric, { minDelta: number; minEnd: number }> = {
  likes: { minDelta: 10, minEnd: 25 },
  points: { minDelta: 10, minEnd: 25 },
  stars: { minDelta: 25, minEnd: 100 },
  downloads: { minDelta: 1000, minEnd: 10000 },
};

/** Smoothing constant for the blended relative-growth score. */
export const TRENDING_RELATIVE_BASE_SMOOTHING = 50;

export function isQualifiedTrendingEntry(entry: TrendingRankEntry): boolean {
  const floor = TRENDING_MIN_SIGNAL[entry.metric ?? "likes"];
  return entry.change.delta >= floor.minDelta && entry.change.end >= floor.minEnd;
}

export function trendingEntryScore(entry: TrendingRankEntry, relativeGrowth: boolean): number {
  const elapsed = Math.max(1, entry.change.elapsedDays);
  const dailyRate = entry.change.delta / elapsed;
  if (!relativeGrowth) return dailyRate;
  return dailyRate / (Math.max(0, entry.change.start) + TRENDING_RELATIVE_BASE_SMOOTHING);
}

export function normalizeTrendTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function urlParts(entry: TrendingRankEntry): { host: string; path: string; slug: string } | null {
  const raw = entry.externalUrl ?? entry.href;
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const path = parsed.pathname.replace(/\/+$/, "").toLowerCase();
    const segments = path.split("/").filter(Boolean);
    return {
      host: parsed.hostname.toLowerCase().replace(/^www\./, ""),
      path,
      slug: segments.length > 0 ? segments[segments.length - 1].replace(/\.git$/, "") : "",
    };
  } catch {
    return null;
  }
}

function isSameProduct(a: TrendingRankEntry, b: TrendingRankEntry): boolean {
  const aUrl = urlParts(a);
  const bUrl = urlParts(b);
  if (aUrl && bUrl && aUrl.host === bUrl.host && aUrl.path === bUrl.path && aUrl.path !== "") {
    return true;
  }
  const aTitle = normalizeTrendTitle(a.title);
  const bTitle = normalizeTrendTitle(b.title);
  if (!aTitle || aTitle !== bTitle) return false;
  if (aUrl && bUrl) {
    if (aUrl.slug && aUrl.slug === bUrl.slug) return true;
    if (aUrl.host === bUrl.host) return true;
    return false;
  }
  // No URL evidence either way: identical normalized titles are treated as
  // the same product on a top-10 leaderboard.
  return true;
}

function compareEntries(
  a: TrendingRankEntry,
  b: TrendingRankEntry,
  relativeGrowth: boolean,
): number {
  const qualifiedDiff = Number(isQualifiedTrendingEntry(b)) - Number(isQualifiedTrendingEntry(a));
  if (qualifiedDiff !== 0) return qualifiedDiff;
  const scoreDiff = trendingEntryScore(b, relativeGrowth) - trendingEntryScore(a, relativeGrowth);
  if (scoreDiff !== 0) return scoreDiff;
  const dailyDiff =
    b.change.delta / Math.max(1, b.change.elapsedDays) -
    a.change.delta / Math.max(1, a.change.elapsedDays);
  if (dailyDiff !== 0) return dailyDiff;
  if (b.change.delta !== a.change.delta) return b.change.delta - a.change.delta;
  if (b.change.end !== a.change.end) return b.change.end - a.change.end;
  return a.title.localeCompare(b.title);
}

/** Merge duplicate products, keeping the strongest entry of each group. */
export function dedupeTrendingEntries<T extends TrendingRankEntry>(
  entries: readonly T[],
  relativeGrowth = false,
): T[] {
  const groups: T[][] = [];
  for (const entry of entries) {
    const group = groups.find((candidate) =>
      candidate.some((member) => isSameProduct(member, entry)),
    );
    if (group) group.push(entry);
    else groups.push([entry]);
  }
  return groups.map(
    (group) => [...group].sort((a, b) => compareEntries(a, b, relativeGrowth))[0],
  );
}

/**
 * Full leaderboard pipeline: drop resale listings and non-positive growth,
 * merge duplicates, then rank qualified entries above unqualified ones.
 */
export function rankTrendingEntries<T extends TrendingRankEntry>(
  entries: readonly T[],
  options: { relativeGrowth?: boolean; limit?: number } = {},
): T[] {
  const relativeGrowth = options.relativeGrowth ?? false;
  const limit = options.limit ?? 10;
  const eligible = entries.filter(
    (entry) =>
      entry.change.delta > 0 &&
      !isAccountResaleListing({
        title: entry.title,
        description: entry.description,
        url: entry.externalUrl ?? entry.href,
      }),
  );
  return dedupeTrendingEntries(eligible, relativeGrowth)
    .sort((a, b) => compareEntries(a, b, relativeGrowth))
    .slice(0, limit);
}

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
 * 5. Anomalous star growth is dampened (Trust Pack 2): stars can be
 *    bought, so a large star jump with almost no fork corroboration —
 *    few new forks and a tiny fork-to-star ratio while the total at
 *    least grows by half — counts at a fraction of its face value for
 *    ranking. Legit viral repos gain forks alongside stars (real data:
 *    fork gains are typically 2-15% of star gains), so they are
 *    unaffected. Nothing is labelled or accused in the UI; only the
 *    ranking score changes. Missing fork data never dampens.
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
  /**
   * Corroborating fork movement over the same window (stars board only).
   * Omit when fork data is unavailable — absence never dampens ranking.
   */
  corroboration?: { forksDelta: number; forksEnd: number };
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

/**
 * Fraction of a star gain that counts for ranking after anomalous-growth
 * dampening. 1 = full value. Only large, fast, uncorroborated gains are
 * dampened; see rule 5 in the header. Thresholds are deliberately
 * conservative against real collector data (legit fork gains run
 * 2-15% of star gains; fork totals run 3-25% of star totals).
 */
export function growthAnomalyFactor(entry: TrendingRankEntry): number {
  if ((entry.metric ?? "likes") !== "stars") return 1;
  const { start, end, delta } = entry.change;
  const forks = entry.corroboration;
  if (!forks || delta < 100 || end <= 0) return 1;
  const growthRatio = delta / Math.max(1, start);
  const forkDeltaRatio = forks.forksDelta / delta;
  const forkRatio = forks.forksEnd / end;
  if (growthRatio >= 1 && forkDeltaRatio < 0.005 && forkRatio < 0.01) return 0.2;
  if (growthRatio >= 0.5 && forkDeltaRatio < 0.01 && forkRatio < 0.02) return 0.5;
  return 1;
}

/** Star gain as counted for ranking (raw gain for other metrics). */
export function effectiveTrendingDelta(entry: TrendingRankEntry): number {
  return entry.change.delta * growthAnomalyFactor(entry);
}

export function trendingEntryScore(entry: TrendingRankEntry, relativeGrowth: boolean): number {
  const elapsed = Math.max(1, entry.change.elapsedDays);
  const dailyRate = effectiveTrendingDelta(entry) / elapsed;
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
    effectiveTrendingDelta(b) / Math.max(1, b.change.elapsedDays) -
    effectiveTrendingDelta(a) / Math.max(1, a.change.elapsedDays);
  if (dailyDiff !== 0) return dailyDiff;
  const effectiveDiff = effectiveTrendingDelta(b) - effectiveTrendingDelta(a);
  if (effectiveDiff !== 0) return effectiveDiff;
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

import type { DemoTrendRecord, RadarProjectTrend, RadarTrendsReport } from "@/types/radar";

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en").format(value);
}

function formatDateLabel(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return value;
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
  const parsed = new Date(isDateOnly ? `${trimmed}T00:00:00Z` : trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(isDateOnly ? { timeZone: "UTC" } : {}),
  }).format(parsed);
}

export function canonicalGithubUrl(value: string): string | null {
  try {
    const parsed = new URL(value.trim());
    if (parsed.hostname.toLowerCase().replace(/^www\./, "") !== "github.com") return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length !== 2) return null;
    const repo = parts[1].replace(/\.git$/i, "");
    if (!parts[0] || !repo) return null;
    return `https://github.com/${parts[0].toLowerCase()}/${repo.toLowerCase()}`;
  } catch {
    return null;
  }
}

export function findProjectTrend(
  trends: RadarTrendsReport | null | undefined,
  url: string,
): RadarProjectTrend | null {
  if (!trends) return null;
  const key = canonicalGithubUrl(url);
  if (!key) return null;
  return trends.projects.find((entry) => canonicalGithubUrl(entry.url) === key) ?? null;
}

export interface ObservedStarChange {
  delta: number;
  elapsedDays: number;
  fromDate: string;
  toDate: string;
  isSevenDayWindow: boolean;
}

export interface RisingTrendEntry {
  project: RadarProjectTrend;
  change: ObservedStarChange;
}

export interface RisingLeaderboardResult {
  windowMode: "7d" | "observed";
  entries: RisingTrendEntry[];
}

export interface TrendLinkTarget {
  href: string;
  external: boolean;
}

export type TrendDirection = "all" | "gaining" | "declining";
export type TrendSort = "observed" | "growth" | "stars" | "name";
export const MIN_GROWTH_BASE_STARS = 20;

export interface TrendSummary {
  text: string;
  tone: "positive" | "negative" | "neutral" | "pending";
  detail: string | null;
}

function formatSignedDelta(delta: number, noun: string): string {
  const formatted = formatNumber(Math.abs(delta));
  if (delta > 0) return `+${formatted} ${noun}`;
  if (delta < 0) return `-${formatted} ${noun}`;
  return `No ${noun.replace(/s$/, "")} change`;
}

function elapsedDaysBetween(fromDate: string, toDate: string): number {
  const start = Date.parse(`${fromDate}T00:00:00Z`);
  const end = Date.parse(`${toDate}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(0, Math.round((end - start) / 86_400_000));
}

export function latestStarCount(project: RadarProjectTrend): number | null {
  for (let i = project.observations.length - 1; i >= 0; i -= 1) {
    const stars = project.observations[i]?.stars;
    if (typeof stars === "number") return stars;
  }
  return null;
}

/**
 * Returns the latest verified 7-day-or-longer star delta when available, or
 * falls back to comparing the earliest and latest numeric star observations.
 */
export function getObservedStarChange(project: RadarProjectTrend): ObservedStarChange | null {
  const change7d = project.change_7d;
  if (change7d?.stars) {
    return {
      delta: change7d.stars.delta,
      elapsedDays: change7d.elapsed_days,
      fromDate: change7d.from_date,
      toDate: change7d.to_date,
      isSevenDayWindow: true,
    };
  }

  const starObservations = project.observations.filter(
    (entry): entry is typeof entry & { stars: number } => typeof entry.stars === "number",
  );
  if (starObservations.length < 2) return null;

  const first = starObservations[0];
  const latest = starObservations[starObservations.length - 1];
  return {
    delta: latest.stars - first.stars,
    elapsedDays: elapsedDaysBetween(first.date, latest.date),
    fromDate: first.date,
    toDate: latest.date,
    isSevenDayWindow: false,
  };
}

export function getObservedGrowthPercent(project: RadarProjectTrend): number | null {
  if (project.change_7d?.stars) {
    const { start, delta } = project.change_7d.stars;
    if (start < MIN_GROWTH_BASE_STARS) return null;
    return Number(((delta / start) * 100).toFixed(1));
  }

  const starObservations = project.observations.filter(
    (entry): entry is typeof entry & { stars: number } => typeof entry.stars === "number",
  );
  if (starObservations.length < 2) return null;
  const first = starObservations[0];
  const latest = starObservations[starObservations.length - 1];
  if (first.stars < MIN_GROWTH_BASE_STARS) return null;
  return Number((((latest.stars - first.stars) / first.stars) * 100).toFixed(1));
}

export function latestLikeCount(demo: DemoTrendRecord): number | null {
  for (let i = demo.observations.length - 1; i >= 0; i -= 1) {
    const likes = demo.observations[i]?.likes;
    if (typeof likes === "number") return likes;
  }
  return null;
}

export function getObservedLikeChange(demo: DemoTrendRecord): ObservedStarChange | null {
  const change7d = demo.change_7d;
  if (change7d?.likes) {
    return {
      delta: change7d.likes.delta,
      elapsedDays: change7d.elapsed_days,
      fromDate: change7d.from_date,
      toDate: change7d.to_date,
      isSevenDayWindow: true,
    };
  }

  const likeObs = demo.observations.filter(
    (entry): entry is typeof entry & { likes: number } => typeof entry.likes === "number",
  );
  if (likeObs.length < 2) return null;

  const first = likeObs[0];
  const latest = likeObs[likeObs.length - 1];
  return {
    delta: latest.likes - first.likes,
    elapsedDays: elapsedDaysBetween(first.date, latest.date),
    fromDate: first.date,
    toDate: latest.date,
    isSevenDayWindow: false,
  };
}

/**
 * Ranks rising repositories on an apples-to-apples window: once any repository
 * has a positive 7d+ change, only 7d+ candidates are ranked on the leaderboard;
 * beforehand, positive shorter-span observations are ranked.
 */
export function getRisingTrendEntries(
  projects: RadarProjectTrend[],
  limit = 8,
): RisingLeaderboardResult {
  const withPositiveChange = projects
    .map((project) => ({ project, change: getObservedStarChange(project) }))
    .filter(
      (entry): entry is RisingTrendEntry =>
        entry.change !== null && entry.change.delta > 0,
    );

  const sevenDayEntries = withPositiveChange.filter((entry) => entry.change.isSevenDayWindow);
  const windowMode: "7d" | "observed" = sevenDayEntries.length > 0 ? "7d" : "observed";
  const pool = windowMode === "7d" ? sevenDayEntries : withPositiveChange;

  const entries = [...pool]
    .sort((a, b) => {
      if (b.change.delta !== a.change.delta) return b.change.delta - a.change.delta;
      return (latestStarCount(b.project) ?? -1) - (latestStarCount(a.project) ?? -1);
    })
    .slice(0, limit);

  return { windowMode, entries };
}

export function resolveTrendDestination(url: string): TrendLinkTarget {
  return { href: url, external: true };
}

export function filterAndSortTrends(
  projects: RadarProjectTrend[],
  options: {
    query: string;
    direction: TrendDirection;
    sort: TrendSort;
    language?: string;
    category?: string;
    metaByUrl?: Record<string, { category?: string; language?: string }>;
  },
): RadarProjectTrend[] {
  const q = options.query.trim().toLowerCase();

  const filtered = projects.filter((project) => {
    if (q) {
      const matchesName =
        project.title.toLowerCase().includes(q) || project.url.toLowerCase().includes(q);
      if (!matchesName) return false;
    }

    if (options.language && options.language !== "all") {
      const key = canonicalGithubUrl(project.url) ?? project.url;
      if (options.metaByUrl?.[key]?.language !== options.language) return false;
    }

    if (options.category && options.category !== "all") {
      const key = canonicalGithubUrl(project.url) ?? project.url;
      if (options.metaByUrl?.[key]?.category !== options.category) return false;
    }

    if (options.direction === "all") return true;
    const change = getObservedStarChange(project);
    if (!change) return false;
    return options.direction === "gaining" ? change.delta > 0 : change.delta < 0;
  });

  return [...filtered].sort((a, b) => {
    if (options.sort === "name") {
      return a.title.localeCompare(b.title);
    }
    if (options.sort === "stars") {
      const diff = (latestStarCount(b) ?? -1) - (latestStarCount(a) ?? -1);
      return diff !== 0 ? diff : a.title.localeCompare(b.title);
    }
    if (options.sort === "growth") {
      const growthA = getObservedGrowthPercent(a) ?? Number.NEGATIVE_INFINITY;
      const growthB = getObservedGrowthPercent(b) ?? Number.NEGATIVE_INFINITY;
      if (growthB !== growthA) return growthB - growthA;
      const changeA = getObservedStarChange(a)?.delta ?? Number.NEGATIVE_INFINITY;
      const changeB = getObservedStarChange(b)?.delta ?? Number.NEGATIVE_INFINITY;
      if (changeB !== changeA) return changeB - changeA;
      return (latestStarCount(b) ?? -1) - (latestStarCount(a) ?? -1);
    }
    const changeA = getObservedStarChange(a)?.delta ?? Number.NEGATIVE_INFINITY;
    const changeB = getObservedStarChange(b)?.delta ?? Number.NEGATIVE_INFINITY;
    if (changeB !== changeA) return changeB - changeA;
    const starsDiff = (latestStarCount(b) ?? -1) - (latestStarCount(a) ?? -1);
    return starsDiff !== 0 ? starsDiff : a.title.localeCompare(b.title);
  });
}

export function formatTrendSummary(project: RadarProjectTrend | null): TrendSummary {
  if (!project || project.observations.length === 0) {
    return {
      text: "Not tracked in history yet",
      tone: "pending",
      detail: null,
    };
  }

  const observed = getObservedStarChange(project);
  if (observed) {
    const fromLabel = formatDateLabel(observed.fromDate);
    if (observed.isSevenDayWindow) {
      return {
        text: `${formatSignedDelta(observed.delta, "stars")} (${observed.elapsedDays}d)`,
        tone: observed.delta > 0 ? "positive" : observed.delta < 0 ? "negative" : "neutral",
        detail: `Measured from ${fromLabel}`,
      };
    }

    const spanLabel = observed.elapsedDays === 1 ? "1d observed" : `${observed.elapsedDays}d observed`;
    return {
      text: `${formatSignedDelta(observed.delta, "stars")} (${spanLabel})`,
      tone: observed.delta > 0 ? "positive" : observed.delta < 0 ? "negative" : "neutral",
      detail: `Since ${fromLabel} · building 7d baseline`,
    };
  }

  const firstDate = formatDateLabel(project.first_observed);
  return {
    text: "Baseline recorded (1 snapshot)",
    tone: "pending",
    detail: `First seen ${firstDate} · needs 2+ days for change`,
  };
}

/** Converts numeric trend observations into normalized SVG polyline points. */
export function buildTrendSparklinePoints(
  values: readonly number[],
  width = 84,
  height = 24,
): string | null {
  const finite = values.filter((value) => typeof value === "number" && Number.isFinite(value));
  if (finite.length < 2) return null;

  const padX = 2;
  const padY = 3;
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const span = max - min;
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padY * 2);

  return finite
    .map((value, index) => {
      const x = padX + (index / (finite.length - 1)) * innerW;
      const y = span === 0 ? height / 2 : height - padY - ((value - min) / span) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

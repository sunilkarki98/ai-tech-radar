import { formatCompactCount } from "./format.ts";

export type TrendFormatCategory = "apps" | "repos" | "models";
export type TrendFormatPeriod = "day" | "week" | "month";

/**
 * Trending opens on Week: Day is the emptiest view (it needs consecutive
 * daily snapshots), so it is only shown when explicitly requested, e.g.
 * /trending?period=day. Missing or invalid values fall back to Week.
 */
export const DEFAULT_TREND_PERIOD: TrendFormatPeriod = "week";

export function resolveTrendPeriod(value: unknown): TrendFormatPeriod {
  return value === "day" || value === "week" || value === "month"
    ? value
    : DEFAULT_TREND_PERIOD;
}

export interface TrendRangeChange {
  start: number;
  end: number;
  delta: number;
}

export interface TrendRangePair {
  start: string;
  end: string;
  distinct: boolean;
}

export interface ParsedSourceAttribution {
  sourceName: string;
  sourceDetail: string | null;
  sourceUrl: string | null;
  asOf: string | null;
}

const CATEGORY_NOUNS: Record<TrendFormatCategory, string> = {
  apps: "apps",
  repos: "repositories",
  models: "AI models",
};

function formatCompactWithPrecision(value: number, maximumFractionDigits: number): string {
  if (!Number.isFinite(value)) return String(value);
  if (Math.abs(value) < 1000) {
    return new Intl.NumberFormat("en", { maximumFractionDigits }).format(value);
  }
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits,
  }).format(value);
}

export function formatTrendDailyRate(change: { delta: number; elapsedDays: number }): string {
  const rate = change.elapsedDays > 0 ? change.delta / change.elapsedDays : 0;
  return new Intl.NumberFormat("en", rate >= 1000
    ? { notation: "compact", maximumFractionDigits: 1 }
    : { maximumFractionDigits: 1 }).format(rate);
}

export function formatTrendRangePair(start: number, end: number): TrendRangePair {
  for (const maximumFractionDigits of [2, 3]) {
    const startLabel = formatCompactWithPrecision(start, maximumFractionDigits);
    const endLabel = formatCompactWithPrecision(end, maximumFractionDigits);
    if (startLabel !== endLabel) {
      return { start: startLabel, end: endLabel, distinct: true };
    }
  }

  const startLabel = formatCompactWithPrecision(start, 3);
  const endLabel = formatCompactWithPrecision(end, 3);
  return {
    start: startLabel,
    end: endLabel,
    distinct: startLabel !== endLabel,
  };
}

export function formatTrendRange(change: TrendRangeChange, metric: string): string {
  if (change.delta === 0) return `${formatCompactWithPrecision(change.end, 2)} ${metric}`;

  const pair = formatTrendRangePair(change.start, change.end);
  if (pair.distinct) return `${pair.start} → ${pair.end} ${metric}`;

  const sign = change.delta > 0 ? "+" : "-";
  const delta = formatCompactCount(Math.abs(change.delta)) ?? String(Math.abs(change.delta));
  return `${sign}${delta} ${metric}`;
}

export function parseSourceAttribution(raw?: string | null): ParsedSourceAttribution | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const withoutPrefix = trimmed.replace(/^Source:\s*/i, "");
  const asOfMatch = /,\s*as of\s+/i.exec(withoutPrefix);
  const sourceSegment = (asOfMatch ? withoutPrefix.slice(0, asOfMatch.index) : withoutPrefix)
    .replace(/\.\s*$/, "")
    .trim();
  const asOf = asOfMatch
    ? withoutPrefix.slice(asOfMatch.index + asOfMatch[0].length).replace(/\.\s*$/, "").trim() || null
    : null;

  if (!sourceSegment) return null;

  const detailMatch = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(sourceSegment);
  const sourceName = (detailMatch ? detailMatch[1] : sourceSegment).trim();
  const sourceDetail = detailMatch ? detailMatch[2].trim() : null;

  let sourceUrl: string | null = null;
  if (sourceDetail) {
    const candidate = /^https?:\/\//i.test(sourceDetail) ? sourceDetail : `https://${sourceDetail}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        sourceUrl = parsed.toString().replace(/\/$/, "");
      }
    } catch {
      sourceUrl = null;
    }
  }

  return {
    sourceName: sourceName || "OpenRouter",
    sourceDetail,
    sourceUrl,
    asOf,
  };
}

export function formatTrendCoverage(input: {
  category: TrendFormatCategory;
  freshWindowCount: number;
  trackedCount: number;
  period: TrendFormatPeriod;
  available: boolean;
}): string {
  if (!input.available) return "Comparison coverage is unavailable.";
  return `${input.freshWindowCount} of ${input.trackedCount} tracked ${CATEGORY_NOUNS[input.category]} have a current ${input.period} comparison.`;
}

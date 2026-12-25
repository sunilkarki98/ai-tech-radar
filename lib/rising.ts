/**
 * Recent-growth ("rising") signals from the daily collector's trend
 * history. Every number here is an observed delta between two dated
 * snapshots — never estimated. When no positive delta is observed for
 * an entity, it simply has no rising signal and no "+X" is shown.
 */

export type RisingMetric = "stars" | "downloads" | "likes" | "points";

export interface RisingSignal {
  metric: RisingMetric;
  /** Observed gain over the window. Always > 0 when present. */
  delta: number;
  /** Days between the two snapshots the delta was measured over. */
  elapsedDays: number;
  fromDate: string;
  toDate: string;
}

interface MetricChange {
  delta: number;
}

interface TrendWindow {
  from_date: string;
  to_date: string;
  elapsed_days: number;
}

function elapsedDaysBetween(fromDate: string, toDate: string): number {
  const start = Date.parse(`${fromDate}T00:00:00Z`);
  const end = Date.parse(`${toDate}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(0, Math.round((end - start) / 86_400_000));
}

/**
 * Rising signal for one tracked record: prefer the collector's 7-day
 * window; otherwise compare earliest vs latest numeric observations
 * when they span at least 2 days. Returns null unless the observed
 * delta is positive — declining/flat entities get no rising label.
 */
export function risingFromTrend(
  record: {
    observations?: ReadonlyArray<{ date: string }>;
    change_7d?: TrendWindow | null;
  },
  metric: RisingMetric,
): RisingSignal | null {
  const window = record.change_7d;
  const windowChange = (window as Record<string, unknown> | null | undefined)?.[metric] as MetricChange | null | undefined;
  if (window && windowChange && typeof windowChange.delta === "number") {
    if (windowChange.delta <= 0) return null;
    return {
      metric,
      delta: windowChange.delta,
      elapsedDays: window.elapsed_days,
      fromDate: window.from_date,
      toDate: window.to_date,
    };
  }

  const numeric = (record.observations ?? []).filter(
    (entry): entry is { date: string } & Record<string, number> =>
      typeof (entry as Record<string, unknown>)[metric] === "number",
  );
  if (numeric.length < 2) return null;
  const first = numeric[0];
  const latest = numeric[numeric.length - 1];
  const elapsedDays = elapsedDaysBetween(first.date, latest.date);
  const delta = latest[metric] - first[metric];
  if (elapsedDays < 2 || delta <= 0) return null;
  return { metric, delta, elapsedDays, fromDate: first.date, toDate: latest.date };
}

/**
 * Cross-metric ranking weight. Star gains are the scarcest signal;
 * download deltas run orders of magnitude larger, so they are scaled
 * down. Log scale keeps a +100k giant from burying every newcomer
 * while still requiring real traction to win.
 */
const METRIC_WEIGHT: Record<RisingMetric, number> = {
  stars: 1.8,
  likes: 1.5,
  points: 1.5,
  downloads: 0.9,
};

export function risingScore(signal: RisingSignal | undefined | null): number {
  if (!signal || signal.delta <= 0) return 0;
  // Normalize to a 7-day rate so a longer observed window does not win
  // just for spanning more days. The displayed delta stays the raw
  // observed number with its real window label.
  const weeklyRate = (signal.delta * 7) / Math.max(1, signal.elapsedDays);
  return Math.log10(weeklyRate + 1) * METRIC_WEIGHT[signal.metric];
}

function formatDelta(delta: number): string {
  return new Intl.NumberFormat("en").format(delta);
}

/**
 * Honest window wording: "this week" only when the measured window
 * really is about a week (7–8 days, allowing a missed collector day);
 * longer/shorter windows say their actual length.
 */
export function risingWindowLabel(signal: RisingSignal): string {
  if (signal.elapsedDays >= 6 && signal.elapsedDays <= 8) return "this week";
  return `in last ${signal.elapsedDays}d`;
}

/** e.g. "🔥 Rising this week +1,240 stars" */
export function risingLabel(signal: RisingSignal): string {
  return `🔥 Rising ${risingWindowLabel(signal)} +${formatDelta(signal.delta)} ${signal.metric}`;
}

/** Highest rising-score entity, or null when nothing is rising. */
export function topRising<T extends { rising?: RisingSignal }>(
  entities: readonly T[],
): T | null {
  let best: T | null = null;
  let bestScore = 0;
  for (const entity of entities) {
    const score = risingScore(entity.rising);
    if (score > bestScore) {
      best = entity;
      bestScore = score;
    }
  }
  return best;
}

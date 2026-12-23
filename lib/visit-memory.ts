/**
 * Browser-local visit memory for the "Since your last visit" homepage
 * section. No account, no server storage: one localStorage key holding
 * the last two visit times and recently seen profile slugs.
 *
 * Pure functions only — storage access lives in the client component so
 * this module is unit-testable in Node and safe to import anywhere.
 */

export const VISIT_MEMORY_KEY = "ai-tech-radar:visit:v1";
export const MAX_SEEN_SLUGS = 500;
/** Reloads inside this window keep showing the same "since" diff. */
export const VISIT_ADVANCE_AFTER_MS = 6 * 60 * 60 * 1000;

export interface VisitMemory {
  lastVisitAt: string | null;
  previousVisitAt: string | null;
  seenSlugs: string[];
  /** Diff start (epoch ms) the visitor already reviewed in Toolkit. */
  reviewedThroughMs: number | null;
}

export const EMPTY_VISIT_MEMORY: VisitMemory = {
  lastVisitAt: null,
  previousVisitAt: null,
  seenSlugs: [],
  reviewedThroughMs: null,
};

function validIsoOrNull(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/** Parse stored JSON (or an already-parsed value); corrupt data resets. */
export function parseVisitMemory(raw: unknown): VisitMemory {
  let value: unknown = raw;
  if (typeof raw === "string") {
    if (!raw.trim()) return { ...EMPTY_VISIT_MEMORY };
    try {
      value = JSON.parse(raw);
    } catch {
      return { ...EMPTY_VISIT_MEMORY };
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...EMPTY_VISIT_MEMORY };
  }
  const record = value as Record<string, unknown>;
  const seenSlugs = Array.isArray(record.seenSlugs)
    ? [
        ...new Set(
          record.seenSlugs.filter(
            (slug): slug is string =>
              typeof slug === "string" && slug.trim().length > 0 && slug.length <= 200,
          ),
        ),
      ].slice(-MAX_SEEN_SLUGS)
    : [];
  return {
    lastVisitAt: validIsoOrNull(record.lastVisitAt),
    previousVisitAt: validIsoOrNull(record.previousVisitAt),
    seenSlugs,
    reviewedThroughMs:
      typeof record.reviewedThroughMs === "number" &&
      Number.isFinite(record.reviewedThroughMs) &&
      record.reviewedThroughMs > 0
        ? record.reviewedThroughMs
        : null,
  };
}

export function serializeVisitMemory(memory: VisitMemory): string {
  return JSON.stringify({
    lastVisitAt: memory.lastVisitAt,
    previousVisitAt: memory.previousVisitAt,
    seenSlugs: memory.seenSlugs.slice(-MAX_SEEN_SLUGS),
    reviewedThroughMs: memory.reviewedThroughMs,
  });
}

export interface RecordedVisit {
  memory: VisitMemory;
  /** True when this browser has visited before (a "since" diff exists). */
  isReturning: boolean;
  /** Epoch ms the diff is measured from; null on first visit. */
  sinceMs: number | null;
}

/**
 * Record a visit. The stored last-visit time only advances when it is
 * older than VISIT_ADVANCE_AFTER_MS, so reloading the homepage during
 * the same session does not erase the "since your last visit" list.
 */
export function recordVisit(memory: VisitMemory, nowMs: number): RecordedVisit {
  const nowIso = new Date(nowMs).toISOString();
  const lastMs = memory.lastVisitAt ? Date.parse(memory.lastVisitAt) : NaN;

  if (!Number.isFinite(lastMs)) {
    return {
      memory: { ...memory, lastVisitAt: nowIso, previousVisitAt: null },
      isReturning: false,
      sinceMs: null,
    };
  }

  if (nowMs - lastMs > VISIT_ADVANCE_AFTER_MS) {
    return {
      memory: { ...memory, previousVisitAt: memory.lastVisitAt, lastVisitAt: nowIso },
      isReturning: true,
      sinceMs: lastMs,
    };
  }

  const previousMs = memory.previousVisitAt
    ? Date.parse(memory.previousVisitAt)
    : NaN;
  return {
    memory,
    isReturning: true,
    sinceMs: Number.isFinite(previousMs) ? previousMs : lastMs,
  };
}

/** Append slugs to the seen list (FIFO, capped). */
export function markSeen(memory: VisitMemory, slugs: string[]): VisitMemory {
  const merged = [...memory.seenSlugs];
  for (const slug of slugs) {
    if (!slug || merged.includes(slug)) continue;
    merged.push(slug);
  }
  return { ...memory, seenSlugs: merged.slice(-MAX_SEEN_SLUGS) };
}

export interface SinceCandidate {
  slug: string;
  title: string;
  kind: string;
  category: string;
  firstObserved: string;
  /** Ranking signal (stars/downloads/likes), higher is stronger. */
  signal: number;
  signalLabel: string;
}

export interface SinceItem extends SinceCandidate {
  seen: boolean;
}

/**
 * Entities first observed after `sinceMs`, strongest signal first.
 * Already-seen items stay in the list (marked) so the section does not
 * reshuffle under the visitor; the list is finite by design.
 */
export function selectSinceLastVisit(
  candidates: SinceCandidate[],
  sinceMs: number | null,
  seenSlugs: string[],
  limit = 6,
): SinceItem[] {
  if (sinceMs === null) return [];
  const seen = new Set(seenSlugs);
  return candidates
    .filter((candidate) => {
      const firstMs = Date.parse(candidate.firstObserved);
      return Number.isFinite(firstMs) && firstMs > sinceMs;
    })
    .sort((a, b) => b.signal - a.signal)
    .slice(0, Math.max(0, limit))
    .map((candidate) => ({ ...candidate, seen: seen.has(candidate.slug) }));
}

export interface SignalObservation {
  date: string;
  value: number | null;
}

export interface SignalDelta {
  delta: number;
  latest: number;
  baseline: number;
  baselineDate: string;
  latestDate: string;
}

/**
 * Change in a signal since `sinceMs` (or since tracking began when
 * sinceMs is null / before the first observation). Baseline is the
 * last observation at or before sinceMs, else the first observation.
 * Returns null when there is not enough data or nothing changed.
 */
export function computeSignalDelta(
  observations: SignalObservation[],
  sinceMs: number | null,
): SignalDelta | null {
  const points = observations
    .filter(
      (point): point is { date: string; value: number } =>
        typeof point.value === "number" &&
        Number.isFinite(point.value) &&
        Number.isFinite(Date.parse(point.date)),
    )
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  if (points.length < 2) return null;

  const latest = points[points.length - 1];
  let baseline = points[0];
  if (sinceMs !== null) {
    for (const point of points) {
      if (Date.parse(point.date) <= sinceMs) baseline = point;
    }
    // Baseline must predate the latest point to measure a change.
    if (baseline === latest) baseline = points[points.length - 2];
  }
  if (baseline === latest) return null;

  const delta = latest.value - baseline.value;
  if (delta === 0) return null;
  return {
    delta,
    latest: latest.value,
    baseline: baseline.value,
    baselineDate: baseline.date,
    latestDate: latest.date,
  };
}

/** Mark the diff starting at `sinceMs` as reviewed (Toolkit details read). */
export function markReviewed(memory: VisitMemory, sinceMs: number | null): VisitMemory {
  if (sinceMs === null) return memory;
  if (memory.reviewedThroughMs !== null && memory.reviewedThroughMs >= sinceMs) return memory;
  return { ...memory, reviewedThroughMs: sinceMs };
}

/** True when the homepage line for this diff was already reviewed in Toolkit. */
export function isReviewed(memory: VisitMemory, sinceMs: number | null): boolean {
  return (
    sinceMs !== null &&
    memory.reviewedThroughMs !== null &&
    memory.reviewedThroughMs >= sinceMs
  );
}

/**
 * Homepage welcome-back line copy, e.g.
 * "Welcome back — 5 new tools · 1 Toolkit update".
 * Either part is omitted when its count is zero; both zero returns "".
 */
export function formatWelcomeBackLine(newCount: number, toolkitUpdateCount: number): string {
  const parts: string[] = [];
  if (newCount > 0) parts.push(`${newCount} new ${newCount === 1 ? "tool" : "tools"}`);
  if (toolkitUpdateCount > 0) {
    parts.push(`${toolkitUpdateCount} Toolkit ${toolkitUpdateCount === 1 ? "update" : "updates"}`);
  }
  if (parts.length === 0) return "";
  return `Welcome back — ${parts.join(" · ")}`;
}

/** Count candidates first observed after `sinceMs` (homepage line count). */
export function countSinceLastVisit(
  candidates: Array<{ firstObserved: string }>,
  sinceMs: number | null,
): number {
  if (sinceMs === null) return 0;
  return candidates.filter((candidate) => {
    const firstMs = Date.parse(candidate.firstObserved);
    return Number.isFinite(firstMs) && firstMs > sinceMs;
  }).length;
}

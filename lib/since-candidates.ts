import type { CatalogEntity } from "./entities.ts";
import { normalizeWatchlistUrl } from "./personal-radar-updates.ts";
import type { RadarTrendsReport } from "../types/radar.ts";
import type { SignalObservation, SinceCandidate } from "./visit-memory.ts";

/**
 * Slim server-built candidates for "Since your last visit".
 *
 * Trend records carry first_observed + signal history; catalog entities
 * carry the profile slug. Matching them here (server-side) lets the
 * homepage ship only a small candidate list instead of the full catalog,
 * and lets Toolkit compute saved-tool change badges without new routes.
 */

export interface SavedSignalCandidate {
  slug: string;
  url: string;
  /** e.g. "stars", "downloads", "likes", "points" */
  metricLabel: string;
  observations: SignalObservation[];
}

export interface SinceCandidates {
  /** Catalog entities first observed inside the window, strongest first. */
  newCandidates: SinceCandidate[];
  /** Signal history per catalog entity, for saved-tool change badges. */
  savedSignals: SavedSignalCandidate[];
}

const WINDOW_DAYS = 14;
const OBSERVATION_GAP_MS = 7 * 24 * 60 * 60 * 1000;

interface TrendLane {
  url: string;
  firstObserved: string;
  metricLabel: string;
  observations: SignalObservation[];
}

function lanesFromTrends(trends: RadarTrendsReport | null | undefined): TrendLane[] {
  if (!trends) return [];
  const lanes: TrendLane[] = [];
  for (const project of trends.projects ?? []) {
    lanes.push({
      url: project.url,
      firstObserved: project.first_observed,
      metricLabel: "stars",
      observations: (project.observations ?? []).map((obs) => ({
        date: obs.date,
        value: obs.stars,
      })),
    });
  }
  for (const demo of trends.demo_trends?.demos ?? []) {
    lanes.push({
      url: demo.url,
      firstObserved: demo.first_observed,
      metricLabel: "likes",
      observations: (demo.observations ?? []).map((obs) => ({
        date: obs.date,
        value: obs.likes,
      })),
    });
  }
  for (const app of trends.app_trends?.apps ?? []) {
    lanes.push({
      url: app.url,
      firstObserved: app.first_observed,
      metricLabel: app.metric,
      observations: (app.observations ?? []).map((obs) => ({
        date: obs.date,
        value: obs[app.metric],
      })),
    });
  }
  for (const model of trends.model_trends?.models ?? []) {
    lanes.push({
      url: model.url,
      firstObserved: model.first_observed,
      metricLabel: "downloads",
      observations: (model.observations ?? []).map((obs) => ({
        date: obs.date,
        value: obs.downloads,
      })),
    });
  }
  return lanes;
}

const METRIC_PRIORITY: Record<string, number> = {
  stars: 0,
  downloads: 1,
  likes: 2,
  points: 3,
};

function latestValue(observations: SignalObservation[]): number {
  let latest = 0;
  for (const obs of observations) {
    if (typeof obs.value === "number" && Number.isFinite(obs.value)) {
      latest = obs.value;
    }
  }
  return latest;
}

/** Keep first + latest + points at least 7 days apart (badge baselines). */
export function trimObservations(observations: SignalObservation[]): SignalObservation[] {
  const points = observations
    .filter(
      (obs) =>
        typeof obs.value === "number" &&
        Number.isFinite(obs.value) &&
        Number.isFinite(Date.parse(obs.date)),
    )
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  if (points.length <= 2) return points;
  const kept: SignalObservation[] = [points[0]];
  for (const point of points.slice(1, -1)) {
    const lastKept = kept[kept.length - 1];
    if (Date.parse(point.date) - Date.parse(lastKept.date) >= OBSERVATION_GAP_MS) {
      kept.push(point);
    }
  }
  kept.push(points[points.length - 1]);
  return kept;
}

export function buildSinceCandidates(
  entities: CatalogEntity[],
  trends: RadarTrendsReport | null | undefined,
  nowMs: number = Date.now(),
): SinceCandidates {
  const entityByUrl = new Map<string, CatalogEntity>();
  for (const entity of entities) {
    for (const url of [
      entity.sourceHref,
      entity.repoSourceHref,
      ...(entity.tool?.source_urls ?? []),
    ]) {
      if (url) entityByUrl.set(normalizeWatchlistUrl(url), entity);
    }
  }

  const windowStartMs = nowMs - WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const newBySlug = new Map<string, SinceCandidate>();
  const signalBySlug = new Map<string, SavedSignalCandidate>();

  for (const lane of lanesFromTrends(trends)) {
    const entity = entityByUrl.get(normalizeWatchlistUrl(lane.url));
    if (!entity) continue;

    const trimmed = trimObservations(lane.observations);
    if (trimmed.length >= 2) {
      const existing = signalBySlug.get(entity.slug);
      const better =
        !existing ||
        (METRIC_PRIORITY[lane.metricLabel] ?? 9) <
          (METRIC_PRIORITY[existing.metricLabel] ?? 9);
      if (better) {
        signalBySlug.set(entity.slug, {
          slug: entity.slug,
          url: entity.sourceHref,
          metricLabel: lane.metricLabel,
          observations: trimmed,
        });
      }
    }

    const firstMs = Date.parse(lane.firstObserved);
    if (!Number.isFinite(firstMs) || firstMs < windowStartMs) continue;
    const signal = latestValue(lane.observations);
    const existing = newBySlug.get(entity.slug);
    // Earliest first-observed wins: that is when the radar first saw it.
    if (existing && Date.parse(existing.firstObserved) <= firstMs) continue;
    newBySlug.set(entity.slug, {
      slug: entity.slug,
      title: entity.title,
      kind: entity.kinds[0] ?? "apps",
      category: entity.category,
      firstObserved: lane.firstObserved,
      signal,
      signalLabel: lane.metricLabel,
    });
  }

  return {
    newCandidates: [...newBySlug.values()].sort((a, b) => b.signal - a.signal),
    savedSignals: [...signalBySlug.values()],
  };
}

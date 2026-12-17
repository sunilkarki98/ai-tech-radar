import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { OpenRouterTrendsReport } from "../types/radar.ts";
import { isManagedAppIconUrl } from "../lib/app-icon-url.ts";

export const RETENTION_DAYS = 90;
export const WINDOWS = { "7d": 7, "30d": 30 } as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface SnapshotObservation {
  date: string;
  stars: number | null;
  forks: number | null;
}

export interface MetricDelta {
  start: number;
  end: number;
  delta: number;
}

export interface WindowComparison {
  from_date: string;
  to_date: string;
  elapsed_days: number;
  stars: MetricDelta | null;
  forks: MetricDelta | null;
}

export interface TrendProjectRecord {
  title: string;
  url: string;
  first_observed: string;
  latest_observed: string;
  observations: SnapshotObservation[];
  change_7d: WindowComparison | null;
  change_30d: WindowComparison | null;
}

export interface DemoTrendObservation {
  date: string;
  likes: number | null;
}

export interface DemoTrendWindow {
  from_date: string;
  to_date: string;
  elapsed_days: number;
  likes: MetricDelta | null;
}

export interface DemoTrendRecord {
  name: string;
  url: string;
  category: string;
  icon_url?: string;
  first_observed: string;
  latest_observed: string;
  observations: DemoTrendObservation[];
  change_7d: DemoTrendWindow | null;
  change_30d: DemoTrendWindow | null;
}

export interface DemoTrendsSummary {
  snapshot_days: number;
  start_date: string | null;
  end_date: string | null;
  demos_tracked: number;
  demos: DemoTrendRecord[];
}

export type AppTrendMetric = "likes" | "points" | "stars";

export interface AppTrendObservation {
  date: string;
  likes: number | null;
  points: number | null;
  stars: number | null;
}

export interface AppTrendWindow {
  from_date: string;
  to_date: string;
  elapsed_days: number;
  likes: MetricDelta | null;
  points: MetricDelta | null;
  stars: MetricDelta | null;
}

export interface AppTrendRecord {
  name: string;
  url: string;
  category: string;
  description: string;
  icon_url?: string;
  metric: AppTrendMetric;
  source_types: string[];
  first_observed: string;
  latest_observed: string;
  observations: AppTrendObservation[];
  change_7d: AppTrendWindow | null;
  change_30d: AppTrendWindow | null;
}

export interface AppTrendsSummary {
  snapshot_days: number;
  start_date: string | null;
  end_date: string | null;
  apps_tracked: number;
  apps: AppTrendRecord[];
}

export interface ModelTrendObservation {
  date: string;
  downloads: number | null;
}

export interface ModelTrendWindow {
  from_date: string;
  to_date: string;
  elapsed_days: number;
  downloads: MetricDelta | null;
}

export interface ModelTrendRecord {
  name: string;
  url: string;
  icon_url?: string;
  pipeline_tag: string | null;
  description: string | null;
  downloads_30d: number | null;
  likes: number | null;
  tags: string[];
  first_observed: string;
  latest_observed: string;
  observations: ModelTrendObservation[];
  change_7d: ModelTrendWindow | null;
  change_30d: ModelTrendWindow | null;
}

export interface ModelTrendsSummary {
  snapshot_days: number;
  start_date: string | null;
  end_date: string | null;
  models_tracked: number;
  models: ModelTrendRecord[];
}

export interface TrendsReport {
  schema_version: number;
  generated_at: string;
  coverage: {
    snapshot_days: number;
    start_date: string | null;
    end_date: string | null;
    retention_days: number;
    repositories_tracked: number;
  };
  minimum_window_days: { "7d": number; "30d": number };
  projects: TrendProjectRecord[];
  demo_trends?: DemoTrendsSummary;
  app_trends?: AppTrendsSummary;
  model_trends?: ModelTrendsSummary;
  openrouter_trends?: OpenRouterTrendsReport;
}

export function canonicalGithubUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.hostname.toLowerCase() !== "github.com") return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length !== 2) return null;
    const owner = parts[0];
    const repository = parts[1].replace(/\.git$/i, "");
    if (!owner || !repository) return null;
    return `https://github.com/${owner.toLowerCase()}/${repository.toLowerCase()}`;
  } catch {
    return null;
  }
}

export function canonicalSpaceUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.hostname.toLowerCase().replace(/^www\./, "") !== "huggingface.co") return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 3 || parts[0].toLowerCase() !== "spaces") return null;
    const owner = parts[1];
    const space = parts[2];
    if (!owner || !space) return null;
    return `https://huggingface.co/spaces/${owner.toLowerCase()}/${space.toLowerCase()}`;
  } catch {
    return null;
  }
}

export function canonicalHuggingFaceModelUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.hostname.toLowerCase().replace(/^www\./, "") !== "huggingface.co") return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length !== 2 || parts.some((part) => !/^[\w.-]+$/.test(part))) return null;
    return `https://huggingface.co/${parts[0]}/${parts[1]}`;
  } catch {
    const parts = value.trim().split("/");
    if (parts.length !== 2 || parts.some((part) => !/^[\w.-]+$/.test(part))) return null;
    return `https://huggingface.co/${parts[0]}/${parts[1]}`;
  }
}

function canonicalToolUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const pathname = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${pathname}`;
  } catch {
    return null;
  }
}

export function optionalCount(value: unknown): number | null {
  if (typeof value === "boolean" || value === null || value === undefined || value === "") {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) return null;
  return num;
}

function daysBetween(startIsoDate: string, endIsoDate: string): number {
  const startMs = Date.parse(`${startIsoDate}T00:00:00Z`);
  const endMs = Date.parse(`${endIsoDate}T00:00:00Z`);
  return Math.round((endMs - startMs) / 86_400_000);
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`) + deltaDays * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export async function loadSnapshotFiles(
  snapshotsDir: string,
): Promise<Array<{ date: string; items: Array<Record<string, unknown>> }>> {
  let entries: string[];
  try {
    entries = await fs.readdir(snapshotsDir);
  } catch {
    return [];
  }

  const snapshots: Array<{ date: string; items: Array<Record<string, unknown>> }> = [];
  for (const filename of entries.sort()) {
    if (!filename.endsWith(".json")) continue;
    const stem = filename.slice(0, -5);
    if (!DATE_RE.test(stem)) continue;
    const parsedDate = Date.parse(`${stem}T00:00:00Z`);
    if (Number.isNaN(parsedDate)) continue;

    try {
      const raw = await fs.readFile(path.join(snapshotsDir, filename), "utf8");
      const payload = JSON.parse(raw) as { items?: unknown };
      if (!payload || typeof payload !== "object" || !Array.isArray(payload.items)) continue;
      snapshots.push({ date: stem, items: payload.items as Array<Record<string, unknown>> });
    } catch {
      continue;
    }
  }

  snapshots.sort((a, b) => a.date.localeCompare(b.date));
  return snapshots;
}

function metricChange(baselineValue: number | null, latestValue: number | null): MetricDelta | null {
  if (baselineValue === null || latestValue === null) return null;
  return {
    start: baselineValue,
    end: latestValue,
    delta: latestValue - baselineValue,
  };
}

export function compareWindow(
  observations: SnapshotObservation[],
  days: number,
): WindowComparison | null {
  if (observations.length < 2) return null;
  const latest = observations[observations.length - 1];
  const cutoff = addDaysIso(latest.date, -days);
  const baselines = observations.slice(0, -1).filter((entry) => entry.date <= cutoff);
  if (baselines.length === 0) return null;

  const baseline = baselines[baselines.length - 1];
  const stars = metricChange(baseline.stars, latest.stars);
  const forks = metricChange(baseline.forks, latest.forks);
  if (stars === null && forks === null) return null;

  return {
    from_date: baseline.date,
    to_date: latest.date,
    elapsed_days: daysBetween(baseline.date, latest.date),
    stars,
    forks,
  };
}

function compareDemoWindow(
  observations: DemoTrendObservation[],
  days: number,
): DemoTrendWindow | null {
  if (observations.length < 2) return null;
  const latest = observations[observations.length - 1];
  const cutoff = addDaysIso(latest.date, -days);
  const baselines = observations.slice(0, -1).filter((entry) => entry.date <= cutoff);
  if (baselines.length === 0) return null;

  const baseline = baselines[baselines.length - 1];
  const likes = metricChange(baseline.likes, latest.likes);
  if (likes === null) return null;

  return {
    from_date: baseline.date,
    to_date: latest.date,
    elapsed_days: daysBetween(baseline.date, latest.date),
    likes,
  };
}

function compareModelWindow(
  observations: ModelTrendObservation[],
  days: number,
): ModelTrendWindow | null {
  if (observations.length < 2) return null;
  const latest = observations[observations.length - 1];
  const cutoff = addDaysIso(latest.date, -days);
  const baselines = observations.slice(0, -1).filter((entry) => entry.date <= cutoff);
  if (baselines.length === 0) return null;

  const baseline = baselines[baselines.length - 1];
  const downloads = metricChange(baseline.downloads, latest.downloads);
  if (downloads === null) return null;

  return {
    from_date: baseline.date,
    to_date: latest.date,
    elapsed_days: daysBetween(baseline.date, latest.date),
    downloads,
  };
}

function compareAppWindow(
  observations: AppTrendObservation[],
  days: number,
): AppTrendWindow | null {
  if (observations.length < 2) return null;
  const latest = observations[observations.length - 1];
  const cutoff = addDaysIso(latest.date, -days);
  const baselines = observations.slice(0, -1).filter((entry) => entry.date <= cutoff);
  if (baselines.length === 0) return null;

  const baseline = baselines[baselines.length - 1];
  const likes = metricChange(baseline.likes, latest.likes);
  const points = metricChange(baseline.points, latest.points);
  const stars = metricChange(baseline.stars, latest.stars);
  if (likes === null && points === null && stars === null) return null;

  return {
    from_date: baseline.date,
    to_date: latest.date,
    elapsed_days: daysBetween(baseline.date, latest.date),
    likes,
    points,
    stars,
  };
}

export async function buildDemoTrends(toolSnapshotsDir: string): Promise<DemoTrendsSummary> {
  let snapshots = await loadSnapshotFiles(toolSnapshotsDir);
  if (snapshots.length > 0) {
    const latestSnapshotDate = snapshots[snapshots.length - 1].date;
    const cutoffDate = addDaysIso(latestSnapshotDate, -(RETENTION_DAYS - 1));
    snapshots = snapshots.filter((entry) => entry.date >= cutoffDate);
  }

  const byUrl = new Map<
    string,
    { name: string; category: string; iconUrl?: string; observations: Map<string, DemoTrendObservation> }
  >();
  const snapshotDates: string[] = [];

  for (const { date: dateText, items } of snapshots) {
    snapshotDates.push(dateText);
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const url = canonicalSpaceUrl(item.url);
      if (!url) continue;

      const signals =
        item.signals && typeof item.signals === "object"
          ? (item.signals as Record<string, unknown>)
          : {};
      const likes = optionalCount(signals.likes ?? item.likes);
      if (likes === null) continue;

      const name =
        typeof item.name === "string" && item.name.trim()
          ? item.name.trim()
          : url.replace(/^https:\/\/huggingface\.co\/spaces\//, "");
      const category =
        Array.isArray(item.categories) && typeof item.categories[0] === "string" && item.categories[0].trim()
          ? item.categories[0].trim()
          : "Interactive AI demo";

      let entry = byUrl.get(url);
      if (!entry) {
        entry = { name, category, observations: new Map() };
        byUrl.set(url, entry);
      } else {
        entry.name = name;
        entry.category = category;
      }
      if (isManagedAppIconUrl(item.icon_url)) {
        entry.iconUrl = item.icon_url;
      }

      const previous = entry.observations.get(dateText);
      entry.observations.set(dateText, {
        date: dateText,
        likes: likes !== null ? likes : (previous?.likes ?? null),
      });
    }
  }

  const demos: DemoTrendRecord[] = [];
  for (const [url, entry] of byUrl.entries()) {
    const observations = [...entry.observations.keys()]
      .sort()
      .map((dateText) => entry.observations.get(dateText)!);
    demos.push({
      name: entry.name,
      url,
      category: entry.category,
      ...(entry.iconUrl ? { icon_url: entry.iconUrl } : {}),
      first_observed: observations[0].date,
      latest_observed: observations[observations.length - 1].date,
      observations,
      change_7d: compareDemoWindow(observations, WINDOWS["7d"]),
      change_30d: compareDemoWindow(observations, WINDOWS["30d"]),
    });
  }

  demos.sort((a, b) => {
    const latestB = b.observations[b.observations.length - 1]?.likes ?? -1;
    const latestA = a.observations[a.observations.length - 1]?.likes ?? -1;
    if (latestB !== latestA) return latestB - latestA;
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });

  return {
    snapshot_days: snapshotDates.length,
    start_date: snapshotDates[0] ?? null,
    end_date: snapshotDates[snapshotDates.length - 1] ?? null,
    demos_tracked: demos.length,
    demos,
  };
}

export async function buildAppTrends(toolSnapshotsDir: string): Promise<AppTrendsSummary> {
  let snapshots = await loadSnapshotFiles(toolSnapshotsDir);
  if (snapshots.length > 0) {
    const latestSnapshotDate = snapshots[snapshots.length - 1].date;
    const cutoffDate = addDaysIso(latestSnapshotDate, -(RETENTION_DAYS - 1));
    snapshots = snapshots.filter((entry) => entry.date >= cutoffDate);
  }

  const byUrl = new Map<string, {
    name: string;
    category: string;
    description: string;
    iconUrl?: string;
    metric: AppTrendMetric;
    sourceTypes: Set<string>;
    observations: Map<string, AppTrendObservation>;
  }>();
  const snapshotDates: string[] = [];

  for (const { date: dateText, items } of snapshots) {
    snapshotDates.push(dateText);
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const url = canonicalToolUrl(item.url);
      if (!url) continue;
      const signals = item.signals && typeof item.signals === "object"
        ? item.signals as Record<string, unknown>
        : {};
      const sourceTypes = new Set(
        Array.isArray(item.discovery_sources)
          ? item.discovery_sources.flatMap((source) =>
            source && typeof source === "object" && typeof source.type === "string" ? [source.type] : [])
          : [],
      );
      const likes = sourceTypes.has("huggingface") ? optionalCount(signals.likes) : null;
      const points = sourceTypes.has("hacker_news") ? optionalCount(signals.points) : null;
      const stars = sourceTypes.has("github") ? optionalCount(signals.stars) : null;
      const metric: AppTrendMetric | null = likes !== null
        ? "likes"
        : points !== null
          ? "points"
          : stars !== null
            ? "stars"
            : null;
      if (!metric) continue;

      const name = typeof item.name === "string" && item.name.trim() ? item.name.trim() : url;
      const categories = Array.isArray(item.categories) ? item.categories : [];
      const category = typeof categories[0] === "string" && categories[0].trim()
        ? categories[0].trim()
        : "AI app";
      const description = typeof item.description === "string" ? item.description.trim() : "";

      let entry = byUrl.get(url);
      if (!entry) {
        entry = {
          name,
          category,
          description,
          metric,
          sourceTypes: new Set(),
          observations: new Map(),
        };
        byUrl.set(url, entry);
      } else {
        entry.name = name;
        entry.category = category;
        if (description) entry.description = description;
        entry.metric = metric;
      }
      if (isManagedAppIconUrl(item.icon_url)) {
        entry.iconUrl = item.icon_url;
      }
      for (const sourceType of sourceTypes) entry.sourceTypes.add(sourceType);

      const previous = entry.observations.get(dateText);
      entry.observations.set(dateText, {
        date: dateText,
        likes: likes ?? previous?.likes ?? null,
        points: points ?? previous?.points ?? null,
        stars: stars ?? previous?.stars ?? null,
      });
    }
  }

  const apps: AppTrendRecord[] = [];
  for (const [url, entry] of byUrl.entries()) {
    const observations = [...entry.observations.keys()]
      .sort()
      .map((dateText) => entry.observations.get(dateText)!);
    apps.push({
      name: entry.name,
      url,
      category: entry.category,
      description: entry.description,
      ...(entry.iconUrl ? { icon_url: entry.iconUrl } : {}),
      metric: entry.metric,
      source_types: [...entry.sourceTypes].sort(),
      first_observed: observations[0].date,
      latest_observed: observations[observations.length - 1].date,
      observations,
      change_7d: compareAppWindow(observations, WINDOWS["7d"]),
      change_30d: compareAppWindow(observations, WINDOWS["30d"]),
    });
  }

  apps.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  return {
    snapshot_days: snapshotDates.length,
    start_date: snapshotDates[0] ?? null,
    end_date: snapshotDates[snapshotDates.length - 1] ?? null,
    apps_tracked: apps.length,
    apps,
  };
}

export async function buildModelTrends(modelSnapshotsDir: string): Promise<ModelTrendsSummary> {
  let snapshots = await loadSnapshotFiles(modelSnapshotsDir);
  if (snapshots.length > 0) {
    const latestSnapshotDate = snapshots[snapshots.length - 1].date;
    const cutoffDate = addDaysIso(latestSnapshotDate, -(RETENTION_DAYS - 1));
    snapshots = snapshots.filter((entry) => entry.date >= cutoffDate);
  }

  const byUrl = new Map<string, {
    name: string;
    iconUrl?: string;
    pipelineTag: string | null;
    description: string | null;
    downloads30d: number | null;
    likes: number | null;
    tags: string[];
    observations: Map<string, ModelTrendObservation>;
  }>();
  const snapshotDates: string[] = [];

  for (const { date: dateText, items } of snapshots) {
    snapshotDates.push(dateText);
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const url = canonicalHuggingFaceModelUrl(item.url ?? item.id);
      if (!url) continue;

      const downloads = optionalCount(item.downloadsAllTime ?? item.downloads_all_time);
      if (downloads === null) continue;
      const name = typeof item.id === "string" && item.id.trim()
        ? item.id.trim()
        : url.replace(/^https:\/\/huggingface\.co\//, "");
      const pipelineTag = typeof item.pipeline_tag === "string" && item.pipeline_tag.trim()
        ? item.pipeline_tag.trim()
        : null;
      const description = typeof item.description === "string" && item.description.trim()
        ? item.description.trim()
        : null;
      const likes = optionalCount(item.likes);
      const downloads30d = optionalCount(item.downloads);
      const tags = Array.isArray(item.tags)
        ? [...new Set(item.tags.filter((tag): tag is string => typeof tag === "string" && Boolean(tag.trim())).map((tag) => tag.trim()))].slice(0, 12)
        : [];

      let entry = byUrl.get(url);
      if (!entry) {
        entry = {
          name,
          pipelineTag,
          description,
          downloads30d,
          likes,
          tags,
          observations: new Map(),
        };
        byUrl.set(url, entry);
      } else {
        entry.name = name;
        entry.pipelineTag = pipelineTag;
        entry.description = description ?? entry.description;
        entry.downloads30d = downloads30d;
        entry.likes = likes;
        entry.tags = tags;
      }
      if (isManagedAppIconUrl(item.icon_url)) {
        entry.iconUrl = item.icon_url;
      }

      entry.observations.set(dateText, { date: dateText, downloads });
    }
  }

  const models: ModelTrendRecord[] = [];
  for (const [url, entry] of byUrl.entries()) {
    const observations = [...entry.observations.keys()]
      .sort()
      .map((dateText) => entry.observations.get(dateText)!);
    models.push({
      name: entry.name,
      url,
      ...(entry.iconUrl ? { icon_url: entry.iconUrl } : {}),
      pipeline_tag: entry.pipelineTag,
      description: entry.description,
      downloads_30d: entry.downloads30d,
      likes: entry.likes,
      tags: entry.tags,
      first_observed: observations[0].date,
      latest_observed: observations[observations.length - 1].date,
      observations,
      change_7d: compareModelWindow(observations, WINDOWS["7d"]),
      change_30d: compareModelWindow(observations, WINDOWS["30d"]),
    });
  }

  models.sort((a, b) => {
    const latestB = b.observations[b.observations.length - 1]?.downloads ?? -1;
    const latestA = a.observations[a.observations.length - 1]?.downloads ?? -1;
    if (latestB !== latestA) return latestB - latestA;
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });

  return {
    snapshot_days: snapshotDates.length,
    start_date: snapshotDates[0] ?? null,
    end_date: snapshotDates[snapshotDates.length - 1] ?? null,
    models_tracked: models.length,
    models,
  };
}

async function loadOpenRouterReport(reportPath: string): Promise<OpenRouterTrendsReport | undefined> {
  try {
    const parsed: unknown = JSON.parse(await fs.readFile(reportPath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
    const report = parsed as Partial<OpenRouterTrendsReport>;
    if (
      report.schema_version !== 1 ||
      typeof report.generated_at !== "string" ||
      !["available", "partial", "unavailable", "unconfigured"].includes(String(report.status)) ||
      !report.apps || typeof report.apps !== "object" ||
      !report.models || typeof report.models !== "object"
    ) return undefined;
    return report as OpenRouterTrendsReport;
  } catch {
    return undefined;
  }
}

export async function buildTrends(
  snapshotsDir: string,
  generatedAt?: string,
  options?: { toolSnapshotsDir?: string; modelSnapshotsDir?: string; openRouterReportPath?: string },
): Promise<TrendsReport> {
  let snapshots = await loadSnapshotFiles(snapshotsDir);
  if (snapshots.length > 0) {
    const latestSnapshotDate = snapshots[snapshots.length - 1].date;
    const cutoffDate = addDaysIso(latestSnapshotDate, -(RETENTION_DAYS - 1));
    snapshots = snapshots.filter((entry) => entry.date >= cutoffDate);
  }

  const observationsByUrl = new Map<
    string,
    { title: string; observations: Map<string, SnapshotObservation> }
  >();
  const snapshotDates: string[] = [];

  for (const { date: dateText, items } of snapshots) {
    snapshotDates.push(dateText);
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const url = canonicalGithubUrl(item.url);
      if (!url) continue;

      const stars = optionalCount(item.stars);
      const forks = optionalCount(item.forks);
      if (stars === null && forks === null) continue;

      const title =
        typeof item.title === "string" && item.title.trim()
          ? item.title.trim()
          : url.replace(/^https:\/\/github\.com\//, "");

      let entry = observationsByUrl.get(url);
      if (!entry) {
        entry = { title, observations: new Map() };
        observationsByUrl.set(url, entry);
      } else {
        entry.title = title;
      }

      const previous = entry.observations.get(dateText);
      entry.observations.set(dateText, {
        date: dateText,
        stars: stars !== null ? stars : (previous?.stars ?? null),
        forks: forks !== null ? forks : (previous?.forks ?? null),
      });
    }
  }

  const projects: TrendProjectRecord[] = [];
  for (const [url, entry] of observationsByUrl.entries()) {
    const observations = [...entry.observations.keys()]
      .sort()
      .map((dateText) => entry.observations.get(dateText)!);
    projects.push({
      title: entry.title,
      url,
      first_observed: observations[0].date,
      latest_observed: observations[observations.length - 1].date,
      observations,
      change_7d: compareWindow(observations, WINDOWS["7d"]),
      change_30d: compareWindow(observations, WINDOWS["30d"]),
    });
  }

  projects.sort((a, b) => {
    const titleDiff = a.title.toLowerCase().localeCompare(b.title.toLowerCase());
    return titleDiff !== 0 ? titleDiff : a.url.localeCompare(b.url);
  });

  const demoTrends = options?.toolSnapshotsDir
    ? await buildDemoTrends(options.toolSnapshotsDir)
    : undefined;
  const appTrends = options?.toolSnapshotsDir
    ? await buildAppTrends(options.toolSnapshotsDir)
    : undefined;
  const modelTrends = options?.modelSnapshotsDir
    ? await buildModelTrends(options.modelSnapshotsDir)
    : undefined;
  const openRouterTrends = options?.openRouterReportPath
    ? await loadOpenRouterReport(options.openRouterReportPath)
    : undefined;

  return {
    schema_version: 1,
    generated_at: generatedAt ?? new Date().toISOString(),
    coverage: {
      snapshot_days: snapshotDates.length,
      start_date: snapshotDates[0] ?? null,
      end_date: snapshotDates[snapshotDates.length - 1] ?? null,
      retention_days: RETENTION_DAYS,
      repositories_tracked: projects.length,
    },
    minimum_window_days: { ...WINDOWS },
    projects,
    ...(demoTrends ? { demo_trends: demoTrends } : {}),
    ...(appTrends ? { app_trends: appTrends } : {}),
    ...(modelTrends ? { model_trends: modelTrends } : {}),
    ...(openRouterTrends ? { openrouter_trends: openRouterTrends } : {}),
  };
}

export async function writeTrends(
  snapshotsDir: string,
  outputPath: string,
  generatedAt?: string,
  toolSnapshotsDir?: string,
  modelSnapshotsDir?: string,
  openRouterReportPath?: string,
): Promise<TrendsReport> {
  const report = await buildTrends(snapshotsDir, generatedAt, {
    toolSnapshotsDir,
    modelSnapshotsDir,
    openRouterReportPath,
  });
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  return report;
}

export async function pruneExpiredSnapshots(
  snapshotsDir: string,
  retentionDays: number = RETENTION_DAYS,
): Promise<string[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(snapshotsDir);
  } catch {
    return [];
  }

  const datedFiles = entries
    .filter((filename) => filename.endsWith(".json"))
    .map((filename) => ({ filename, stem: filename.slice(0, -5) }))
    .filter(({ stem }) => DATE_RE.test(stem) && !Number.isNaN(Date.parse(`${stem}T00:00:00Z`)))
    .sort((a, b) => a.stem.localeCompare(b.stem));

  if (datedFiles.length === 0) return [];
  const latestDate = datedFiles[datedFiles.length - 1].stem;
  const cutoffDate = addDaysIso(latestDate, -(retentionDays - 1));
  const expired = datedFiles.filter(({ stem }) => stem < cutoffDate);

  await Promise.all(
    expired.map(({ filename }) => fs.rm(path.join(snapshotsDir, filename), { force: true })),
  );
  return expired.map(({ filename }) => filename);
}

async function main(): Promise<void> {
  const pruned = await Promise.all([
    pruneExpiredSnapshots("reports/snapshots"),
    pruneExpiredSnapshots("reports/tool-snapshots"),
    pruneExpiredSnapshots("reports/model-snapshots"),
  ]);
  const prunedCount = pruned.reduce((sum, files) => sum + files.length, 0);
  const output = await writeTrends(
    "reports/snapshots",
    "reports/trends.json",
    undefined,
    "reports/tool-snapshots",
    "reports/model-snapshots",
    "reports/openrouter.json",
  );
  const { coverage, demo_trends: demoTrends, app_trends: appTrends, model_trends: modelTrends } = output;
  console.log(
    `Built reports/trends.json: ${coverage.repositories_tracked} GitHub repositories (${coverage.snapshot_days} day(s)), ${appTrends?.apps_tracked ?? 0} apps with engagement metrics (${appTrends?.snapshot_days ?? 0} day(s)), ${demoTrends?.demos_tracked ?? 0} HF Spaces, ${modelTrends?.models_tracked ?? 0} HF models (${modelTrends?.snapshot_days ?? 0} day(s))${prunedCount > 0 ? `; pruned ${prunedCount} expired snapshot(s)` : ""}.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}

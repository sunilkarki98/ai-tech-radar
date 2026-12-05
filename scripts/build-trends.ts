import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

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

export async function buildDemoTrends(toolSnapshotsDir: string): Promise<DemoTrendsSummary> {
  let snapshots = await loadSnapshotFiles(toolSnapshotsDir);
  if (snapshots.length > 0) {
    const latestSnapshotDate = snapshots[snapshots.length - 1].date;
    const cutoffDate = addDaysIso(latestSnapshotDate, -(RETENTION_DAYS - 1));
    snapshots = snapshots.filter((entry) => entry.date >= cutoffDate);
  }

  const byUrl = new Map<
    string,
    { name: string; category: string; observations: Map<string, DemoTrendObservation> }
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

export async function buildTrends(
  snapshotsDir: string,
  generatedAt?: string,
  options?: { toolSnapshotsDir?: string },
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
  };
}

export async function writeTrends(
  snapshotsDir: string,
  outputPath: string,
  generatedAt?: string,
  toolSnapshotsDir?: string,
): Promise<TrendsReport> {
  const report = await buildTrends(snapshotsDir, generatedAt, { toolSnapshotsDir });
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  return report;
}

async function main(): Promise<void> {
  const output = await writeTrends(
    "reports/snapshots",
    "reports/trends.json",
    undefined,
    "reports/tool-snapshots",
  );
  const { coverage, demo_trends: demoTrends } = output;
  console.log(
    `Built reports/trends.json: ${coverage.repositories_tracked} GitHub repositories (${coverage.snapshot_days} day(s)), ${demoTrends?.demos_tracked ?? 0} HF Spaces (${demoTrends?.snapshot_days ?? 0} day(s)).`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}

import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Retention for generated report history.
 *
 * The daily collector commits dated snapshots and Markdown archives to git.
 * Without a retention window those files grow the repository by roughly a
 * megabyte every day, which slows every clone, CI run, and Vercel build
 * forever. `trends.json` already carries the derived history, so raw files
 * older than the retention window are safe to drop.
 */
export const DEFAULT_RETENTION_DAYS = 90;

const DATED_FILE = /^(\d{4}-\d{2}-\d{2})\.(?:json|md)$/;
const SNAPSHOT_SUBDIRECTORIES = ["snapshots", "model-snapshots", "tool-snapshots"] as const;

/** Read RADAR_REPORT_RETENTION_DAYS; 0 keeps everything, invalid falls back to the default. */
export function retentionDaysFromEnv(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env.RADAR_REPORT_RETENTION_DAYS;
  if (raw === undefined || raw.trim() === "") return DEFAULT_RETENTION_DAYS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_RETENTION_DAYS;
  return Math.floor(parsed);
}

/** Newest date (UTC) that is kept; null means "keep everything". */
export function cutoffDate(now: Date, retentionDays: number): string | null {
  if (retentionDays <= 0) return null;
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const cutoff = new Date(todayUtc - retentionDays * 86_400_000);
  return cutoff.toISOString().slice(0, 10);
}

/** Delete dated files in `directory` whose date prefix is older than `cutoff`. */
export async function pruneDatedFiles(
  directory: string,
  cutoff: string | null,
): Promise<string[]> {
  if (!cutoff) return [];
  const removed: string[] = [];
  const entries = await fs.readdir(directory, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const match = entry.name.match(DATED_FILE);
    if (!match || match[1] >= cutoff) continue;
    await fs.rm(path.join(directory, entry.name), { force: true });
    removed.push(path.join(directory, entry.name));
  }
  return removed;
}

/**
 * Prune dated snapshots (reports/snapshots, model-snapshots, tool-snapshots)
 * and dated top-level report archives (YYYY-MM-DD.md / .json) older than the
 * retention window. `latest.*`, `trends.json`, `tools.json`, and `news.json`
 * are never touched.
 */
export async function pruneReports(
  reportsDir: string,
  retentionDays: number = DEFAULT_RETENTION_DAYS,
  now: Date = new Date(),
): Promise<string[]> {
  const cutoff = cutoffDate(now, retentionDays);
  if (!cutoff) return [];
  const removed: string[] = [];
  for (const subdirectory of SNAPSHOT_SUBDIRECTORIES) {
    removed.push(...(await pruneDatedFiles(path.join(reportsDir, subdirectory), cutoff)));
  }
  removed.push(...(await pruneDatedFiles(reportsDir, cutoff)));
  return removed;
}

async function main(): Promise<void> {
  const retentionDays = retentionDaysFromEnv();
  const reportsDir = path.resolve("reports");
  const removed = await pruneReports(reportsDir, retentionDays, new Date());
  if (removed.length > 0) {
    console.log(
      `Pruned ${removed.length} report file(s) older than ${retentionDays} days from ${reportsDir}.`,
    );
  } else {
    console.log(`No report files older than ${retentionDays} days to prune.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}

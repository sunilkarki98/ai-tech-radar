import { readFile } from "node:fs/promises";
import path from "node:path";
import type { RadarReport, RadarTrendsReport } from "@/types/radar";

const REPORT_URL =
  process.env.RADAR_REPORT_URL ??
  "https://raw.githubusercontent.com/sunilkarki98/ai-tech-radar/main/reports/latest.json";

const TRENDS_URL =
  process.env.RADAR_TRENDS_URL ??
  "https://raw.githubusercontent.com/sunilkarki98/ai-tech-radar/main/reports/trends.json";

function validateReport(report: unknown): RadarReport {
  const candidate = report as Partial<RadarReport> | null;
  if (!candidate || !Array.isArray(candidate.items) || !Array.isArray(candidate.sections)) {
    throw new Error("Radar report has an unexpected shape.");
  }
  return candidate as RadarReport;
}

function validateTrendsReport(report: unknown): RadarTrendsReport {
  const candidate = report as Partial<RadarTrendsReport> | null;
  if (
    !candidate ||
    !Array.isArray(candidate.projects) ||
    !candidate.coverage ||
    typeof candidate.coverage !== "object"
  ) {
    throw new Error("Radar trends report has an unexpected shape.");
  }
  return candidate as RadarTrendsReport;
}

async function readLocalRadarReport(): Promise<RadarReport | null> {
  try {
    const localPath = path.join(process.cwd(), "reports", "latest.json");
    const raw = await readFile(localPath, "utf8");
    return validateReport(JSON.parse(raw));
  } catch {
    return null;
  }
}

async function readLocalTrendsReport(): Promise<RadarTrendsReport | null> {
  try {
    const localPath = path.join(process.cwd(), "reports", "trends.json");
    const raw = await readFile(localPath, "utf8");
    return validateTrendsReport(JSON.parse(raw));
  } catch {
    return null;
  }
}

function isLocalNewer(localTimestamp?: string | null, remoteTimestamp?: string | null): boolean {
  const localMs = localTimestamp ? Date.parse(localTimestamp) : NaN;
  const remoteMs = remoteTimestamp ? Date.parse(remoteTimestamp) : NaN;
  return Number.isFinite(localMs) && (!Number.isFinite(remoteMs) || localMs > remoteMs);
}

async function loadRadarReport(): Promise<RadarReport | null> {
  const localReport = await readLocalRadarReport();

  try {
    const response = await fetch(REPORT_URL, {
      next: { revalidate: 300 },
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`Radar report request failed: ${response.status}`);
    }

    const remoteReport = validateReport(await response.json());
    if (remoteReport.items.length === 0 && (localReport?.items.length ?? 0) > 0) {
      console.warn("Remote radar report is empty; using the bundled report.");
      return localReport;
    }
    if (
      localReport &&
      localReport.items.length > 0 &&
      isLocalNewer(localReport.collected_at, remoteReport.collected_at)
    ) {
      return localReport;
    }
    return remoteReport;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(`Remote radar report unavailable (${reason}); falling back to local reports/latest.json.`);
    if (localReport) return localReport;

    console.error("Unable to load the latest AI Tech Radar report.");
    return null;
  }
}

async function loadTrendsReport(): Promise<RadarTrendsReport | null> {
  const localTrends = await readLocalTrendsReport();

  try {
    const response = await fetch(TRENDS_URL, {
      next: { revalidate: 300 },
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`Radar trends request failed: ${response.status}`);
    }

    const remoteTrends = validateTrendsReport(await response.json());
    if (remoteTrends.projects.length === 0 && (localTrends?.projects.length ?? 0) > 0) {
      console.warn("Remote radar trends report is empty; using the bundled trends report.");
      return localTrends;
    }
    if (
      localTrends &&
      localTrends.projects.length > 0 &&
      isLocalNewer(localTrends.generated_at, remoteTrends.generated_at)
    ) {
      return localTrends;
    }
    return remoteTrends;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(`Remote radar trends unavailable (${reason}); falling back to local reports/trends.json.`);
    if (localTrends) return localTrends;
    console.error("Unable to load historical AI Tech Radar trends.");
    return null;
  }
}

export async function getTrendsReport(): Promise<RadarTrendsReport | null> {
  return loadTrendsReport();
}

/**
 * The collector remains the source of truth. The Next.js app reads the latest
 * discovery and trend reports from GitHub Raw, with bundled report fallbacks
 * so the public workspace remains usable during a temporary network failure.
 */
export async function getRadarReport(): Promise<RadarReport | null> {
  const [report, trends] = await Promise.all([
    loadRadarReport(),
    loadTrendsReport(),
  ]);

  if (!report) return null;
  return { ...report, trends };
}

/**
 * Strips unused sections and unrelated trend tables before serializing report data
 * across the Server-to-Client RSC boundary.
 */
export function slimRadarReportForClient(
  report: RadarReport | null,
  options: {
    includeFullTrends?: boolean;
    includeTopDiscoveries?: boolean;
    includeExploreModels?: boolean;
  } = {},
): RadarReport | null {
  if (!report) return null;
  const trends = report.trends
    ? options.includeFullTrends
      ? report.trends
      : {
          schema_version: report.trends.schema_version,
          generated_at: report.trends.generated_at,
          coverage: report.trends.coverage,
          minimum_window_days: report.trends.minimum_window_days,
          projects: report.trends.projects,
          ...(options.includeExploreModels && report.trends.model_trends
            ? {
                model_trends: {
                  ...report.trends.model_trends,
                  models: report.trends.model_trends.models.map((model) => ({
                    ...model,
                    observations: [],
                  })),
                },
              }
            : {}),
          ...(options.includeExploreModels && report.trends.openrouter_trends
            ? { openrouter_trends: report.trends.openrouter_trends }
            : {}),
        }
    : null;

  return {
    schema_version: report.schema_version,
    date: report.date,
    collected_at: report.collected_at,
    total: report.total,
    score_max: report.score_max,
    score_note: report.score_note,
    sources_unavailable: report.sources_unavailable,
    top_discoveries: options.includeTopDiscoveries ? report.top_discoveries : [],
    sections: [],
    items: report.items,
    trends,
  };
}

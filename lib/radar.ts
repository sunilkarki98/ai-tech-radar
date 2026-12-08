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
    return remoteReport;
  } catch (error) {
    console.warn(
      "Remote radar report unavailable; falling back to local reports/latest.json.",
      error,
    );
    if (localReport) return localReport;

    console.error("Unable to load the latest AI Tech Radar report.");
    return null;
  }
}

async function loadTrendsReport(): Promise<RadarTrendsReport | null> {
  try {
    const response = await fetch(TRENDS_URL, {
      next: { revalidate: 300 },
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`Radar trends request failed: ${response.status}`);
    }

    return validateTrendsReport(await response.json());
  } catch (error) {
    console.warn(
      "Remote radar trends unavailable; falling back to local reports/trends.json.",
      error,
    );
    try {
      const localPath = path.join(process.cwd(), "reports", "trends.json");
      const raw = await readFile(localPath, "utf8");
      return validateTrendsReport(JSON.parse(raw));
    } catch (localError) {
      console.error("Unable to load historical AI Tech Radar trends.", localError);
      return null;
    }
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

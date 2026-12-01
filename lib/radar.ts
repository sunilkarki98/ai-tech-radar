import { readFile } from "node:fs/promises";
import path from "node:path";
import type { RadarReport } from "@/types/radar";

const REPORT_URL =
  process.env.RADAR_REPORT_URL ??
  "https://raw.githubusercontent.com/sunilkarki98/ai-tech-radar/main/reports/latest.json";

function validateReport(report: unknown): RadarReport {
  const candidate = report as Partial<RadarReport> | null;
  if (!candidate || !Array.isArray(candidate.items) || !Array.isArray(candidate.sections)) {
    throw new Error("Radar report has an unexpected shape.");
  }
  return candidate as RadarReport;
}

/**
 * The collector remains the source of truth. The Next.js app reads its
 * published JSON report from GitHub Raw and falls back to the bundled
 * reports/latest.json snapshot when the remote fetch is unavailable.
 */
export async function getRadarReport(): Promise<RadarReport | null> {
  try {
    const response = await fetch(REPORT_URL, {
      next: { revalidate: 300 },
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`Radar report request failed: ${response.status}`);
    }

    return validateReport(await response.json());
  } catch (error) {
    console.warn("Remote radar report unavailable; falling back to local reports/latest.json.", error);
    try {
      const localPath = path.join(process.cwd(), "reports", "latest.json");
      const raw = await readFile(localPath, "utf8");
      return validateReport(JSON.parse(raw));
    } catch (localError) {
      console.error("Unable to load the latest AI Tech Radar report.", localError);
      return null;
    }
  }
}

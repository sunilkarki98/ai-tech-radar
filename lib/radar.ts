import type { RadarReport, RadarTrendsReport } from "@/types/radar";

const REPORT_URL =
  process.env.RADAR_REPORT_URL ??
  "https://raw.githubusercontent.com/sunilkarki98/ai-tech-radar/main/reports/latest.json";

const TRENDS_URL =
  process.env.RADAR_TRENDS_URL ??
  "https://raw.githubusercontent.com/sunilkarki98/ai-tech-radar/main/reports/trends.json";

async function getTrendReport(): Promise<RadarTrendsReport | null> {
  try {
    const response = await fetch(TRENDS_URL, {
      next: { revalidate: 300 },
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;

    const trends = (await response.json()) as RadarTrendsReport;
    if (!Array.isArray(trends.projects) || !trends.coverage) return null;
    return trends;
  } catch {
    // The discovery feed remains available while the first trend report is built.
    return null;
  }
}

/**
 * The collector remains the source of truth. The Next.js app reads its
 * published JSON reports and keeps a short server cache to avoid refetching
 * GitHub Raw for every page request.
 */
export async function getRadarReport(): Promise<RadarReport | null> {
  try {
    const [response, trends] = await Promise.all([
      fetch(REPORT_URL, {
        next: { revalidate: 300 },
        headers: { Accept: "application/json" },
      }),
      getTrendReport(),
    ]);

    if (!response.ok) {
      throw new Error(`Radar report request failed: ${response.status}`);
    }

    const report = (await response.json()) as RadarReport;

    if (!Array.isArray(report.items) || !Array.isArray(report.sections)) {
      throw new Error("Radar report has an unexpected shape.");
    }

    return { ...report, trends };
  } catch (error) {
    console.error("Unable to load the latest AI Tech Radar report.", error);
    return null;
  }
}
import type { RadarReport } from "@/types/radar";

const REPORT_URL =
  process.env.RADAR_REPORT_URL ??
  "https://raw.githubusercontent.com/sunilkarki98/ai-tech-radar/main/reports/latest.json";

/**
 * The collector remains the source of truth. The Next.js app reads its
 * published JSON report and keeps a short server cache to avoid refetching
 * GitHub Raw for every page request.
 */
export async function getRadarReport(): Promise<RadarReport | null> {
  try {
    const response = await fetch(REPORT_URL, {
      next: { revalidate: 300 },
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      throw new Error(`Radar report request failed: ${response.status}`);
    }

    const report = (await response.json()) as RadarReport;

    if (!Array.isArray(report.items) || !Array.isArray(report.sections)) {
      throw new Error("Radar report has an unexpected shape.");
    }

    return report;
  } catch (error) {
    console.error("Unable to load the latest AI Tech Radar report.", error);
    return null;
  }
}
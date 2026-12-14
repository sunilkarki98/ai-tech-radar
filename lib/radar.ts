import type { RadarReport, RadarTrendsReport } from "@/types/radar";
import { fetchReportWithFallback } from "./fetch-report.ts";
import { selectOpenRouterModelMetadata } from "./openrouter-models.ts";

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

function isLocalNewer(localTimestamp?: string | null, remoteTimestamp?: string | null): boolean {
  const localMs = localTimestamp ? Date.parse(localTimestamp) : NaN;
  const remoteMs = remoteTimestamp ? Date.parse(remoteTimestamp) : NaN;
  return Number.isFinite(localMs) && (!Number.isFinite(remoteMs) || localMs > remoteMs);
}

async function loadRadarReport(): Promise<RadarReport | null> {
  return fetchReportWithFallback<RadarReport>({
    remoteUrl: REPORT_URL,
    localPath: "reports/latest.json",
    validate: validateReport,
    isEmpty: (r) => r.items.length === 0,
    isLocalNewer,
    getTimestamp: (r) => r.collected_at,
    revalidate: 300,
    timeoutMs: 5000,
    context: "radar report",
  });
}

async function loadTrendsReport(): Promise<RadarTrendsReport | null> {
  return fetchReportWithFallback<RadarTrendsReport>({
    remoteUrl: TRENDS_URL,
    localPath: "reports/trends.json",
    validate: validateTrendsReport,
    isEmpty: (r) => r.projects.length === 0,
    isLocalNewer,
    getTimestamp: (r) => r.generated_at,
    revalidate: 300,
    timeoutMs: 5000,
    context: "radar trends report",
  });
}

export async function getTrendsReport(): Promise<RadarTrendsReport | null> {
  return loadTrendsReport();
}

/**
 * The collector remains the source of truth. The Next.js app reads the latest
 * discovery and trend reports from GitHub Raw, with bundled report fallbacks
 * so the public workspace remains usable during a temporary network failure.
 */
async function enrichOpenRouterModelMetadata(
  trends: RadarTrendsReport | null,
): Promise<RadarTrendsReport | null> {
  const openRouter = trends?.openrouter_trends;
  if (!trends || !openRouter) return trends;

  const modelIds = Object.values(openRouter.models)
    .flatMap((period) => period?.rows ?? [])
    .map((row) => row.id)
    .filter(Boolean);
  if (modelIds.length === 0) return trends;

  try {
    const response = await fetch("https://openrouter.ai/api/v1/models", {
      next: { revalidate: 60 * 60 },
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) {
      throw new Error(`OpenRouter model catalogue returned HTTP ${response.status}.`);
    }

    const payload: unknown = await response.json();
    const modelMetadata = selectOpenRouterModelMetadata(payload, modelIds);
    if (modelMetadata.length === 0) return trends;

    return {
      ...trends,
      openrouter_trends: {
        ...openRouter,
        model_metadata: modelMetadata,
        model_metadata_fetched_at: new Date().toISOString(),
      },
    };
  } catch {
    // Discovery should remain usable when the optional metadata endpoint is unavailable.
    return trends;
  }
}

export async function getRadarReport(): Promise<RadarReport | null> {
  const [report, trends] = await Promise.all([
    loadRadarReport(),
    loadTrendsReport(),
  ]);

  if (!report) return null;
  return { ...report, trends: await enrichOpenRouterModelMetadata(trends) };
}

/**
 * Collector-only fields that no client component reads. They are useful
 * audit/provenance data in `reports/latest.json` (and used by the
 * collector itself via `scripts/radar/*`), but shipping them to the
 * browser wastes ~35KB+ of every RSC payload.
 *   - `score_breakdown` (24KB): per-signal score components; the client
 *     only needs the final `score`/`breakout_score`.
 *   - `ai_relevance_evidence` / `ai_relevance_filter_summary` (5KB):
 *     collector filtering provenance, consumed only by `report.ts`.
 *   - `created` vs `created_at`, `default_branch`, `is_fork`,
 *     `open_issues_count`, `watchers`, `latest_release_prerelease`:
 *     not declared on `RadarItem` or never read client-side.
 * The full report is still served unchanged by /api/radar and RSS.
 */
const CLIENT_UNUSED_ITEM_FIELDS = [
  "score_breakdown",
  "ai_relevance_evidence",
  "ai_relevance_filter_summary",
  "created",
  "default_branch",
  "is_fork",
  "open_issues_count",
  "watchers",
  "latest_release_prerelease",
] as const;

export function slimItemForClient(
  item: RadarReport["items"][number],
): RadarReport["items"][number] {
  let slim: Record<string, unknown> | null = null;
  const source = item as unknown as Record<string, unknown>;
  for (const field of CLIENT_UNUSED_ITEM_FIELDS) {
    if (field in source) {
      slim ??= { ...source };
      delete slim[field];
    }
  }
  return (slim ?? item) as RadarReport["items"][number];
}

/**
 * Strips unused sections and unrelated trend tables before serializing report data
 * across the Server-to-Client RSC boundary.
 *
 * Notes:
 *   - `sections` is always emptied: no component reads it (verified by
 *     grep and by `seo-report-fallback.test.mjs`).
 *   - Items are kept even when `score` is null: the 15 null-scored items
 *     are the Hacker News / HF-papers lane, rendered by discovery cards
 *     that only need title/url/description/points.
 *   - `total` is intentionally left as the collector's count (311), even
 *     though no items are dropped here; stats on the landing page count
 *     from `items`, not from `total`.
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
    top_discoveries: options.includeTopDiscoveries
      ? report.top_discoveries.map(slimItemForClient)
      : [],
    sections: [],
    items: report.items.map(slimItemForClient),
    trends,
  };
}
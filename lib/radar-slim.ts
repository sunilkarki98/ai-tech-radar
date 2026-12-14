import type { RadarReport, RadarItem, RadarTrendsReport, ToolDiscoveryReport, NewsArticle, OpenRouterPeriodData, ModelTrendRecord } from "@/types/radar";
import { getRadarReport } from "./radar";
import { getToolsReport } from "./tool-discovery";
import { slimRadarReportForClient, slimItemForClient } from "./radar";
import {
  isRisingRepoCandidate,
  risingVelocityScore,
  RISING_MAX_STARS,
  selectFrontPageHighlights,
} from "./front-page";
import { mergeNewsAndPapers, getNewsReport } from "./news";

/**
 * Purpose-specific slim selectors for radar data.
 * These run server-side and return only the data each page actually needs.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Shared helpers
// ─────────────────────────────────────────────────────────────────────────────

function countGitHubRepos(items: RadarItem[]): number {
  return items.filter(
    (item) => !item.url.includes("huggingface.co/papers/") && item.url.includes("github.com/"),
  ).length;
}

function countModels(trends: RadarTrendsReport | null | undefined): number {
  const openRouterModelIds = new Set<string>();
  for (const period of ["day", "week", "month"] as const) {
    const periodData = trends?.openrouter_trends?.models?.[period];
    for (const row of periodData?.rows ?? []) {
      if (row?.id) openRouterModelIds.add(row.id);
    }
  }
  return (trends?.model_trends?.models.length ?? 0) + openRouterModelIds.size;
}

// ─────────────────────────────────────────────────────────────────────────────
// Landing page: only top 3 repos, top 3 apps, top models, counts, headlines
// ─────────────────────────────────────────────────────────────────────────────

export interface LandingRadarData {
  radarReport: RadarReport;
  toolsReport: ToolDiscoveryReport | null;
  highlights: ReturnType<typeof selectFrontPageHighlights>;
  openRouterTopModel: OpenRouterPeriodData["rows"][number] | null;
  openRouterTopModels: OpenRouterPeriodData["rows"];
  hfTopModel: ModelTrendRecord | null;
  hfTopModels: ModelTrendRecord[];
  totalRepos: number;
  totalModels: number;
  headlines: NewsArticle[];
}

export async function getLandingRadarData(): Promise<LandingRadarData | null> {
  const [report, toolsReport, newsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
    getNewsReport(),
  ]);

  if (!report) return null;

  const highlights = selectFrontPageHighlights(report, toolsReport, 4);
  const mergedBriefing = mergeNewsAndPapers(newsReport, report);
  const openRouterRows = (report.trends?.openrouter_trends?.models?.day?.rows ?? []).slice(0, 2);
  const hfRows = (report.trends?.model_trends?.models ?? []).slice(0, 2);

  return {
    radarReport: report,
    toolsReport,
    highlights,
    openRouterTopModel: openRouterRows[0] ?? null,
    openRouterTopModels: openRouterRows,
    hfTopModel: hfRows[0] ?? null,
    hfTopModels: hfRows,
    totalRepos: countGitHubRepos(report.items),
    totalModels: countModels(report.trends),
    headlines: mergedBriefing?.items?.slice(0, 10) ?? [],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Explore page: paginated items + full trends (for models)
// ─────────────────────────────────────────────────────────────────────────────

export interface ExploreRadarData {
  items: RadarItem[];
  trends: RadarTrendsReport | null;
  toolsReport: ToolDiscoveryReport | null;
  page: number;
  pageSize: number;
  totalItems: number;
}

export async function getExploreRadarData(
  page = 1,
  pageSize = 50,
): Promise<ExploreRadarData | null> {
  const [report, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);

  if (!report) return null;

  const start = (page - 1) * pageSize;
  const end = start + pageSize;

  return {
    items: report.items.slice(start, end).map(slimItemForClient),
    trends: report.trends
      ? {
          ...report.trends,
          projects: report.trends.projects.slice(0, 100), // limit trend projects
          model_trends: report.trends.model_trends
            ? {
                ...report.trends.model_trends,
                models: report.trends.model_trends.models.map((model) => ({
                  ...model,
                  observations: [],
                })),
              }
            : undefined,
          openrouter_trends: report.trends.openrouter_trends,
        }
      : null,
    toolsReport,
    page,
    pageSize,
    totalItems: report.items.length,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Trending page: full trends (with observations stripped) + limited items
// ─────────────────────────────────────────────────────────────────────────────

export interface TrendingRadarData {
  trends: RadarTrendsReport | null;
  items: RadarItem[];
  toolsReport: ToolDiscoveryReport | null;
}

export async function getTrendingRadarData(): Promise<TrendingRadarData | null> {
  const [report, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);

  if (!report) return null;

  return {
    trends: report.trends
      ? {
          schema_version: report.trends.schema_version,
          generated_at: report.trends.generated_at,
          coverage: report.trends.coverage,
          minimum_window_days: report.trends.minimum_window_days,
          projects: report.trends.projects.map((p) => ({
            ...p,
            observations: p.observations.slice(-30), // keep last 30 days only
          })),
          model_trends: report.trends.model_trends
            ? {
                ...report.trends.model_trends,
                models: report.trends.model_trends.models.map((model) => ({
                  ...model,
                  observations: model.observations.slice(-30),
                })),
              }
            : undefined,
          openrouter_trends: report.trends.openrouter_trends,
        }
      : null,
    items: report.items.slice(0, 100).map(slimItemForClient), // top 100 for reference
    toolsReport,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Watchlist page: only top discoveries + user's saved items (handled client-side)
// ─────────────────────────────────────────────────────────────────────────────

export interface WatchlistRadarData {
  topDiscoveries: RadarItem[];
  toolsReport: ToolDiscoveryReport | null;
  trends: RadarTrendsReport | null;
}

export async function getWatchlistRadarData(): Promise<WatchlistRadarData | null> {
  const [report, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);

  if (!report) return null;

  const trends = report.trends;
  const openrouter = trends?.openrouter_trends;

  return {
    topDiscoveries: (report.top_discoveries ?? []).slice(0, 20).map(slimItemForClient),
    toolsReport,
    trends: trends
      ? {
          schema_version: trends.schema_version,
          generated_at: trends.generated_at,
          coverage: trends.coverage,
          minimum_window_days: trends.minimum_window_days,
          projects: [],
          model_trends: trends.model_trends
            ? {
                ...trends.model_trends,
                models: trends.model_trends.models.map((model) => ({
                  ...model,
                  observations: [],
                  change_7d: null,
                  change_30d: null,
                })),
              }
            : undefined,
          openrouter_trends: openrouter
            ? {
                schema_version: openrouter.schema_version,
                generated_at: openrouter.generated_at,
                status: openrouter.status,
                as_of: openrouter.as_of,
                errors: [],
                apps: {},
                models: openrouter.models,
                app_attribution: null,
                model_attribution: openrouter.model_attribution,
              }
            : undefined,
        }
      : null,
  };
}

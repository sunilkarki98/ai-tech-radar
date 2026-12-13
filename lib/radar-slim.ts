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
  highlights: ReturnType<typeof selectFrontPageHighlights>;
  openRouterTopModel: OpenRouterPeriodData["rows"][number] | null;
  hfTopModel: ModelTrendRecord | null;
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

  const highlights = selectFrontPageHighlights(report, toolsReport, 3);
  const mergedBriefing = mergeNewsAndPapers(newsReport, report);

  return {
    highlights,
    openRouterTopModel: report.trends?.openrouter_trends?.models?.day?.rows?.[0] ?? null,
    hfTopModel: report.trends?.model_trends?.models?.[0] ?? null,
    totalRepos: countGitHubRepos(report.items),
    totalModels: countModels(report.trends),
    headlines: mergedBriefing?.items?.slice(0, 4) ?? [],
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
}

export async function getWatchlistRadarData(): Promise<WatchlistRadarData | null> {
  const [report, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);

  if (!report) return null;

  return {
    topDiscoveries: (report.top_discoveries ?? []).slice(0, 20).map(slimItemForClient),
    toolsReport,
  };
}
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowBigUp, ArrowDownToLine, ArrowUpRight, Heart, Star, TrendingUp } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { CatalogRow, catalogRowStyles, type CatalogRowTag, type CatalogRowTile } from "@/components/ui/catalog-row";
import { SourceLinkIcon, hasBrandSourceIcon } from "@/components/ui/source-link-icon";
import { OpenRouterIcon } from "@/components/ui/openrouter-icon";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { ShareButton } from "@/components/ui/share-actions";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { buildCatalogEntities, catalogEntityToSavedModel } from "@/lib/entities";
import { assignCategories, primaryCategoryLabel } from "@/lib/categories";
import { formatCompactCount, formatDisplayDate, formatShortDate } from "@/lib/format";
import { formatContextWindow, formatModelPricing, isFreeModelPricing } from "@/lib/model-pricing";
import {
  formatTrendCoverage,
  formatTrendDailyRate,
  formatTrendRange,
  formatTrendRangePair,
  parseSourceAttribution,
  resolveTrendPeriod,
} from "@/lib/trending-format";
import { buildTrendSparklinePoints, canonicalGithubUrl, resolveTrendDestination } from "@/lib/trends";
import { rankTrendingEntries } from "@/lib/trending-rank";
import type {
  AppTrendRecord,
  DiscoveredTool,
  DemoTrendRecord,
  ModelTrendRecord,
  OpenRouterPeriodData,
  OpenRouterTrendStatus,
  OpenRouterUsageRow,
  RadarItem,
  RadarProjectTrend,
  RadarReport,
  RadarTrendMetricChange,
  SavedModel,
  ToolDiscoveryReport,
} from "@/types/radar";
import { getRouteSearchParam, type RouteSearchParams } from "@/lib/route-search-params";
import styles from "./trending-page.module.css";

export type TrendPeriod = "day" | "week" | "month";
export type TrendCategory = "apps" | "repos" | "models";
export type TrendSource = "discovery" | "openrouter";
type TrendMetric = "stars" | "likes" | "points" | "downloads";

interface TrendChange {
  start: number;
  end: number;
  delta: number;
  fromDate: string;
  toDate: string;
  elapsedDays: number;
}

interface TrendingEntry {
  key: string;
  title: string;
  description: string;
  category: string;
  kind: string;
  href: string;
  externalUrl: string;
  external: boolean;
  sourceLabel: string;
  iconUrl?: string;
  metric: TrendMetric;
  change: TrendChange;
  corroboration?: { forksDelta: number; forksEnd: number };
  series: { date: string; value: number }[];
  showDelta: boolean;
  watchlistItem?: RadarItem;
  watchlistTool?: DiscoveredTool;
  watchlistModel?: SavedModel;
}

interface LeaderboardData {
  entries: TrendingEntry[];
  trackedCount: number;
  hasWindowData: boolean;
  freshWindowCount: number;
  available: boolean;
}

interface OpenRouterLeaderboardData {
  rows: OpenRouterUsageRow[];
  periodData: OpenRouterPeriodData | null;
  status: OpenRouterTrendStatus;
  attribution: string | null;
}

const PERIODS: { id: TrendPeriod; label: string }[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
];

const CATEGORIES: { id: TrendCategory; label: string }[] = [
  { id: "apps", label: "Apps" },
  { id: "repos", label: "Repos" },
  { id: "models", label: "AI models" },
];

const SPARKLINE_WIDTH = 96;
const SPARKLINE_HEIGHT = 32;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}

function isProjectTrendRecord(value: unknown): value is RadarProjectTrend {
  return isRecord(value) && typeof value.title === "string" && value.title.trim().length > 0 &&
    typeof value.url === "string" && value.url.trim().length > 0 &&
    Array.isArray(value.observations);
}

function isDemoTrendRecord(value: unknown): value is DemoTrendRecord {
  return isRecord(value) && typeof value.name === "string" && value.name.trim().length > 0 &&
    typeof value.url === "string" && value.url.trim().length > 0 &&
    typeof value.category === "string" && Array.isArray(value.observations);
}

function isAppTrendRecord(value: unknown): value is AppTrendRecord {
  return isRecord(value) && typeof value.name === "string" && value.name.trim().length > 0 &&
    typeof value.url === "string" && value.url.trim().length > 0 &&
    (value.metric === "likes" || value.metric === "points" || value.metric === "stars") &&
    Array.isArray(value.observations);
}

function isModelTrendRecord(value: unknown): value is ModelTrendRecord {
  return isRecord(value) && typeof value.name === "string" && value.name.trim().length > 0 &&
    typeof value.url === "string" && value.url.trim().length > 0 &&
    Array.isArray(value.observations);
}

function isOpenRouterUsageRow(value: unknown): value is OpenRouterUsageRow {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string" &&
    typeof value.url === "string" && Number.isSafeInteger(value.rank) && Number(value.rank) > 0 &&
    typeof value.total_tokens === "string" && /^\d+$/.test(value.total_tokens) &&
    (value.total_requests === undefined || (Number.isSafeInteger(value.total_requests) && Number(value.total_requests) >= 0)) &&
    (value.previous_total_tokens === undefined || (typeof value.previous_total_tokens === "string" && /^\d+$/.test(value.previous_total_tokens))) &&
    (value.delta_tokens === undefined || (typeof value.delta_tokens === "string" && /^\d+$/.test(value.delta_tokens))) &&
    (value.growth_percent === undefined || (typeof value.growth_percent === "number" && Number.isFinite(value.growth_percent)));
}

function isOpenRouterPeriodData(value: unknown): value is OpenRouterPeriodData {
  return isRecord(value) && isIsoDate(value.start_date) && isIsoDate(value.end_date) && Array.isArray(value.rows);
}

function buildOpenRouterLeaderboard(
  radarReport: RadarReport | null,
  category: "apps" | "models",
  period: TrendPeriod,
): OpenRouterLeaderboardData {
  const report = radarReport?.trends?.openrouter_trends;
  const rawPeriodData = category === "apps" ? report?.apps?.[period] : report?.models?.[period];
  const periodData = isOpenRouterPeriodData(rawPeriodData) ? rawPeriodData : null;
  const status: OpenRouterTrendStatus = report?.status ?? "unconfigured";
  return {
    rows: periodData?.rows.filter(isOpenRouterUsageRow) ?? [],
    periodData,
    status,
    attribution: category === "apps" ? report?.app_attribution ?? null : report?.model_attribution ?? null,
  };
}

function formatUsageCount(value: string): string {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(BigInt(value));
}

function formatUsageDateRange(start: string, end: string): string {
  const formattedStart = formatShortDate(start) ?? start;
  const formattedEnd = formatShortDate(end) ?? end;
  return start === end ? formattedStart : `${formattedStart}–${formattedEnd}`;
}

function isRadarItem(value: unknown): value is RadarItem {
  return isRecord(value) && typeof value.title === "string" && value.title.trim().length > 0 &&
    typeof value.url === "string" && value.url.trim().length > 0;
}

function isDiscoveredTool(value: unknown): value is DiscoveredTool {
  return isRecord(value) && typeof value.name === "string" && value.name.trim().length > 0 &&
    typeof value.url === "string" && value.url.trim().length > 0 &&
    Array.isArray(value.categories) && value.categories.every((category) => typeof category === "string") &&
    (value.source_urls === undefined || (Array.isArray(value.source_urls) && value.source_urls.every((url) => typeof url === "string")));
}

function isMetricChange(value: unknown): value is RadarTrendMetricChange {
  if (!isRecord(value)) return false;
  const { start, end, delta } = value;
  return typeof start === "number" && Number.isFinite(start) && start >= 0 &&
    typeof end === "number" && Number.isFinite(end) && end >= 0 &&
    typeof delta === "number" && Number.isFinite(delta) && Math.abs((end - start) - delta) < 0.001;
}

function getElapsedDays(fromDate: string, toDate: string): number {
  const from = Date.parse(`${fromDate}T00:00:00Z`);
  const to = Date.parse(`${toDate}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.round((to - from) / 86_400_000);
}

function addDays(date: string, days: number): string | null {
  if (!isIsoDate(date)) return null;
  const timestamp = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(timestamp).toISOString().slice(0, 10);
}

function latestObservedDate(records: Array<{ observations: unknown[] }>): string | null {
  let latestDate: string | null = null;
  for (const record of records) {
    for (const observation of record.observations) {
      if (!isRecord(observation) || !isIsoDate(observation.date)) continue;
      if (!latestDate || observation.date > latestDate) latestDate = observation.date;
    }
  }
  return latestDate;
}

function getDailyChange(observations: unknown, metric: TrendMetric | "forks", latestSnapshotDate: string | null): TrendChange | null {
  if (!Array.isArray(observations) || !latestSnapshotDate) return null;
  const previousDate = addDays(latestSnapshotDate, -1);
  if (!previousDate) return null;

  const values = new Map<string, number>();
  for (const observation of observations) {
    if (!isRecord(observation) || !isIsoDate(observation.date)) continue;
    const value = observation[metric];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      values.set(observation.date, value);
    }
  }

  const start = values.get(previousDate);
  const end = values.get(latestSnapshotDate);
  if (start === undefined || end === undefined) return null;
  return {
    start,
    end,
    delta: end - start,
    fromDate: previousDate,
    toDate: latestSnapshotDate,
    elapsedDays: 1,
  };
}

function fromWindow(window: unknown, metric: TrendMetric): TrendChange | null {
  if (!isRecord(window) || !isIsoDate(window.from_date) || !isIsoDate(window.to_date)) return null;
  const elapsedDays = getElapsedDays(window.from_date, window.to_date);
  if (elapsedDays <= 0 || window.elapsed_days !== elapsedDays) return null;
  const change = window[metric];
  if (!isMetricChange(change)) return null;
  return {
    ...change,
    fromDate: window.from_date,
    toDate: window.to_date,
    elapsedDays,
  };
}

function getProjectChange(project: RadarProjectTrend, period: TrendPeriod, latestSnapshotDate: string | null): TrendChange | null {
  if (period === "day") {
    return getDailyChange(project.observations, "stars", latestSnapshotDate);
  }
  return fromWindow(period === "week" ? project.change_7d : project.change_30d, "stars");
}

/**
 * Fork movement over the same window as the star change, used by the
 * ranking's anomalous-growth dampening. Undefined when fork data is
 * missing — absence never dampens an entry.
 */
function getProjectCorroboration(
  project: RadarProjectTrend,
  period: TrendPeriod,
  latestSnapshotDate: string | null,
): { forksDelta: number; forksEnd: number } | undefined {
  if (period === "day") {
    const forks = getDailyChange(project.observations, "forks", latestSnapshotDate);
    return forks ? { forksDelta: forks.delta, forksEnd: forks.end } : undefined;
  }
  const window = period === "week" ? project.change_7d : project.change_30d;
  const forks = window?.forks;
  return forks ? { forksDelta: forks.delta, forksEnd: forks.end } : undefined;
}

function getDemoChange(demo: DemoTrendRecord, period: TrendPeriod, latestSnapshotDate: string | null): TrendChange | null {
  if (period === "day") {
    return getDailyChange(demo.observations, "likes", latestSnapshotDate);
  }
  return fromWindow(period === "week" ? demo.change_7d : demo.change_30d, "likes");
}

function getAppChange(app: AppTrendRecord, period: TrendPeriod, latestSnapshotDate: string | null): TrendChange | null {
  if (period === "day") {
    return getDailyChange(app.observations, app.metric, latestSnapshotDate);
  }
  return fromWindow(period === "week" ? app.change_7d : app.change_30d, app.metric);
}

function getModelChange(model: ModelTrendRecord, period: TrendPeriod, latestSnapshotDate: string | null): TrendChange | null {
  if (period === "day") {
    return getDailyChange(model.observations, "downloads", latestSnapshotDate);
  }
  return fromWindow(period === "week" ? model.change_7d : model.change_30d, "downloads");
}

function isFreshChange(change: TrendChange, latestSnapshotDate: string | null): boolean {
  if (!latestSnapshotDate) return false;
  const ageDays = getElapsedDays(change.toDate, latestSnapshotDate);
  return ageDays >= 0 && ageDays <= 1;
}


function visitorLabel(input: Parameters<typeof assignCategories>[0]): string {
  return primaryCategoryLabel(assignCategories(input));
}

function normalizeUrl(value: string): string {
  try {
    const url = new URL(value);
    return `${url.hostname.toLowerCase()}${url.pathname.replace(/\/+$/, "").toLowerCase()}`;
  } catch {
    return value.trim().toLowerCase().replace(/\/+$/, "");
  }
}

function rankEntries(entries: TrendingEntry[], relativeGrowth = false): TrendingEntry[] {
  // Trust Pack rules (dedupe, minimum signal, resale exclusion) live in
  // lib/trending-rank.ts so they are unit-tested.
  return rankTrendingEntries(entries, { relativeGrowth, limit: 10 });
}

function extractSeries(observations: unknown, metric: TrendMetric): { date: string; value: number }[] {
  if (!Array.isArray(observations)) return [];
  const values: { date: string; value: number }[] = [];
  for (const obs of observations) {
    if (!isRecord(obs)) continue;
    const raw = obs[metric];
    const date = obs.date;
    if (isIsoDate(date) && typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
      values.push({ date, value: raw });
    }
  }
  return values.sort((a, b) => a.date.localeCompare(b.date));
}

function buildProjectLeaderboard(radarReport: RadarReport | null, period: TrendPeriod): LeaderboardData {
  const trendReport = radarReport?.trends;
  const projects = Array.isArray(trendReport?.projects) ? trendReport.projects.filter(isProjectTrendRecord) : [];
  const radarItems = Array.isArray(radarReport?.items) ? radarReport.items.filter(isRadarItem) : [];
  const reportEndDate = trendReport?.coverage?.end_date;
  const latestSnapshotDate = isIsoDate(reportEndDate)
    ? reportEndDate
    : latestObservedDate(projects);
  const itemByGithubUrl = new Map<string, RadarItem>();
  for (const item of radarItems) {
    const key = canonicalGithubUrl(item.url);
    if (key) itemByGithubUrl.set(key, item);
  }
  const candidates = projects.flatMap((project) => {
    const change = getProjectChange(project, period, latestSnapshotDate);
    if (!change) return [];
    const key = canonicalGithubUrl(project.url);
    const item = key ? itemByGithubUrl.get(key) : undefined;
    const destination = resolveTrendDestination(project.url);
    const description = typeof item?.readme_summary === "string" && item.readme_summary
      ? item.readme_summary
      : typeof item?.description === "string" && item.description
        ? item.description
        : "Open-source AI project tracked for star growth.";
    const category = visitorLabel({
      title: item?.title ?? project.title,
      description,
      tags: [...(item?.topics ?? []), ...(item?.tags ?? [])],
      internalCategory: item?.category,
      internalCategories: item?.categories,
      kinds: ["repos"],
      agentEcosystem: Boolean(item?.agent_ecosystem),
      securityEcosystem: Boolean(item?.security_ecosystem),
    });
    return [{
      key: `repo:${key ?? project.url}`,
      title: item?.title ?? project.title,
      description,
      category,
      kind: "Repository",
      href: destination.href,
      externalUrl: project.url,
      external: destination.external,
      sourceLabel: "View on GitHub",
      metric: "stars" as const,
      change,
      corroboration: getProjectCorroboration(project, period, latestSnapshotDate),
      series: extractSeries(project.observations, "stars"),
      showDelta: true,
      watchlistItem: item ?? {
        title: project.title,
        url: project.url,
        category,
        description,
        stars: change.end,
      },
      fresh: isFreshChange(change, latestSnapshotDate),
    }];
  });
  const freshCandidates = candidates.filter((entry) => entry.fresh);

  return {
    entries: rankEntries(freshCandidates),
    trackedCount: projects.length,
    hasWindowData: candidates.length > 0,
    freshWindowCount: freshCandidates.length,
    available: Boolean(trendReport),
  };
}

function buildSpaceAppLeaderboard(radarReport: RadarReport | null, toolsReport: ToolDiscoveryReport | null, period: TrendPeriod): LeaderboardData {
  const trendReport = radarReport?.trends;
  const demoTrends = trendReport?.demo_trends;
  const demos = Array.isArray(demoTrends?.demos) ? demoTrends.demos.filter(isDemoTrendRecord) : [];
  const tools = Array.isArray(toolsReport?.items) ? toolsReport.items.filter(isDiscoveredTool) : [];
  const reportEndDate = demoTrends?.end_date;
  const latestSnapshotDate = isIsoDate(reportEndDate)
    ? reportEndDate
    : latestObservedDate(demos);
  const toolByUrl = new Map<string, DiscoveredTool>();

  for (const tool of tools) {
    for (const url of [tool.url, ...(tool.source_urls ?? [])]) {
      toolByUrl.set(normalizeUrl(url), tool);
    }
  }

  const candidates = demos.flatMap((demo) => {
    const change = getDemoChange(demo, period, latestSnapshotDate);
    if (!change) return [];
    const tool = toolByUrl.get(normalizeUrl(demo.url));
    return [{
      key: `demo:${normalizeUrl(demo.url)}`,
      title: tool?.name ?? demo.name,
      description: (typeof tool?.description === "string" && tool.description) || `${demo.category} app tracked for Hugging Face likes.`,
      category: visitorLabel({
        title: tool?.name ?? demo.name,
        description: tool?.description ?? "",
        tags: tool?.signals?.topics ?? [],
        internalCategory: tool?.categories[0] ?? demo.category,
        internalCategories: tool?.categories,
        kinds: ["apps"],
      }),
      kind: "App",
      href: demo.url,
      externalUrl: demo.url,
      external: true,
      sourceLabel: "Open app",
      ...(tool?.icon_url || demo.icon_url ? { iconUrl: tool?.icon_url ?? demo.icon_url } : {}),
      metric: "likes" as const,
      change,
      series: extractSeries(demo.observations, "likes"),
      showDelta: false,
      ...(tool ? { watchlistTool: tool } : {}),
      fresh: isFreshChange(change, latestSnapshotDate),
    }];
  });
  const freshCandidates = candidates.filter((entry) => entry.fresh);

  return {
    entries: rankEntries(freshCandidates, true),
    trackedCount: demos.length,
    hasWindowData: candidates.length > 0,
    freshWindowCount: freshCandidates.length,
    available: Array.isArray(demoTrends?.demos),
  };
}

function buildAppLeaderboard(radarReport: RadarReport | null, toolsReport: ToolDiscoveryReport | null, period: TrendPeriod): LeaderboardData {
  const trendReport = radarReport?.trends;
  const appTrends = trendReport?.app_trends;
  if (!Array.isArray(appTrends?.apps)) {
    return buildSpaceAppLeaderboard(radarReport, toolsReport, period);
  }

  const apps = appTrends.apps.filter(isAppTrendRecord);
  const latestSnapshotDate = isIsoDate(appTrends.end_date)
    ? appTrends.end_date
    : latestObservedDate(apps);
  const currentApps = latestSnapshotDate
    ? apps.filter((app) => app.latest_observed === latestSnapshotDate)
    : [];
  const tools = Array.isArray(toolsReport?.items) ? toolsReport.items.filter(isDiscoveredTool) : [];
  const toolByUrl = new Map<string, DiscoveredTool>();
  for (const tool of tools) {
    for (const url of [tool.url, ...(tool.source_urls ?? [])]) {
      toolByUrl.set(normalizeUrl(url), tool);
    }
  }

  const candidates = currentApps.flatMap((app) => {
    const change = getAppChange(app, period, latestSnapshotDate);
    if (!change) return [];
    const tool = toolByUrl.get(normalizeUrl(app.url));
    return [{
      key: `app:${normalizeUrl(app.url)}`,
      title: tool?.name ?? app.name,
      description: (typeof tool?.description === "string" && tool.description) || app.description || `${app.category} app`,
      category: visitorLabel({
        title: tool?.name ?? app.name,
        description: tool?.description ?? app.description ?? "",
        tags: tool?.signals?.topics ?? [],
        internalCategory: tool?.categories[0] ?? app.category,
        internalCategories: tool?.categories,
        kinds: ["apps"],
      }),
      kind: "App",
      href: app.url,
      externalUrl: app.url,
      external: true,
      sourceLabel: "Open app",
      ...(tool?.icon_url || app.icon_url ? { iconUrl: tool?.icon_url ?? app.icon_url } : {}),
      metric: app.metric,
      change,
      series: extractSeries(app.observations, app.metric),
      showDelta: false,
      ...(tool ? { watchlistTool: tool } : {}),
      fresh: isFreshChange(change, latestSnapshotDate),
    }];
  });
  const freshCandidates = candidates.filter((entry) => entry.fresh);

  return {
    entries: rankEntries(freshCandidates, true),
    trackedCount: currentApps.length,
    hasWindowData: candidates.length > 0,
    freshWindowCount: freshCandidates.length,
    available: true,
  };
}

function buildModelLeaderboard(
  radarReport: RadarReport | null,
  period: TrendPeriod,
  modelsByUrl: ReadonlyMap<string, SavedModel>,
): LeaderboardData {
  const trendReport = radarReport?.trends;
  const modelTrends = trendReport?.model_trends;
  const models = Array.isArray(modelTrends?.models) ? modelTrends.models.filter(isModelTrendRecord) : [];
  const latestSnapshotDate = isIsoDate(modelTrends?.end_date)
    ? modelTrends.end_date
    : latestObservedDate(models);
  const reportDate = typeof trendReport?.generated_at === "string"
    ? trendReport.generated_at.slice(0, 10)
    : null;
  const freshnessDate = isIsoDate(reportDate) ? reportDate : latestSnapshotDate;
  const currentModels = latestSnapshotDate
    ? models.filter((model) => model.latest_observed === latestSnapshotDate)
    : [];

  const candidates = currentModels.flatMap((model) => {
    const change = getModelChange(model, period, latestSnapshotDate);
    if (!change) return [];
    const task = visitorLabel({
      title: model.name,
      description: model.description ?? "",
      tags: model.tags ?? [],
      kinds: ["models"],
      pipelineTag: model.pipeline_tag,
    });
    const recentDownloads = formatCompactCount(model.downloads_30d ?? undefined);
    return [{
      key: `model:${normalizeUrl(model.url)}`,
      title: model.name,
      description: model.description || (recentDownloads
        ? `${recentDownloads} downloads in the last 30 days.`
        : "Hugging Face model tracked by cumulative download growth."),
      category: task,
      kind: "AI model",
      href: model.url,
      externalUrl: model.url,
      external: true,
      sourceLabel: "Open on Hugging Face",
      ...(model.icon_url || modelsByUrl.get(normalizeUrl(model.url))?.icon_url
        ? { iconUrl: model.icon_url ?? modelsByUrl.get(normalizeUrl(model.url))?.icon_url }
        : {}),
      metric: "downloads" as const,
      change,
      series: extractSeries(model.observations, "downloads"),
      showDelta: true,
      fresh: isFreshChange(change, freshnessDate),
      watchlistModel: modelsByUrl.get(normalizeUrl(model.url)),
    }];
  });
  const freshCandidates = candidates.filter((entry) => entry.fresh);

  return {
    entries: rankEntries(freshCandidates),
    trackedCount: currentModels.length,
    hasWindowData: candidates.length > 0,
    freshWindowCount: freshCandidates.length,
    available: Array.isArray(modelTrends?.models),
  };
}

function emptyMessage(data: LeaderboardData, period: TrendPeriod, label: string, latestDataDate: string | null): string {
  if (!data.available) return "Trend history is unavailable right now.";
  if (data.trackedCount === 0 && label === "apps") return "No apps have a tracked likes, points, or stars total yet.";
  if (data.trackedCount === 0) return `No ${label.toLowerCase()} have historical metrics yet.`;
  if (data.hasWindowData && data.freshWindowCount === 0) return "No recent snapshots are available for this window yet.";
  if (data.hasWindowData) return `No ${label.toLowerCase()} showed positive growth in this window.`;
  if (label === "models") {
    if (period === "day") return "Daily model growth needs consecutive Hugging Face snapshots; no usable day-to-day comparison is available yet.";
    return `Model rankings for this window will appear as Hugging Face snapshots accumulate.`;
  }
  if (period === "day") {
    const through = latestDataDate ? ` The latest available data ends ${formatDisplayDate(latestDataDate) ?? latestDataDate}.` : "";
    return `Daily changes need consecutive snapshots; no usable prior-day comparison is available.${through}`;
  }
  return `Not enough history for the ${period} view yet. Rankings will appear as snapshots accumulate.`;
}

function TrendSparkline({
  points,
  latestCoordinates,
  ariaLabel,
  tooltipId,
  details,
}: {
  points: string;
  latestCoordinates: string[];
  ariaLabel: string;
  tooltipId: string;
  details: string;
}) {
  const tooltipRef = useRef<HTMLSpanElement>(null);

  const positionTooltip = () => {
    const tooltip = tooltipRef.current;
    if (!tooltip) return;
    tooltip.style.transform = "";
    const rect = tooltip.getBoundingClientRect();
    const viewportPadding = 12;
    let shift = 0;
    if (rect.left < viewportPadding) {
      shift = viewportPadding - rect.left;
    } else if (rect.right > window.innerWidth - viewportPadding) {
      shift = window.innerWidth - viewportPadding - rect.right;
    }
    if (rect.left + shift < viewportPadding) {
      shift += viewportPadding - (rect.left + shift);
    }
    tooltip.style.transform = shift !== 0 ? `translateX(${shift}px)` : "";
  };

  return (
    <span
      className={styles.sparklineControl}
      onMouseEnter={positionTooltip}
      onFocus={positionTooltip}
      onPointerDown={positionTooltip}
    >
      <svg
        className={styles.sparkline}
        width={SPARKLINE_WIDTH}
        height={SPARKLINE_HEIGHT}
        viewBox={`0 0 ${SPARKLINE_WIDTH} ${SPARKLINE_HEIGHT}`}
        role="img"
        aria-label={ariaLabel}
        aria-describedby={tooltipId}
        tabIndex={0}
      >
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
        <circle
          cx={latestCoordinates[0]}
          cy={latestCoordinates[1]}
          r="3"
          fill="currentColor"
          stroke="var(--surface)"
          strokeWidth="1.5"
        />
      </svg>
      <span ref={tooltipRef} id={tooltipId} className={styles.sparklineTooltip} role="tooltip">
        {details}
      </span>
    </span>
  );
}

function LeaderboardSection({
  title,
  emptyLabel,
  data,
  period,
  latestDataDate,
  isReady,
  savedItemUrls,
  savedToolUrls,
  savedModelUrls,
  toggleSaved,
  toggleSavedTool,
  toggleSavedModel,
  onPeriodChange,
}: {
  title: string;
  emptyLabel: string;
  data: LeaderboardData;
  period: TrendPeriod;
  onPeriodChange: (next: TrendPeriod) => void;
  latestDataDate: string | null;
  isReady: boolean;
  savedItemUrls: ReadonlySet<string>;
  savedToolUrls: ReadonlySet<string>;
  savedModelUrls: ReadonlySet<string>;
  toggleSaved: (item: RadarItem) => void;
  toggleSavedTool: (tool: DiscoveredTool) => void;
  toggleSavedModel: (model: SavedModel) => void;
}) {
  return (
    <section className={styles.section} aria-label={title}>
      <header className={styles.sectionHeader}>
        <div>
          <h2>{title}</h2>
        </div>
        {data.entries.length > 0 && <span className={styles.resultCount}>Top {data.entries.length}</span>}
      </header>

      {data.entries.length > 0 ? (
        <ol className={catalogRowStyles.list}>
          {data.entries.map((entry, index) => {
            const metricIcon = entry.metric === "stars"
              ? <Star size={14} fill="currentColor" aria-hidden="true" />
              : entry.metric === "likes"
                ? <Heart size={14} fill="currentColor" aria-hidden="true" />
                : entry.metric === "points"
                  ? <ArrowBigUp size={14} fill="currentColor" aria-hidden="true" />
                  : <ArrowDownToLine size={14} aria-hidden="true" />;
            const points = buildTrendSparklinePoints(
              entry.series.map((point) => point.value),
              SPARKLINE_WIDTH,
              SPARKLINE_HEIGHT,
            );
            const latestCoordinates = points?.split(" ").slice(-1)[0]?.split(",") ?? [];
            const firstPoint = entry.series[0];
            const latestPoint = entry.series[entry.series.length - 1];
            const sparklineTooltipId = `trend-sparkline-${entry.key.replace(/[^a-z0-9_-]/gi, "-")}`;
            const metricLabel = entry.metric[0].toUpperCase() + entry.metric.slice(1);
            const pointRange = firstPoint && latestPoint
              ? formatTrendRangePair(firstPoint.value, latestPoint.value)
              : null;
            const firstPointLabel = pointRange?.start ?? (firstPoint ? formatCompactCount(firstPoint.value) ?? String(firstPoint.value) : "");
            const latestPointLabel = pointRange && firstPoint && latestPoint
              ? pointRange.distinct || latestPoint.value === firstPoint.value
                ? pointRange.end
                : `${pointRange.end} (+${formatCompactCount(latestPoint.value - firstPoint.value) ?? String(latestPoint.value - firstPoint.value)})`
              : latestPoint
                ? formatCompactCount(latestPoint.value) ?? String(latestPoint.value)
                : "";
            const sparklineDetails = firstPoint && latestPoint
              ? `${metricLabel}: ${firstPointLabel} (${formatShortDate(firstPoint.date) ?? firstPoint.date}) → ${latestPointLabel} (${formatShortDate(latestPoint.date) ?? latestPoint.date}). ${entry.series.length} snapshots; line is scaled to this product’s range.`
              : "Historical metric trend.";
            const sparklineNode = points ? (
              <TrendSparkline
                points={points}
                latestCoordinates={latestCoordinates}
                ariaLabel={`${entry.title} ${entry.metric} trend`}
                tooltipId={sparklineTooltipId}
                details={sparklineDetails}
              />
            ) : undefined;

            const tags: CatalogRowTag[] = [
              { label: entry.kind },
              { label: entry.category },
              {
                label: entry.showDelta
                  ? formatTrendRange(entry.change, entry.metric)
                  : `Snapshot ${formatShortDate(entry.change.toDate)}`,
              },
            ];
            if (entry.showDelta && period !== "day") {
              tags.push({ label: `+${formatTrendDailyRate(entry.change)}/day`, accent: true });
            }

            const tiles: CatalogRowTile[] = [
              {
                key: "growth",
                icon: metricIcon,
                label: entry.showDelta
                  ? `+${formatCompactCount(entry.change.delta) ?? String(entry.change.delta)}`
                  : formatCompactCount(entry.change.end) ?? String(entry.change.end),
                title: entry.showDelta
                  ? `+${entry.change.delta.toLocaleString()} ${entry.metric}`
                  : `${entry.change.end.toLocaleString()} ${entry.metric}`,
                tone: "accent",
              },
              {
                key: "source",
                icon: <SourceLinkIcon url={entry.externalUrl} />,
                label: hasBrandSourceIcon(entry.externalUrl)
                  ? ""
                  : entry.kind === "Repository"
                    ? "GitHub"
                    : "Open",
                href: entry.externalUrl,
                external: true,
                ariaLabel: `${entry.sourceLabel} for ${entry.title}`,
                title: entry.sourceLabel,
              },
            ];

            const bookmarkAction = entry.watchlistItem ? (
              <WatchlistBookmarkButton
                variant="tile"
                className={catalogRowStyles.tileButton}
                itemName={entry.title}
                itemType="repository"
                isSaved={savedItemUrls.has(entry.watchlistItem.url)}
                isReady={isReady}
                onToggle={() => toggleSaved(entry.watchlistItem!)}
              />
            ) : entry.watchlistTool ? (
              <WatchlistBookmarkButton
                variant="tile"
                className={catalogRowStyles.tileButton}
                itemName={entry.title}
                itemType="app"
                isSaved={savedToolUrls.has(entry.watchlistTool.url)}
                isReady={isReady}
                onToggle={() => toggleSavedTool(entry.watchlistTool!)}
              />
            ) : entry.watchlistModel ? (
              <WatchlistBookmarkButton
                variant="tile"
                className={catalogRowStyles.tileButton}
                itemName={entry.title}
                itemType="model"
                isSaved={savedModelUrls.has(entry.watchlistModel.url)}
                isReady={isReady}
                onToggle={() => toggleSavedModel(entry.watchlistModel!)}
              />
            ) : undefined;

            return (
              <CatalogRow
                key={entry.key}
                rank={index + 1}
                headingLevel={2}
                stackAtTablet
                icon={(
                  <ProjectIdentityIcon
                    size={48}
                    name={entry.title}
                    url={entry.externalUrl}
                    iconUrl={entry.iconUrl ?? entry.watchlistTool?.icon_url ?? entry.watchlistModel?.icon_url}
                    kind={entry.kind === "Repository" ? "repository" : entry.kind === "App" ? "app" : "generic"}
                    category={entry.category}
                  />
                )}
                title={entry.title}
                href={entry.href}
                external={entry.external}
                description={entry.description}
                tags={tags}
                trailing={sparklineNode}
                tiles={tiles}
                actionSlot={bookmarkAction}
              />
            );
          })}
        </ol>
      ) : (
        <div className={styles.empty}>
          <p>{emptyMessage(data, period, emptyLabel, latestDataDate)}</p>
          {period !== "month" && (
            <button
              type="button"
              className={styles.emptyAction}
              onClick={() => onPeriodChange(period === "day" ? "week" : "month")}
            >
              Try the {period === "day" ? "Week" : "Month"} view
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function OpenRouterSection({
  title,
  category,
  period,
  onPeriodChange,
  data,
  tools,
  models,
  isReady,
  savedToolUrls,
  savedModelUrls,
  toggleSavedTool,
  toggleSavedModel,
}: {
  title: string;
  category: "apps" | "models";
  period: TrendPeriod;
  onPeriodChange: (next: TrendPeriod) => void;
  data: OpenRouterLeaderboardData;
  tools: DiscoveredTool[];
  models: SavedModel[];
  isReady: boolean;
  savedToolUrls: ReadonlySet<string>;
  savedModelUrls: ReadonlySet<string>;
  toggleSavedTool: (tool: DiscoveredTool) => void;
  toggleSavedModel: (model: SavedModel) => void;
}) {
  const isApps = category === "apps";
  const periodData = data.periodData;
  const directoryUrl = "https://openrouter.ai/apps";
  const rankingsUrl = "https://openrouter.ai/rankings";
  const asOf = periodData?.as_of;
  const attribution = parseSourceAttribution(data.attribution);
  const sourceUrl = attribution?.sourceUrl ?? (isApps ? directoryUrl : rankingsUrl);
  const sourceLabel = attribution
    ? `${attribution.sourceName}${attribution.sourceDetail ? ` (${attribution.sourceDetail})` : ""}`
    : "OpenRouter";
  const updatedLabel = formatDisplayDate(asOf ?? attribution?.asOf);
  const emptyText = data.status === "unconfigured"
    ? "OpenRouter usage has not been configured for this radar yet."
    : data.status === "unavailable"
      ? "OpenRouter usage data is temporarily unavailable."
      : !periodData
        ? "OpenRouter has not returned data for this period yet."
        : isApps
          ? "No OpenRouter app activity was returned for this period."
          : "No models appeared in both comparison periods, so growth cannot be calculated yet.";

  return (
    <section className={styles.section} aria-label={title}>
      <header className={styles.sectionHeader}>
        <div>
          <h2>{title}</h2>
        </div>
        {data.rows.length > 0 && <span className={styles.resultCount}>Top {data.rows.length}</span>}
      </header>

      {data.rows.length > 0 ? (
        <ol className={catalogRowStyles.list}>
          {data.rows.map((row) => {
            const appUrls = isApps
              ? [row.url, row.website_url, row.app_url].filter((url): url is string => Boolean(url))
              : [];
            const tool = isApps
              ? tools.find((candidate) =>
                  [candidate.url, ...(candidate.source_urls ?? [])].some(
                    (url) => appUrls.some((appUrl) => normalizeUrl(url) === normalizeUrl(appUrl)),
                  ),
                )
              : undefined;
            const savedModel = isApps
              ? undefined
              : models.find((candidate) => candidate.type === "openrouter" && candidate.modelId === row.id);
            const comparisonRange = periodData?.comparison_start_date && periodData.comparison_end_date
              ? formatUsageDateRange(periodData.comparison_start_date, periodData.comparison_end_date)
              : null;
            const currentRange = periodData
              ? formatUsageDateRange(periodData.start_date, periodData.end_date)
              : null;
            const modelDelta = row.delta_tokens ? formatUsageCount(row.delta_tokens) : null;
            const contextLabel = !isApps ? formatContextWindow(row.context_length) : null;
            const pricingLabel = !isApps ? formatModelPricing(row.pricing) : null;

            const tags: CatalogRowTag[] = [
              { label: isApps ? "App" : "AI model" },
              { label: "OpenRouter" },
            ];
            if (isApps) {
              const categoryLabel = visitorLabel({
                title: row.name,
                description: row.description ?? "",
                tags: row.categories ?? [],
                kinds: isApps ? ["apps"] : ["models"],
              });
              if (categoryLabel !== "Uncategorized") tags.push({ label: categoryLabel });
              if (currentRange) tags.push({ label: currentRange });
              if (row.total_requests !== undefined) {
                tags.push({ label: `${formatCompactCount(row.total_requests)} requests` });
              }
            } else {
              if (contextLabel) tags.push({ label: `${contextLabel} context` });
              if (pricingLabel) tags.push({ label: pricingLabel, accent: isFreeModelPricing(row.pricing) });
              tags.push({ label: `${formatUsageCount(row.total_tokens)} tokens` });
              if (comparisonRange && currentRange) {
                tags.push({ label: `${comparisonRange} → ${currentRange}` });
              } else if (currentRange) {
                tags.push({ label: currentRange });
              }
              if (modelDelta) {
                tags.push({ label: `+${modelDelta} tokens`, accent: true });
              }
            }

            const tiles: CatalogRowTile[] = [
              {
                key: "or-metric",
                icon: <Activity size={14} aria-hidden="true" />,
                label: isApps
                  ? formatUsageCount(row.total_tokens)
                  : row.growth_percent === undefined
                    ? "Up"
                    : `+${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(row.growth_percent)}%`,
                title: isApps ? `${formatUsageCount(row.total_tokens)} tokens routed` : "Token growth",
                tone: "accent",
              },
              {
                key: "or-open",
                icon: isApps ? (
                  <ArrowUpRight size={14} aria-hidden="true" />
                ) : (
                  <OpenRouterIcon size={14} />
                ),
                label: isApps ? "Apps" : "",
                href: isApps ? directoryUrl : row.url,
                external: true,
                ariaLabel: isApps ? "OpenRouter Apps directory" : `Open ${row.name}`,
              },
            ];

            return (
              <CatalogRow
                key={`${category}:${row.id}`}
                rank={row.rank}
                headingLevel={2}
                stackAtTablet
                icon={(
                  <ProjectIdentityIcon
                    size={48}
                    name={row.name}
                    url={row.url}
                    iconUrl={isApps ? tool?.icon_url : savedModel?.icon_url}
                    kind={isApps ? "app" : "generic"}
                    category={isApps ? "App" : "Models"}
                  />
                )}
                title={row.name}
                href={row.url}
                external
                description={isApps
                  ? (row.description || tool?.description || "No public app description is available yet.")
                  : (row.description || "API model usage routed through OpenRouter.")}
                tags={tags}
                tiles={tiles}
                actionSlot={tool ? (
                  <WatchlistBookmarkButton
                    variant="tile"
                    className={catalogRowStyles.tileButton}
                    itemName={tool.name}
                    itemType="app"
                    isSaved={savedToolUrls.has(tool.url)}
                    isReady={isReady}
                    onToggle={() => toggleSavedTool(tool)}
                  />
                ) : savedModel ? (
                  <WatchlistBookmarkButton
                    variant="tile"
                    className={catalogRowStyles.tileButton}
                    itemName={savedModel.name}
                    itemType="model"
                    isSaved={savedModelUrls.has(savedModel.url)}
                    isReady={isReady}
                    onToggle={() => toggleSavedModel(savedModel)}
                  />
                ) : undefined}
              />
            );
          })}
        </ol>
      ) : (
        <div className={styles.empty}>
          <p>{emptyText}</p>
          {period !== "month" && (
            <button
              type="button"
              className={styles.emptyAction}
              onClick={() => onPeriodChange(period === "day" ? "week" : "month")}
            >
              Try the {period === "day" ? "Week" : "Month"} view
            </button>
          )}
        </div>
      )}

      {periodData && (
        <p className={styles.sourceAttribution}>
          <span>
            Source: <a href={sourceUrl} target="_blank" rel="noreferrer">{sourceLabel}</a>
            {updatedLabel ? ` · Updated ${updatedLabel}` : ""}
          </span>{" "}
          <span>
            Usage reflects traffic routed through OpenRouter, not all usage across the market. Data is adapted under{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.
          </span>
        </p>
      )}
    </section>
  );
}

export function TrendingWorkspaceSection({
  radarReport,
  toolsReport,
  category,
  onCategoryChange,
  period,
  onPeriodChange,
  source,
  onSourceChange,
}: {
  radarReport: RadarReport | null;
  toolsReport: ToolDiscoveryReport | null;
  category: TrendCategory;
  onCategoryChange: (next: TrendCategory) => void;
  period: TrendPeriod;
  onPeriodChange: (next: TrendPeriod) => void;
  source: TrendSource;
  onSourceChange: (next: TrendSource) => void;
}) {
  const catalogEntities = useMemo(
    () => buildCatalogEntities({
      tools: toolsReport?.items ?? [],
      items: radarReport?.items ?? [],
      modelTrends: radarReport?.trends?.model_trends?.models ?? [],
      openRouterTrends: radarReport?.trends?.openrouter_trends,
        includeCuratedApps: true,
    }),
    [radarReport, toolsReport],
  );
  const slugByUrl = useMemo(() => {
    const map = new Map<string, string>();
    for (const entity of catalogEntities) {
      map.set(normalizeUrl(entity.sourceHref), entity.slug);
      if (entity.repoSourceHref) map.set(normalizeUrl(entity.repoSourceHref), entity.slug);
    }
    return map;
  }, [catalogEntities]);
  const catalogModels = useMemo(
    () => catalogEntities
      .filter((entry) => entry.kinds.includes("models"))
      .map(catalogEntityToSavedModel)
      .filter((model): model is SavedModel => Boolean(model)),
    [catalogEntities],
  );
  const catalogModelsByUrl = useMemo(
    () => new Map(catalogModels.map((model) => [normalizeUrl(model.url), model])),
    [catalogModels],
  );
  const { profile, isReady, toggleSaved, toggleSavedTool, toggleSavedModel } = usePersonalRadar(
    radarReport?.items ?? [],
    toolsReport?.items ?? [],
    catalogModels,
  );
  const savedItemUrls = useMemo(
    () => new Set(profile.savedItems.map((item) => item.url)),
    [profile.savedItems],
  );
  const savedToolUrls = useMemo(
    () => new Set(profile.savedTools.map((tool) => tool.url)),
    [profile.savedTools],
  );
  const savedModelUrls = useMemo(
    () => new Set(profile.savedModels.map((model) => model.url)),
    [profile.savedModels],
  );

  const apps = useMemo(
    () => buildAppLeaderboard(radarReport, toolsReport, period),
    [period, radarReport, toolsReport],
  );
  const repos = useMemo(
    () => buildProjectLeaderboard(radarReport, period),
    [period, radarReport],
  );
  const models = useMemo(
    () => buildModelLeaderboard(radarReport, period, catalogModelsByUrl),
    [catalogModelsByUrl, period, radarReport],
  );
  const openRouterApps = useMemo(
    () => buildOpenRouterLeaderboard(radarReport, "apps", period),
    [period, radarReport],
  );
  const openRouterModels = useMemo(
    () => buildOpenRouterLeaderboard(radarReport, "models", period),
    [period, radarReport],
  );
  const selected = category === "apps" ? apps : category === "repos" ? repos : models;
  const resolvedSelected = useMemo<LeaderboardData>(
    () => ({
      ...selected,
      entries: selected.entries.map((entry) => {
        const slug = slugByUrl.get(normalizeUrl(entry.externalUrl));
        return slug ? { ...entry, href: `/tools/${slug}`, external: false } : entry;
      }),
    }),
    [selected, slugByUrl],
  );
  const selectedCategory = CATEGORIES.find((entry) => entry.id === category)!;
  const section = category === "apps"
    ? { title: "Apps gaining momentum", emptyLabel: "apps" }
    : category === "repos"
      ? { title: "Repositories gaining stars", emptyLabel: "repositories" }
      : { title: "Models gaining downloads", emptyLabel: "models" };
  const trends = radarReport?.trends;
  const isOpenRouterView = source === "openrouter" && category !== "repos";
  const selectedOpenRouterData = category === "apps" ? openRouterApps : category === "models" ? openRouterModels : null;
  const latestDataDate = isOpenRouterView
    ? selectedOpenRouterData?.periodData?.as_of ?? selectedOpenRouterData?.periodData?.end_date ?? null
    : category === "apps"
      ? trends?.app_trends?.end_date ?? null
      : category === "repos"
        ? trends?.coverage?.end_date ?? null
        : trends?.model_trends?.end_date ?? null;
  const periodCoverage = isOpenRouterView
    ? selectedOpenRouterData?.periodData
      ? `OpenRouter returned ${selectedOpenRouterData.rows.length} ${category} for this period.`
      : "No OpenRouter comparison data is available for this period."
    : formatTrendCoverage({
        category,
        freshWindowCount: selected.freshWindowCount,
        trackedCount: selected.trackedCount,
        period,
        available: selected.available,
      });

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <div className={styles.toolbar}>
        <div className={styles.controlGroups}>
          <div className={styles.categories} role="group" aria-label="Trending category">
            {CATEGORIES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={category === entry.id}
                className={category === entry.id ? styles.activeCategory : undefined}
                onClick={() => onCategoryChange(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <div className={styles.periods} role="group" aria-label="Trending time period">
            {PERIODS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={period === entry.id}
                className={period === entry.id ? styles.activePeriod : undefined}
                onClick={() => onPeriodChange(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          {category !== "repos" && (
            <div className={styles.sources} role="group" aria-label="Trending data source">
              <button
                type="button"
                aria-pressed={source === "discovery"}
                className={source === "discovery" ? styles.activeSource : undefined}
                onClick={() => onSourceChange("discovery")}
              >
                Discovery metrics
              </button>
              <button
                type="button"
                aria-pressed={source === "openrouter"}
                className={source === "openrouter" ? styles.activeSource : undefined}
                onClick={() => onSourceChange("openrouter")}
              >
                OpenRouter usage
              </button>
            </div>
          )}
        </div>
      </div>

      <div className={styles.sections} aria-label={`${selectedCategory.label} trending`}>
        {source === "openrouter" && category === "apps" ? (
          <OpenRouterSection
            title="Apps using OpenRouter"
            category="apps"
            period={period}
            onPeriodChange={onPeriodChange}
            data={openRouterApps}
            tools={toolsReport?.items ?? []}
            models={catalogModels}
            isReady={isReady}
            savedToolUrls={savedToolUrls}
            savedModelUrls={savedModelUrls}
            toggleSavedTool={toggleSavedTool}
            toggleSavedModel={toggleSavedModel}
          />
        ) : source === "openrouter" && category === "models" ? (
          <OpenRouterSection
            title="OpenRouter model usage"
            category="models"
            period={period}
            onPeriodChange={onPeriodChange}
            data={openRouterModels}
            tools={toolsReport?.items ?? []}
            models={catalogModels}
            isReady={isReady}
            savedToolUrls={savedToolUrls}
            savedModelUrls={savedModelUrls}
            toggleSavedTool={toggleSavedTool}
            toggleSavedModel={toggleSavedModel}
          />
        ) : (
          <LeaderboardSection
            title={section.title}
            emptyLabel={section.emptyLabel}
            data={resolvedSelected}
            period={period}
            latestDataDate={latestDataDate}
            isReady={isReady}
            savedItemUrls={savedItemUrls}
            savedToolUrls={savedToolUrls}
            savedModelUrls={savedModelUrls}
            toggleSaved={toggleSaved}
            toggleSavedTool={toggleSavedTool}
            toggleSavedModel={toggleSavedModel}
            onPeriodChange={onPeriodChange}
          />
        )}
      </div>

      {/* Methodology and coverage notes sit below the ranking so results
          come first; the honesty copy itself is unchanged. */}
      <div className={styles.periodNotes}>
        <p className={styles.periodNote}>
          {source === "openrouter" && category !== "repos"
            ? category === "apps"
              ? "OpenRouter’s separate view of app traffic routed through its platform."
              : "Model token growth compares complete periods and only includes models found in both."
            : category === "apps"
              ? "Only apps with observed likes, points, or stars are included; totals show the latest snapshot."
              : period === "day"
                ? "Compared with the latest collection and its previous calendar day."
                : period === "week"
                  ? "Average daily growth across windows of at least 7 days."
                  : "Average daily growth across windows of at least 30 days."}
        </p>
        {!(source === "openrouter" && category !== "repos") && (
          <p className={styles.periodNote}>
            How this ranking works: duplicates are merged, account-resale listings are
            excluded, and the top spots require a minimum real gain (+10 likes/points
            with 25+ total, +25 stars, or +1,000 downloads) — small-base percentage
            jumps rank below entries with proven signal.
          </p>
        )}
        <p className={styles.coverageNote}>{periodCoverage}</p>
      </div>
    </div>
  );
}

export function TrendingPageView({
  radarReport,
  toolsReport,
  initialSearchParams = {},
}: {
  radarReport: RadarReport | null;
  toolsReport: ToolDiscoveryReport | null;
  initialSearchParams?: RouteSearchParams;
}) {
  const searchParams = initialSearchParams;
  const [category, setCategory] = useState<TrendCategory>(() => {
    const initial = getRouteSearchParam(searchParams, "category");
    return CATEGORIES.some((entry) => entry.id === initial) ? initial as TrendCategory : "apps";
  });
  const [period, setPeriod] = useState<TrendPeriod>(() =>
    // Week by default; an explicit ?period=day still opens on Day.
    resolveTrendPeriod(getRouteSearchParam(searchParams, "period")),
  );
  const [source, setSource] = useState<TrendSource>(() => getRouteSearchParam(searchParams, "source") === "openrouter" ? "openrouter" : "discovery");
  const urlHydratedRef = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlCategory = params.get("category");
    const urlPeriod = params.get("period");
    const urlSource = params.get("source");
    const timer = window.setTimeout(() => {
      if (urlCategory && CATEGORIES.some((entry) => entry.id === urlCategory)) {
        setCategory(urlCategory as TrendCategory);
      }
      if (urlPeriod) {
        setPeriod(resolveTrendPeriod(urlPeriod));
      }
      if (urlSource === "openrouter" || urlSource === "discovery") {
        setSource(urlSource);
      }
      urlHydratedRef.current = true;
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!urlHydratedRef.current) return;
    const params = new URLSearchParams({ category, period });
    if (category !== "repos" && source === "openrouter") params.set("source", source);
    window.history.replaceState(null, "", `/trending?${params.toString()}`);
  }, [category, period, source]);

  const trendsEndDate = radarReport?.trends?.model_trends?.end_date ??
    radarReport?.trends?.app_trends?.end_date ??
    radarReport?.trends?.coverage?.end_date ??
    null;
  const formattedDataDate = formatDisplayDate(trendsEndDate);

  return (
    <main className={`dashboard-shell ${styles.shell}`} id="main-content" tabIndex={-1}>
      <SiteHeader variant="dashboard" activePage="trending" />
      <div className={styles.main}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}><TrendingUp size={14} aria-hidden="true" /> Momentum</span>
            <h1>What’s moving now.</h1>
            <p>Observed growth and platform usage across AI apps, repositories, and models.</p>
          </div>
          <div className={styles.headerMeta}>
            {formattedDataDate && <span className={styles.updated}>Data through {formattedDataDate}</span>}
            <ShareButton
              title="Trending AI Apps, Repos & Models — AI Tech Radar"
              text="What’s moving now: observed growth and platform usage across AI apps, repositories, and models."
            />
          </div>
        </header>

        <TrendingWorkspaceSection
          radarReport={radarReport}
          toolsReport={toolsReport}
          category={category}
          onCategoryChange={setCategory}
          period={period}
          onPeriodChange={setPeriod}
          source={source}
          onSourceChange={setSource}
        />

        <SiteFooter label="AI Tech Radar — Trending" />
      </div>
    </main>
  );
}

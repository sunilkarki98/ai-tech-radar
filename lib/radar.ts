import type {
  AppTrendObservation,
  RadarProjectTrend,
  RadarReport,
  RadarTrendsReport,
} from "@/types/radar";
import { fetchReportWithFallback } from "./fetch-report.ts";
import { canonicalGithubUrl } from "./trends.ts";
import { isAccountResaleListing } from "./trust-filter.ts";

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

type RadarItem = RadarReport["items"][number];

function radarItemCandidate(item: RadarItem) {
  return {
    title: item.title,
    description: item.description,
    url: item.url,
    homepage: item.homepage,
    topics: item.topics,
    tags: item.tags,
  };
}

function normalizeUrlForExclusion(value?: string | null): string {
  if (!value) return "";
  try {
    const url = new URL(value.trim());
    return `${url.hostname.toLowerCase().replace(/^www\./, "")}${url.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return value.trim().toLowerCase().replace(/\/+$/, "");
  }
}

/** URLs of resale listings present in a raw report, for cross-referencing trends. */
function resaleItemUrls(report: RadarReport): Set<string> {
  const urls = new Set<string>();
  const pool = [
    ...(report.items ?? []),
    ...(report.top_discoveries ?? []),
    ...(report.sections ?? []).flatMap((section) => section.items ?? []),
  ];
  for (const item of pool) {
    if (item && isAccountResaleListing(radarItemCandidate(item))) {
      urls.add(normalizeUrlForExclusion(item.url));
      if (item.homepage) urls.add(normalizeUrlForExclusion(item.homepage));
    }
  }
  return urls;
}

/**
 * Trust Pack, read-side: drop account-resale listings from an already
 * collected report so Explore, the public API, RSS, sitemap, profiles and
 * every other surface are clean immediately on deploy, without waiting for
 * the next daily collect (the collector filters new data at the source).
 * Counts are adjusted by the number removed so facets/stats stay consistent.
 */
export function sanitizeRadarReport(report: RadarReport): RadarReport {
  const items = (report.items ?? []).filter(
    (item) => !isAccountResaleListing(radarItemCandidate(item)),
  );
  const removed = (report.items?.length ?? 0) - items.length;
  return {
    ...report,
    total:
      typeof report.total === "number"
        ? Math.max(0, report.total - removed)
        : items.length,
    top_discoveries: (report.top_discoveries ?? []).filter(
      (item) => !isAccountResaleListing(radarItemCandidate(item)),
    ),
    sections: (report.sections ?? []).map((section) => ({
      ...section,
      items: (section.items ?? []).filter(
        (item) => !isAccountResaleListing(radarItemCandidate(item)),
      ),
    })),
    items,
  };
}

/**
 * Drop resale entries from trend tables. Demo/app/model/OpenRouter rows carry
 * descriptions and are judged directly; project rows only have title/url, so
 * they are also cross-referenced against `excludedUrls` (resale listings
 * found in the radar report) — that is how a description-less trend row for
 * e.g. xuliang2024/lowb is removed before the collector prunes it.
 */
export function sanitizeTrendsReport(
  trends: RadarTrendsReport,
  excludedUrls: ReadonlySet<string> = new Set(),
): RadarTrendsReport {
  const isExcludedUrl = (url?: string | null) =>
    excludedUrls.has(normalizeUrlForExclusion(url));

  const projects = (trends.projects ?? []).filter(
    (project) =>
      !isExcludedUrl(project.url) &&
      !isAccountResaleListing({ title: project.title, url: project.url }),
  );
  const removedProjects = (trends.projects?.length ?? 0) - projects.length;

  const filterNamed = <T extends { name: string; url: string; description?: string | null; tags?: string[] }>(
    rows: T[] | undefined,
  ): { rows: T[]; removed: number } => {
    const kept = (rows ?? []).filter(
      (row) =>
        !isExcludedUrl(row.url) &&
        !isAccountResaleListing({
          name: row.name,
          description: row.description,
          url: row.url,
          tags: row.tags,
        }),
    );
    return { rows: kept, removed: (rows?.length ?? 0) - kept.length };
  };

  const demos = trends.demo_trends ? filterNamed(trends.demo_trends.demos) : null;
  const apps = trends.app_trends ? filterNamed(trends.app_trends.apps) : null;
  const models = trends.model_trends ? filterNamed(trends.model_trends.models) : null;

  const openrouter = trends.openrouter_trends
    ? {
        ...trends.openrouter_trends,
        apps: sanitizeOpenRouterPeriods(trends.openrouter_trends.apps, isExcludedUrl),
        models: sanitizeOpenRouterPeriods(trends.openrouter_trends.models, isExcludedUrl),
      }
    : trends.openrouter_trends;

  return {
    ...trends,
    coverage: {
      ...trends.coverage,
      repositories_tracked: Math.max(
        0,
        (trends.coverage?.repositories_tracked ?? projects.length) - removedProjects,
      ),
    },
    projects,
    ...(trends.demo_trends && demos
      ? {
          demo_trends: {
            ...trends.demo_trends,
            demos_tracked: Math.max(0, trends.demo_trends.demos_tracked - demos.removed),
            demos: demos.rows,
          },
        }
      : {}),
    ...(trends.app_trends && apps
      ? {
          app_trends: {
            ...trends.app_trends,
            apps_tracked: Math.max(0, trends.app_trends.apps_tracked - apps.removed),
            apps: apps.rows,
          },
        }
      : {}),
    ...(trends.model_trends && models
      ? {
          model_trends: {
            ...trends.model_trends,
            models_tracked: Math.max(0, trends.model_trends.models_tracked - models.removed),
            models: models.rows,
          },
        }
      : {}),
    ...(openrouter ? { openrouter_trends: openrouter } : {}),
  };
}

function sanitizeOpenRouterPeriods(
  periods: NonNullable<RadarTrendsReport["openrouter_trends"]>["apps"],
  isExcludedUrl: (url?: string | null) => boolean,
) {
  if (!periods) return periods;
  const result: Record<string, unknown> = {};
  for (const [period, data] of Object.entries(periods)) {
    if (!data) {
      result[period] = data;
      continue;
    }
    const rows = (data.rows ?? [])
      .filter(
        (row) =>
          !isExcludedUrl(row.url) &&
          !isExcludedUrl(row.website_url) &&
          !isAccountResaleListing({
            name: row.name,
            description: row.description,
            url: row.url,
            homepage: row.website_url,
            tags: row.categories,
          }),
      )
      .map((row, index) => ({ ...row, rank: index + 1 }));
    result[period] = { ...data, rows };
  }
  return result as typeof periods;
}

export async function getTrendsReport(): Promise<RadarTrendsReport | null> {
  const trends = await loadTrendsReport();
  return trends ? sanitizeTrendsReport(trends) : null;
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
  return {
    ...sanitizeRadarReport(report),
    trends: trends ? sanitizeTrendsReport(trends, resaleItemUrls(report)) : null,
  };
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
 * The full (trust-sanitized) report is served by /api/radar and RSS.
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
  extraUnusedFields: readonly string[] = [],
): RadarReport["items"][number] {
  let slim: Record<string, unknown> | null = null;
  const source = item as unknown as Record<string, unknown>;
  const extra = Array.isArray(extraUnusedFields) ? extraUnusedFields : [];
  for (const field of [...CLIENT_UNUSED_ITEM_FIELDS, ...extra]) {
    if (field in source) {
      slim ??= { ...source };
      delete slim[field];
    }
  }
  return (slim ?? item) as RadarReport["items"][number];
}

/**
 * Observations shipped to leaderboard pages. Daily change needs the last two
 * snapshots and the sparkline is a visual summary, so a month of history is
 * plenty; without a cap this payload grows by one observation per tracked
 * record every day, forever.
 */
const LEADERBOARD_OBSERVATION_LIMIT = 31;

/**
 * Catalog pages (Explore/Watchlist) only look trend projects up by catalog
 * item URL for the compare view, whose summary reads the first and latest
 * numeric star observations (plus change_7d). Keeping just those preserves
 * the summary exactly while dropping the other ~500 tracked projects and
 * the middle of each history.
 */
function slimCatalogProject(project: RadarProjectTrend): RadarProjectTrend {
  const observations = project.observations ?? [];
  const numeric = observations.filter((entry) => typeof entry?.stars === "number");
  const keep = new Set(
    [observations[0], numeric[0], numeric[numeric.length - 1], observations[observations.length - 1]]
      .filter(Boolean),
  );
  return {
    ...project,
    observations: observations
      .filter((entry) => keep.has(entry))
      .map((entry) => ({ date: entry.date, stars: entry.stars, forks: null })),
    change_7d: project.change_7d ? { ...project.change_7d, forks: null } : null,
    change_30d: null,
  };
}

function catalogTrends(report: RadarReport): RadarTrendsReport | null {
  const trends = report.trends;
  if (!trends) return null;
  const itemUrls = new Set(
    report.items
      .map((item) => canonicalGithubUrl(item.url))
      .filter((url): url is string => Boolean(url)),
  );
  return {
    schema_version: trends.schema_version,
    generated_at: trends.generated_at,
    coverage: trends.coverage,
    minimum_window_days: trends.minimum_window_days,
    projects: trends.projects
      .filter((project) => {
        const key = canonicalGithubUrl(project.url);
        return key !== null && itemUrls.has(key);
      })
      .map(slimCatalogProject),
    ...(trends.model_trends
      ? {
          model_trends: {
            ...trends.model_trends,
            // Catalog entities only need the latest observation (all-time
            // downloads for popularity sorting); change windows are
            // leaderboard-only data.
            models: trends.model_trends.models.map((model) => ({
              ...model,
              observations: model.observations.slice(-1),
              change_7d: null,
              change_30d: null,
            })),
          },
        }
      : {}),
    ...(trends.openrouter_trends ? { openrouter_trends: trends.openrouter_trends } : {}),
  };
}

/**
 * Trending ranks every tracked record client-side across day/week/month
 * tabs, so no records can be dropped without changing counts and rankings.
 * Trim instead what ranking never reads: the two unused metrics on each
 * app observation, and history beyond a month. Fork counts stay where
 * ranking reads them for anomalous-growth dampening (Trust Pack 2):
 * the change windows, plus the last few observations for the day tab.
 */
function leaderboardTrends(report: RadarReport): RadarTrendsReport | null {
  const trends = report.trends;
  if (!trends) return null;
  const cap = <T,>(observations: T[] | undefined): T[] =>
    (observations ?? []).slice(-LEADERBOARD_OBSERVATION_LIMIT);
  return {
    ...trends,
    projects: trends.projects.map((project) => {
      const observations = cap(project.observations);
      return {
        ...project,
        observations: observations.map((entry, index) => ({
          date: entry.date,
          stars: entry.stars,
          forks: index >= observations.length - 3 ? entry.forks : null,
        })),
        change_7d: project.change_7d ?? null,
        change_30d: project.change_30d ?? null,
      };
    }),
    ...(trends.demo_trends
      ? {
          demo_trends: {
            ...trends.demo_trends,
            demos: trends.demo_trends.demos.map((demo) => ({
              ...demo,
              observations: cap(demo.observations),
            })),
          },
        }
      : {}),
    ...(trends.app_trends
      ? {
          app_trends: {
            ...trends.app_trends,
            apps: trends.app_trends.apps.map((app) => ({
              ...app,
              observations: cap(app.observations).map(
                (entry) =>
                  ({ date: entry.date, [app.metric]: entry[app.metric] }) as unknown as AppTrendObservation,
              ),
              change_7d: app.change_7d
                ? {
                    ...app.change_7d,
                    likes: app.metric === "likes" ? app.change_7d.likes : null,
                    points: app.metric === "points" ? app.change_7d.points : null,
                    stars: app.metric === "stars" ? app.change_7d.stars : null,
                  }
                : null,
              change_30d: app.change_30d
                ? {
                    ...app.change_30d,
                    likes: app.metric === "likes" ? app.change_30d.likes : null,
                    points: app.metric === "points" ? app.change_30d.points : null,
                    stars: app.metric === "stars" ? app.change_30d.stars : null,
                  }
                : null,
            })),
          },
        }
      : {}),
    ...(trends.model_trends
      ? {
          model_trends: {
            ...trends.model_trends,
            models: trends.model_trends.models.map((model) => ({
              ...model,
              observations: cap(model.observations),
            })),
          },
        }
      : {}),
  };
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
 *   - Account-resale listings are dropped here too (defense in depth for
 *     callers passing a raw report), with `total` adjusted by the number
 *     removed so Explore counts stay consistent with the items shown.
 */
export function slimRadarReportForClient(
  report: RadarReport | null,
  options: {
    includeFullTrends?: boolean;
    includeTopDiscoveries?: boolean;
    includeExploreModels?: boolean;
    /**
     * Page-scoped trend trimming. "catalog" (Explore/Watchlist) ships only
     * compare-relevant project rows and latest model observations;
     * "leaderboards" (Trending) keeps every record but caps history and
     * drops fields ranking never reads. Prefer this over includeFullTrends,
     * which serializes the entire trends report into the page.
     */
    trendScope?: "catalog" | "leaderboards";
  } = {},
): RadarReport | null {
  if (!report) return null;
  const excludedUrls = resaleItemUrls(report);
  report = {
    ...sanitizeRadarReport(report),
    trends: report.trends ? sanitizeTrendsReport(report.trends, excludedUrls) : report.trends,
  };
  const trends = report.trends
    ? options.trendScope === "catalog"
      ? catalogTrends(report)
      : options.trendScope === "leaderboards"
        ? leaderboardTrends(report)
        : options.includeFullTrends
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
      ? report.top_discoveries.map((item) => slimItemForClient(item))
      : [],
    sections: [],
    // Trending never renders audience evidence (Explore/Watchlist cards do);
    // it is the single heaviest item field, and a tool saved from Trending
    // gets it backfilled from the catalog on the Watchlist page.
    items: report.items.map((item) =>
      slimItemForClient(
        item,
        options.trendScope === "leaderboards" ? ["audience_evidence"] : [],
      ),
    ),
    trends,
  };
}
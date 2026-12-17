import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fetchPublicJson, fetchPublicText } from "./shared/http.ts";
import {
  applyOpenRouterAppMetadata,
  buildOpenRouterAppIndex,
  extractHtmlMetaDescription,
  type OpenRouterAppMetadata,
} from "../lib/openrouter-apps.ts";
import {
  applyOpenRouterMetadata,
  buildOpenRouterModelIndex,
  lookupOpenRouterModelMetadata,
  parseOpenRouterEndpointsMetadata,
  type OpenRouterModelMetadata,
} from "../lib/openrouter-models.ts";
import type {
  OpenRouterPeriodData,
  OpenRouterTrendPeriod,
  OpenRouterTrendsReport,
  OpenRouterUsageRow,
} from "../types/radar.ts";

const API_ROOT = "https://openrouter.ai/api/v1/datasets";
const PERIODS: OpenRouterTrendPeriod[] = ["day", "week", "month"];
const MIN_MODEL_TOKENS = 1_000_000n;

type JsonFetcher = <T = unknown>(url: string, options?: Parameters<typeof fetchPublicJson>[1]) => Promise<T>;
type TextFetcher = (url: string, options?: Parameters<typeof fetchPublicText>[1]) => Promise<string>;

interface ApiMeta {
  as_of?: string;
  start_date?: string;
  end_date?: string;
}

interface AppsResponse {
  data?: Array<{
    app_id?: number;
    app_name?: string;
    rank?: number;
    total_tokens?: string | number;
    total_requests?: number;
  }>;
  meta?: ApiMeta;
}

interface ModelsResponse {
  data?: Array<{
    date?: string;
    model_permaslug?: string;
    total_tokens?: string | number;
  }>;
  meta?: ApiMeta;
}

interface DateWindow {
  start: string;
  end: string;
}

interface ModelWindow extends DateWindow {
  currentBucket: string;
  previousBucket: string;
  currentStart: string;
  currentEnd: string;
  previousStart: string;
  previousEnd: string;
}

function dateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addUtcDays(date: string, days: number): string {
  const timestamp = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(timestamp).toISOString().slice(0, 10);
}

function utcDate(year: number, month: number, day: number): string {
  return dateString(new Date(Date.UTC(year, month, day)));
}

function startOfMonth(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  return utcDate(parsed.getUTCFullYear(), parsed.getUTCMonth(), 1);
}

function endOfMonth(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  return utcDate(parsed.getUTCFullYear(), parsed.getUTCMonth() + 1, 0);
}

function latestCompletedDate(now: Date): string {
  return dateString(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 86_400_000));
}

function appWindow(period: OpenRouterTrendPeriod, endDate: string): DateWindow {
  const days = period === "day" ? 1 : period === "week" ? 7 : 30;
  return { start: addUtcDays(endDate, -(days - 1)), end: endDate };
}

function modelWindow(period: OpenRouterTrendPeriod, latestDate: string): ModelWindow {
  if (period === "day") {
    const previous = addUtcDays(latestDate, -1);
    return {
      start: previous,
      end: latestDate,
      currentBucket: latestDate,
      previousBucket: previous,
      currentStart: latestDate,
      currentEnd: latestDate,
      previousStart: previous,
      previousEnd: previous,
    };
  }

  if (period === "week") {
    const latestParsed = new Date(`${latestDate}T00:00:00Z`);
    const latestSunday = addUtcDays(latestDate, -latestParsed.getUTCDay());
    const currentStart = addUtcDays(latestSunday, -6);
    const previousStart = addUtcDays(currentStart, -7);
    const previousEnd = addUtcDays(currentStart, -1);
    return {
      start: previousStart,
      end: latestSunday,
      currentBucket: currentStart,
      previousBucket: previousStart,
      currentStart,
      currentEnd: latestSunday,
      previousStart,
      previousEnd,
    };
  }

  let currentEnd = endOfMonth(latestDate);
  if (currentEnd > latestDate) currentEnd = addUtcDays(startOfMonth(latestDate), -1);
  const currentStart = startOfMonth(currentEnd);
  const previousEnd = addUtcDays(currentStart, -1);
  const previousStart = startOfMonth(previousEnd);
  return {
    start: previousStart,
    end: currentEnd,
    currentBucket: currentStart,
    previousBucket: previousStart,
    currentStart,
    currentEnd,
    previousStart,
    previousEnd,
  };
}

function isCount(value: unknown): value is string | number {
  if (typeof value === "number") return Number.isSafeInteger(value) && value >= 0;
  return typeof value === "string" && /^\d+$/.test(value);
}

function countString(value: string | number): string {
  return String(value);
}

function apiError(prefix: string, error: unknown): string {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return `${prefix}: ${message}`;
}

function safeAsOf(value: unknown): string | null {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) return null;
  return new Date(value).toISOString();
}

function sourceUrl(kind: "apps" | "models", id?: string): string {
  if (kind === "apps") return "https://openrouter.ai/apps";
  const slug = id?.split("/").map(encodeURIComponent).join("/");
  return slug ? `https://openrouter.ai/${slug}` : "https://openrouter.ai/rankings";
}

function getPeriodKey(period: OpenRouterTrendPeriod, date: string): string {
  if (period === "month") return startOfMonth(date);
  if (period === "week") {
    const parsed = new Date(`${date}T00:00:00Z`);
    return addUtcDays(date, -((parsed.getUTCDay() + 6) % 7));
  }
  return date;
}

async function collectAppPeriod(
  period: OpenRouterTrendPeriod,
  endDate: string,
  apiKey: string,
  fetchJson: JsonFetcher,
): Promise<OpenRouterPeriodData> {
  const window = appWindow(period, endDate);
  const params = new URLSearchParams({
    sort: "trending",
    start_date: window.start,
    end_date: window.end,
    limit: "10",
  });
  const response = await fetchJson<AppsResponse>(`${API_ROOT}/app-rankings?${params}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!response || !Array.isArray(response.data)) {
    throw new Error("OpenRouter app rankings returned an unexpected response.");
  }

  const rows: OpenRouterUsageRow[] = [];
  for (const item of response.data) {
    if (
      !item ||
      !Number.isSafeInteger(item.app_id) ||
      typeof item.app_name !== "string" ||
      !item.app_name.trim() ||
      !isCount(item.total_tokens) ||
      !Number.isSafeInteger(item.total_requests) ||
      (item.total_requests ?? -1) < 0
    ) continue;
    rows.push({
      id: String(item.app_id),
      name: item.app_name.trim(),
      url: sourceUrl("apps"),
      rank: Number.isSafeInteger(item.rank) && (item.rank ?? 0) > 0 ? item.rank! : rows.length + 1,
      total_tokens: countString(item.total_tokens),
      total_requests: item.total_requests,
    });
  }

  return {
    start_date: response.meta?.start_date ?? window.start,
    end_date: response.meta?.end_date ?? window.end,
    as_of: safeAsOf(response.meta?.as_of),
    rows,
  };
}

async function collectModelPeriod(
  period: OpenRouterTrendPeriod,
  latestDate: string,
  apiKey: string,
  fetchJson: JsonFetcher,
): Promise<OpenRouterPeriodData> {
  const window = modelWindow(period, latestDate);
  const params = new URLSearchParams({
    start_date: window.start,
    end_date: window.end,
    period,
  });
  const response = await fetchJson<ModelsResponse>(`${API_ROOT}/rankings-daily?${params}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!response || !Array.isArray(response.data)) {
    throw new Error("OpenRouter model rankings returned an unexpected response.");
  }

  const values = new Map<string, Map<string, string>>();
  for (const item of response.data) {
    if (
      !item ||
      typeof item.model_permaslug !== "string" ||
      item.model_permaslug === "other" ||
      !item.model_permaslug.includes("/") ||
      !isCount(item.total_tokens) ||
      typeof item.date !== "string"
    ) continue;
    const bucket = getPeriodKey(period, item.date);
    const byBucket = values.get(bucket) ?? new Map<string, string>();
    byBucket.set(item.model_permaslug, countString(item.total_tokens));
    values.set(bucket, byBucket);
  }

  const current = values.get(window.currentBucket) ?? new Map<string, string>();
  const previous = values.get(window.previousBucket) ?? new Map<string, string>();
  const comparable = [...current.entries()].flatMap(([id, total]) => {
    const prior = previous.get(id);
    if (!prior) return [];
    const currentCount = BigInt(total);
    const previousCount = BigInt(prior);
    const delta = currentCount - previousCount;
    if (delta <= 0n || previousCount === 0n || currentCount < MIN_MODEL_TOKENS) return [];
    return [{ id, total, prior, delta, currentCount, previousCount }];
  });
  comparable.sort((a, b) => {
    const left = a.delta * b.previousCount;
    const right = b.delta * a.previousCount;
    if (left !== right) return left > right ? -1 : 1;
    if (a.delta !== b.delta) return a.delta > b.delta ? -1 : 1;
    return a.id.localeCompare(b.id);
  });

  const rows = comparable.slice(0, 10).map((item, index): OpenRouterUsageRow => ({
    id: item.id,
    name: item.id,
    url: sourceUrl("models", item.id),
    rank: index + 1,
    total_tokens: item.total,
    previous_total_tokens: item.prior,
    delta_tokens: item.delta.toString(),
    growth_percent: Number((item.delta * 10_000n) / item.previousCount) / 100,
  }));

  return {
    start_date: window.currentStart,
    end_date: window.currentEnd,
    comparison_start_date: window.previousStart,
    comparison_end_date: window.previousEnd,
    as_of: safeAsOf(response.meta?.as_of),
    rows,
  };
}

/**
 * Adds OpenRouter's public model catalog details (context window and pricing)
 * to usage rows. The rankings dataset itself only exposes traffic counts, so
 * without this lookup model rows have no price or context information.
 */
export async function enrichOpenRouterReportMetadata<T extends {
  models: Partial<Record<OpenRouterTrendPeriod, OpenRouterPeriodData>>;
}>(
  report: T,
  fetchJson: JsonFetcher = fetchPublicJson,
): Promise<{ report: T; errors: string[] }> {
  const errors: string[] = [];
  const rows = Object.values(report.models).flatMap((period) => period?.rows ?? []);
  if (rows.length === 0) return { report, errors };

  let index = new Map<string, OpenRouterModelMetadata>();
  try {
    const payload = await fetchJson<unknown>("https://openrouter.ai/api/v1/models");
    index = buildOpenRouterModelIndex(payload);
  } catch (error) {
    errors.push(apiError("OpenRouter model catalog", error));
    return { report, errors };
  }

  const missingIds = [...new Set(
    rows
      .map((row) => row.id)
      .filter((id) => id && !lookupOpenRouterModelMetadata(index, id)),
  )];
  const endpointMetadata = new Map<string, OpenRouterModelMetadata>();
  await Promise.all(missingIds.map(async (id) => {
    try {
      const requestPath = id.split("/").map(encodeURIComponent).join("/");
      const payload = await fetchJson<unknown>(
        `https://openrouter.ai/api/v1/models/${requestPath}/endpoints`,
      );
      const metadata = parseOpenRouterEndpointsMetadata(payload);
      if (metadata) endpointMetadata.set(id, metadata);
    } catch {
      // Optional enrichment: ranking-only variants can lack a public catalog entry.
    }
  }));

  const enrichedModels: Partial<Record<OpenRouterTrendPeriod, OpenRouterPeriodData>> = {};
  for (const [period, data] of Object.entries(report.models) as Array<
    [OpenRouterTrendPeriod, OpenRouterPeriodData | undefined]
  >) {
    if (!data) continue;
    enrichedModels[period] = {
      ...data,
      rows: data.rows.map((row) => applyOpenRouterMetadata(
        row,
        lookupOpenRouterModelMetadata(index, row.id) ?? endpointMetadata.get(row.id),
      )),
    };
  }

  return { report: { ...report, models: enrichedModels }, errors };
}

/**
 * Adds app descriptions, categories, and canonical URLs from OpenRouter's
 * public app directory. The rankings dataset only exposes app ids and names,
 * so app rows would otherwise share one generic description.
 */
export async function enrichOpenRouterAppMetadata<T extends {
  apps: Partial<Record<OpenRouterTrendPeriod, OpenRouterPeriodData>>;
}>(
  report: T,
  fetchText: TextFetcher = fetchPublicText,
): Promise<{ report: T; errors: string[] }> {
  const errors: string[] = [];
  const rows = Object.values(report.apps).flatMap((period) => period?.rows ?? []);
  if (rows.length === 0) return { report, errors };

  let index = new Map<string, OpenRouterAppMetadata>();
  try {
    const html = await fetchText("https://openrouter.ai/apps", {
      timeoutMs: 20_000,
      headers: { Accept: "text/html" },
    });
    index = buildOpenRouterAppIndex(html);
  } catch (error) {
    errors.push(apiError("OpenRouter app directory", error));
    return { report, errors };
  }
  if (index.size === 0) {
    errors.push("OpenRouter app directory returned no app metadata.");
    return { report, errors };
  }

  // Apps without a directory summary can still have a usable website
  // description. Fetching is best effort and limited to the ranked rows.
  const missing = [...new Set(
    rows.filter((row) => row.id && !index.get(row.id)?.description).map((row) => row.id),
  )];
  const websiteDescriptions = new Map<string, string>();
  await Promise.all(missing.map(async (id) => {
    const websiteUrl = index.get(id)?.websiteUrl;
    if (!websiteUrl) return;
    try {
      const html = await fetchText(websiteUrl, {
        timeoutMs: 12_000,
        headers: { Accept: "text/html" },
      });
      const description = extractHtmlMetaDescription(html);
      if (description) websiteDescriptions.set(id, description);
    } catch {
      // Optional enrichment: some apps use private or unreachable URLs.
    }
  }));

  const enrichedApps: Partial<Record<OpenRouterTrendPeriod, OpenRouterPeriodData>> = {};
  for (const [period, data] of Object.entries(report.apps) as Array<
    [OpenRouterTrendPeriod, OpenRouterPeriodData | undefined]
  >) {
    if (!data) continue;
    enrichedApps[period] = {
      ...data,
      rows: data.rows.map((row) => {
        const applied = applyOpenRouterAppMetadata(row, index.get(row.id));
        const websiteDescription = applied.description ? undefined : websiteDescriptions.get(row.id);
        return websiteDescription ? { ...applied, description: websiteDescription } : applied;
      }),
    };
  }

  return { report: { ...report, apps: enrichedApps }, errors };
}

export async function collectOpenRouterUsage(options: {
  now?: Date;
  apiKey?: string;
  fetchJson?: JsonFetcher;
  fetchText?: TextFetcher;
} = {}): Promise<OpenRouterTrendsReport> {
  const now = options.now ?? new Date();
  const generatedAt = now.toISOString();
  const apiKey = (options.apiKey ?? process.env.OPENROUTER_API_KEY ?? "").trim();
  const empty = {
    schema_version: 1,
    generated_at: generatedAt,
    as_of: null,
    errors: [] as string[],
    apps: {} as OpenRouterTrendsReport["apps"],
    models: {} as OpenRouterTrendsReport["models"],
    app_attribution: null,
    model_attribution: null,
  };
  if (!apiKey) return { ...empty, status: "unconfigured" };

  const fetchJson = options.fetchJson ?? fetchPublicJson;
  const fetchText = options.fetchText ?? fetchPublicText;
  const latestDate = latestCompletedDate(now);
  const errors: string[] = [];
  const [appResults, modelResults] = await Promise.all([
    Promise.all(PERIODS.map(async (period) => {
      try {
        return { period, result: await collectAppPeriod(period, latestDate, apiKey, fetchJson) };
      } catch (error) {
        errors.push(apiError(`OpenRouter apps (${period})`, error));
        return { period, result: null };
      }
    })),
    Promise.all(PERIODS.map(async (period) => {
      try {
        return { period, result: await collectModelPeriod(period, latestDate, apiKey, fetchJson) };
      } catch (error) {
        errors.push(apiError(`OpenRouter models (${period})`, error));
        return { period, result: null };
      }
    })),
  ]);

  const apps: OpenRouterTrendsReport["apps"] = {};
  const models: OpenRouterTrendsReport["models"] = {};
  for (const { period, result } of appResults) if (result) apps[period] = result;
  for (const { period, result } of modelResults) if (result) models[period] = result;
  const asOfs = [...Object.values(apps), ...Object.values(models)]
    .flatMap((entry) => entry.as_of ? [entry.as_of] : [])
    .sort();
  const asOf = asOfs.at(-1) ?? null;
  const completedPeriods = Object.keys(apps).length + Object.keys(models).length;
  const status: OpenRouterTrendsReport["status"] = completedPeriods === PERIODS.length * 2
    ? "available"
    : completedPeriods > 0
      ? "partial"
      : "unavailable";

  const baseReport: OpenRouterTrendsReport = {
    ...empty,
    status,
    as_of: asOf,
    errors,
    apps,
    models,
    app_attribution: asOf ? `Source: OpenRouter (openrouter.ai/apps), as of ${asOf}.` : null,
    model_attribution: asOf ? `Source: OpenRouter (openrouter.ai/rankings), as of ${asOf}.` : null,
  };
  const [enrichedModels, enrichedApps] = await Promise.all([
    enrichOpenRouterReportMetadata(baseReport, fetchJson),
    enrichOpenRouterAppMetadata(baseReport, fetchText),
  ]);
  return {
    ...enrichedModels.report,
    apps: enrichedApps.report.apps,
    errors: [...errors, ...enrichedModels.errors, ...enrichedApps.errors],
  };
}

export async function saveOpenRouterUsageReport(
  report: OpenRouterTrendsReport,
  outputPath = "reports/openrouter.json",
): Promise<string> {
  const resolvedPath = path.resolve(outputPath);
  await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
  await fs.writeFile(resolvedPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  return resolvedPath;
}

async function main(): Promise<void> {
  const report = await collectOpenRouterUsage();
  const outputPath = await saveOpenRouterUsageReport(report);
  console.log(`Saved OpenRouter usage report (${report.status}) to ${outputPath}.`);
  for (const error of report.errors) console.warn(error);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}

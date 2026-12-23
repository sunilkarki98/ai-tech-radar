import type {
  DiscoveredTool,
  ToolDiscoveryReport,
  ToolDiscoverySource,
} from "@/types/radar";
import { fetchReportWithFallback } from "./fetch-report.ts";
import { isManagedAppIconUrl } from "./app-icon-url.ts";
import { isAccountResaleListing } from "./trust-filter.ts";

const TOOLS_REPORT_URL =
  process.env.TOOLS_REPORT_URL ??
  "https://raw.githubusercontent.com/sunilkarki98/ai-tech-radar/main/reports/tools.json";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isDiscoverySource(value: unknown): value is ToolDiscoverySource {
  if (!isRecord(value)) return false;
  if (
    value.type !== "github" &&
    value.type !== "hacker_news" &&
    value.type !== "huggingface" &&
    value.type !== "product_hunt" &&
    value.type !== "web"
  ) {
    return false;
  }
  return value.url === null || value.url === undefined || isHttpUrl(value.url);
}

export function isDiscoveredTool(value: unknown): value is DiscoveredTool {
  if (!isRecord(value)) return false;
  if (
    typeof value.name !== "string" ||
    !value.name.trim() ||
    typeof value.description !== "string" ||
    !isHttpUrl(value.url) ||
    (value.icon_url !== undefined && !isManagedAppIconUrl(value.icon_url)) ||
    (value.author !== undefined && (typeof value.author !== "string" || !value.author.trim())) ||
    !Array.isArray(value.categories) ||
    !value.categories.every((entry) => typeof entry === "string") ||
    !Array.isArray(value.discovery_sources) ||
    value.discovery_sources.length === 0 ||
    !value.discovery_sources.every(isDiscoverySource) ||
    !isRecord(value.verification) ||
    value.verification.status !== "verified" ||
    typeof value.verification.method !== "string" ||
    typeof value.verification.verified_at !== "string"
  ) {
    return false;
  }

  if (
    value.source_urls !== undefined &&
    (!Array.isArray(value.source_urls) || !value.source_urls.every(isHttpUrl))
  ) {
    return false;
  }

  if (value.signals !== undefined) {
    if (!isRecord(value.signals)) return false;
    const signals = value.signals;
    if (
      ["stars", "forks", "points", "comments", "likes"].some(
        (key) => signals[key] !== undefined && typeof signals[key] !== "number",
      ) ||
      (signals.updated_at !== undefined && typeof signals.updated_at !== "string") ||
      (signals.topics !== undefined &&
        (!Array.isArray(signals.topics) ||
          !signals.topics.every((topic) => typeof topic === "string")))
    ) {
      return false;
    }
  }

  for (const dateField of ["published_at", "repository_created_at"]) {
    const dateValue = value[dateField];
    if (dateValue !== undefined && dateValue !== null && typeof dateValue !== "string") {
      return false;
    }
  }

  return true;
}

export function validateToolsReport(value: unknown): ToolDiscoveryReport {
  if (
    !isRecord(value) ||
    typeof value.schema_version !== "number" ||
    value.schema_version < 2 ||
    typeof value.generated_at !== "string" ||
    !Array.isArray(value.items) ||
    typeof value.verification_note !== "string"
  ) {
    throw new Error("Tool discovery report has an unexpected shape.");
  }

  const validItems = value.items.filter(isDiscoveredTool);
  if (value.items.length > 0 && validItems.length === 0) {
    throw new Error("Tool discovery report contains no valid entries.");
  }

  // Trust Pack, read-side: already-collected resale listings are dropped at
  // load so Explore apps, category/source hubs, sitemap and profiles are
  // clean immediately; the collector also filters new candidates at source.
  // `total` below is recomputed from the filtered items.
  const items = validItems.filter(
    (tool) =>
      !isAccountResaleListing({
        name: tool.name,
        description: tool.description,
        url: tool.url,
        topics: tool.signals?.topics,
        tags: tool.categories,
      }),
  );

  const sources = Array.isArray(value.sources)
    ? value.sources.filter((source): source is { name: string; status: "available" | "partial" } => {
        return (
          isRecord(source) &&
          typeof source.name === "string" &&
          (source.status === "available" || source.status === "partial")
        );
      })
    : [];

  return {
    schema_version: value.schema_version,
    generated_at: value.generated_at,
    total: items.length,
    sources,
    sources_unavailable: Array.isArray(value.sources_unavailable)
      ? value.sources_unavailable.filter((entry): entry is string => typeof entry === "string")
      : [],
    verification_note: value.verification_note,
    items,
  };
}

function isLocalNewer(localTimestamp?: string | null, remoteTimestamp?: string | null): boolean {
  const localMs = localTimestamp ? Date.parse(localTimestamp) : NaN;
  const remoteMs = remoteTimestamp ? Date.parse(remoteTimestamp) : NaN;
  return Number.isFinite(localMs) && (!Number.isFinite(remoteMs) || localMs > remoteMs);
}

export async function getToolsReport(): Promise<ToolDiscoveryReport | null> {
  return fetchReportWithFallback<ToolDiscoveryReport>({
    remoteUrl: TOOLS_REPORT_URL,
    localPath: "reports/tools.json",
    validate: validateToolsReport,
    isEmpty: (r) => r.items.length === 0,
    isLocalNewer,
    getTimestamp: (r) => r.generated_at,
    revalidate: 300,
    timeoutMs: 5000,
    context: "tool discovery report",
  });
}
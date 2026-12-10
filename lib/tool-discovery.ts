import { readFile } from "node:fs/promises";
import path from "node:path";
import type {
  DiscoveredTool,
  ToolDiscoveryReport,
  ToolDiscoverySource,
} from "@/types/radar";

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
    (value.icon_url !== undefined &&
      (typeof value.icon_url !== "string" ||
        !/^\/app-icons\/[a-f0-9]{24}\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i.test(value.icon_url))) ||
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

  const items = value.items.filter(isDiscoveredTool);
  if (value.items.length > 0 && items.length === 0) {
    throw new Error("Tool discovery report contains no valid entries.");
  }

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

async function readLocalToolsReport(): Promise<ToolDiscoveryReport | null> {
  try {
    const localPath = path.join(process.cwd(), "reports", "tools.json");
    const raw = await readFile(localPath, "utf8");
    return validateToolsReport(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function getToolsReport(): Promise<ToolDiscoveryReport | null> {
  const localReport = await readLocalToolsReport();

  try {
    const response = await fetch(TOOLS_REPORT_URL, {
      next: { revalidate: 300 },
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error("Tool discovery report request failed: " + response.status);
    }

    const remoteReport = validateToolsReport(await response.json());
    if (remoteReport.items.length === 0 && (localReport?.items.length ?? 0) > 0) {
      console.warn("Remote tool discovery report is empty; using the bundled report.");
      return localReport;
    }
    if (localReport) {
      const localTs = Date.parse(localReport.generated_at);
      const remoteTs = Date.parse(remoteReport.generated_at);
      if (!Number.isNaN(localTs) && (Number.isNaN(remoteTs) || localTs > remoteTs)) {
        return localReport;
      }
    }
    return remoteReport;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(`Remote tool discovery report unavailable (${reason}); falling back to local reports/tools.json.`);

    if (localReport) return localReport;
    console.error("Unable to load the tool discovery report.");
    return null;
  }
}

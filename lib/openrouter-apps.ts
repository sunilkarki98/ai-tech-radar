import type { OpenRouterUsageRow } from "../types/radar.ts";

export interface OpenRouterAppMetadata {
  id: string;
  name: string;
  description?: string;
  /** Canonical app website from OpenRouter's app directory. */
  websiteUrl?: string;
  /** OpenRouter's own app profile/directory URL. */
  appUrl?: string;
  categories: string[];
}

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function cleanText(value: unknown, limit = 420): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/https?:\/\/[^\s"'<>]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return undefined;
  if (cleaned.length <= limit) return cleaned;
  return `${cleaned.slice(0, limit - 1).trimEnd()}…`;
}

function httpUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined;
    if (parsed.username || parsed.password) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function extractBalancedObject(source: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  return null;
}

function decodeRscChunks(html: string): string {
  const chunks: string[] = [];
  const pattern = /self\.__next_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    try {
      chunks.push(JSON.parse(match[1]) as string);
    } catch {
      // Ignore malformed RSC chunks and keep the remaining payloads.
    }
  }
  return chunks.length > 0 ? chunks.join("\n") : html;
}

function appFromRecord(raw: UnknownRecord): OpenRouterAppMetadata | null {
  const id = typeof raw.id === "number" || typeof raw.id === "string" ? String(raw.id) : "";
  const name = typeof raw.title === "string" ? raw.title.trim() : "";
  if (!id || !name) return null;
  const originUrl = httpUrl(raw.origin_url);
  const mainUrl = httpUrl(raw.main_url);
  const websiteUrl = originUrl ?? mainUrl;
  const slug = typeof raw.slug === "string" && raw.slug.trim() ? raw.slug.trim() : "";
  const appUrl = slug
    ? `https://openrouter.ai/apps/${encodeURIComponent(slug)}`
    : websiteUrl
      ? `https://openrouter.ai/apps/url/${encodeURIComponent(websiteUrl)}`
      : undefined;
  const categories = Array.isArray(raw.categories)
    ? [...new Set(raw.categories.filter((entry): entry is string => typeof entry === "string" && Boolean(entry.trim())).map((entry) => entry.trim()))]
    : [];
  return {
    id,
    name,
    ...(cleanText(raw.description) ? { description: cleanText(raw.description) } : {}),
    ...(websiteUrl ? { websiteUrl } : {}),
    ...(appUrl ? { appUrl } : {}),
    categories,
  };
}

function extractAppsFromText(source: string, index: Map<string, OpenRouterAppMetadata>): void {
  const appPattern = /"app"\s*:\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = appPattern.exec(source))) {
    const objectStart = match.index + match[0].length - 1;
    const rawObject = extractBalancedObject(source, objectStart);
    if (!rawObject) continue;
    try {
      const parsed = asRecord(JSON.parse(rawObject));
      const app = parsed ? appFromRecord(parsed) : null;
      if (!app) continue;
      const existing = index.get(app.id);
      index.set(app.id, {
        ...existing,
        ...app,
        description: app.description ?? existing?.description,
        websiteUrl: app.websiteUrl ?? existing?.websiteUrl,
        appUrl: app.appUrl ?? existing?.appUrl,
        categories: app.categories.length > 0 ? app.categories : existing?.categories ?? [],
      });
    } catch {
      // Skip malformed app objects rather than failing the whole catalog.
    }
  }
}

/**
 * Parse OpenRouter's public app directory page. The page embeds the same app
 * records the marketplace renders as RSC JSON, including descriptions,
 * categories, and canonical app URLs that the rankings dataset omits.
 */
export function buildOpenRouterAppIndex(html: string): Map<string, OpenRouterAppMetadata> {
  const index = new Map<string, OpenRouterAppMetadata>();
  if (!html) return index;
  extractAppsFromText(decodeRscChunks(html), index);
  if (index.size === 0) {
    extractAppsFromText(html.replace(/\\"/g, '"'), index);
  }
  return index;
}

/** Extract a usable meta description from an app's public website. */
export function extractHtmlMetaDescription(html: string): string | undefined {
  if (!html) return undefined;
  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of metaTags) {
    const key = /\b(?:name|property)=["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    if (key !== "description" && key !== "og:description" && key !== "twitter:description") continue;
    const content = /\bcontent=["']([^"']*)["']/i.exec(tag)?.[1];
    let cleaned = cleanText(content);
    if (!cleaned) continue;
    cleaned = cleaned
      .replace(/\s*Contribute to .*? development by creating an account on GitHub\.?$/i, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) continue;
    if (/^github is where people build software/i.test(cleaned)) continue;
    return cleaned.length > 420 ? `${cleaned.slice(0, 419).trimEnd()}…` : cleaned;
  }
  return undefined;
}

export function applyOpenRouterAppMetadata(
  row: OpenRouterUsageRow,
  metadata: OpenRouterAppMetadata | undefined,
): OpenRouterUsageRow {
  if (!metadata) return row;
  const publicUrl = metadata.websiteUrl ?? metadata.appUrl;
  return {
    ...row,
    ...(publicUrl ? { url: publicUrl } : {}),
    ...(metadata.description ? { description: metadata.description } : {}),
    ...(metadata.websiteUrl ? { website_url: metadata.websiteUrl } : {}),
    ...(metadata.appUrl ? { app_url: metadata.appUrl } : {}),
    ...(metadata.categories.length > 0 ? { categories: metadata.categories } : {}),
  };
}

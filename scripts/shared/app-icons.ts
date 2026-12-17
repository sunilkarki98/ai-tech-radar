import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { DiscoveredTool } from "../../types/radar.ts";
import { isManagedAppIconUrl } from "../../lib/app-icon-url.ts";
import {
  fetchPublicResource,
  mapWithConcurrency,
  parseManifestIconUrls,
  type PageMetadata,
} from "./http.ts";
import {
  createHuggingFaceAvatarResolver,
  huggingFaceModelOwner,
  huggingFaceSpaceOwner,
  type HuggingFaceAvatarResolver,
} from "./huggingface-avatars.ts";

const MAX_ICON_BYTES = 256_000;
const MAX_MANIFEST_BYTES = 128_000;
const ICON_RESOLUTION_TIMEOUT_MS = 10_000;
const ICON_CONTENT_TYPES = [
  "image/avif",
  "image/bmp",
  "image/gif",
  "image/ico",
  "image/jpeg",
  "image/png",
  "image/svg+xml",
  "image/vnd.microsoft.icon",
  "image/webp",
  "image/x-icon",
] as const;
const MANIFEST_CONTENT_TYPES = [
  "application/json",
  "application/manifest+json",
  "text/json",
  "text/plain",
] as const;
const ICON_EXTENSION_BY_TYPE: Record<string, string> = {
  "image/avif": "avif",
  "image/bmp": "bmp",
  "image/gif": "gif",
  "image/ico": "ico",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/svg+xml": "svg",
  "image/vnd.microsoft.icon": "ico",
  "image/webp": "webp",
  "image/x-icon": "ico",
};
const SHARED_PLATFORM_HOSTS = [
  "github.com",
  "huggingface.co",
  "news.ycombinator.com",
  "openrouter.ai",
  "producthunt.com",
];

export interface AppIconHints extends Pick<
  PageMetadata,
  "icon_urls" | "manifest_url" | "apple_touch_icon_urls"
> {
  page_url: string;
}

export interface ToolWithIconHints extends DiscoveredTool {
  icon_hints?: AppIconHints;
}

function isManagedIconPath(value: unknown): value is string {
  return isManagedAppIconUrl(value);
}

function isSharedPlatform(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return SHARED_PLATFORM_HOSTS.some((platform) => host === platform || host.endsWith(`.${platform}`));
  } catch {
    return true;
  }
}

function faviconFallback(pageUrl: string): string | null {
  try {
    const page = new URL(pageUrl);
    if (page.protocol !== "https:" || isSharedPlatform(pageUrl)) return null;
    return new URL("/favicon.ico", page.origin).toString();
  } catch {
    return null;
  }
}

function appUrlKey(value: string): string {
  try {
    const url = new URL(value);
    url.hash = "";
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    url.pathname = url.pathname.replace(/\/+$/, "") || "/";
    return url.toString().replace(/\/$/, "");
  } catch {
    return value;
  }
}

function iconFilePath(iconDirectory: string, appUrl: string, extension: string): string {
  const key = createHash("sha256").update(appUrlKey(appUrl)).digest("hex").slice(0, 24);
  return path.join(iconDirectory, `${key}.${extension}`);
}

async function readPreviousIconPaths(reportPath: string): Promise<Map<string, string>> {
  try {
    const report = JSON.parse(await fs.readFile(reportPath, "utf8")) as {
      items?: Array<{ url?: unknown; icon_url?: unknown }>;
    };
    const paths = new Map<string, string>();
    for (const item of report.items ?? []) {
      if (typeof item.url !== "string" || !isManagedIconPath(item.icon_url)) continue;
      const key = appUrlKey(item.url);
      if (key) paths.set(key, item.icon_url);
    }
    return paths;
  } catch {
    return new Map();
  }
}

async function downloadIcon(
  iconUrl: string,
  appUrl: string,
  iconDirectory: string,
  timeoutMs: number,
): Promise<string | null> {
  if (timeoutMs <= 0) return null;
  const resource = await fetchPublicResource(iconUrl, {
    accept: "image/avif,image/webp,image/png,image/jpeg,image/gif,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,*/*;q=0.5",
    allowedContentTypes: ICON_CONTENT_TYPES,
    maxBytes: MAX_ICON_BYTES,
    timeoutMs: Math.min(3_500, timeoutMs),
  });
  if (!resource) return null;

  const extension = ICON_EXTENSION_BY_TYPE[resource.content_type];
  if (!extension) return null;

  const destination = iconFilePath(iconDirectory, appUrl, extension);
  const existing = await fs.readFile(destination).catch(() => null);
  if (!existing || !existing.equals(resource.bytes)) {
    const temporary = `${destination}.tmp`;
    await fs.writeFile(temporary, resource.bytes);
    await fs.rename(temporary, destination);
  }
  return `/app-icons/${path.basename(destination)}`;
}

async function resolveManifestIcons(manifestUrl: string, timeoutMs: number): Promise<string[]> {
  if (timeoutMs <= 0) return [];
  const resource = await fetchPublicResource(manifestUrl, {
    accept: "application/manifest+json,application/json,text/json,text/plain;q=0.9,*/*;q=0.5",
    allowedContentTypes: MANIFEST_CONTENT_TYPES,
    maxBytes: MAX_MANIFEST_BYTES,
    timeoutMs: Math.min(3_500, timeoutMs),
  });
  if (!resource) return [];
  return parseManifestIconUrls(new TextDecoder().decode(resource.bytes), resource.url);
}

async function resolveIconForTool(
  tool: ToolWithIconHints,
  iconDirectory: string,
  resolveAvatarUrl: HuggingFaceAvatarResolver,
): Promise<string | null> {
  const hints = tool.icon_hints;
  const deadline = Date.now() + ICON_RESOLUTION_TIMEOUT_MS;
  const tryCandidates = async (candidates: string[]) => {
    for (const candidate of new Set(candidates)) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) return null;
      const iconPath = await downloadIcon(candidate, tool.url, iconDirectory, remaining);
      if (iconPath) return iconPath;
    }
    return null;
  };

  const directIcon = await tryCandidates((hints?.icon_urls ?? []).slice(0, 2));
  if (directIcon) return directIcon;

  if (hints?.manifest_url) {
    const manifestIcon = await tryCandidates((await resolveManifestIcons(
      hints.manifest_url,
      deadline - Date.now(),
    )).slice(0, 2));
    if (manifestIcon) return manifestIcon;
  }

  const appleIcon = await tryCandidates((hints?.apple_touch_icon_urls ?? []).slice(0, 1));
  if (appleIcon) return appleIcon;

  const spaceOwner = huggingFaceSpaceOwner(hints?.page_url ?? tool.url) ??
    huggingFaceSpaceOwner(tool.url);
  if (spaceOwner) {
    const avatarUrl = await resolveAvatarUrl(spaceOwner).catch(() => null);
    if (avatarUrl) {
      const avatarIcon = await tryCandidates([avatarUrl]);
      if (avatarIcon) return avatarIcon;
    }
  }

  const fallback = faviconFallback(hints?.page_url ?? tool.url);
  if (fallback) return tryCandidates([fallback]);
  return null;
}

export interface CacheDiscoveredToolIconsOptions {
  publicDirectory?: string;
  reportPath?: string;
  resolveAvatarUrl?: HuggingFaceAvatarResolver;
}

export async function cacheDiscoveredToolIcons(
  tools: ToolWithIconHints[],
  options: CacheDiscoveredToolIconsOptions = {},
): Promise<number> {
  const publicDirectory = path.resolve(options.publicDirectory ?? "public");
  const reportPath = path.resolve(options.reportPath ?? "reports/tools.json");
  const iconDirectory = path.join(publicDirectory, "app-icons");
  await fs.mkdir(iconDirectory, { recursive: true });
  const previousIcons = await readPreviousIconPaths(reportPath);
  const resolveAvatarUrl = options.resolveAvatarUrl ?? createHuggingFaceAvatarResolver();

  await mapWithConcurrency(tools, 6, async (tool) => {
    const key = appUrlKey(tool.url);
    const previousIcon = key ? previousIcons.get(key) : undefined;
    const resolvedIcon = await resolveIconForTool(tool, iconDirectory, resolveAvatarUrl).catch(() => null);

    if (resolvedIcon) {
      tool.icon_url = resolvedIcon;
    } else if (previousIcon) {
      const previousFile = path.join(publicDirectory, previousIcon.slice(1));
      if (await fs.stat(previousFile).then(() => true).catch(() => false)) {
        tool.icon_url = previousIcon;
      } else {
        delete tool.icon_url;
      }
    } else {
      delete tool.icon_url;
    }

    delete tool.icon_hints;
  });

  const retainedFiles = new Set(
    tools
      .map((tool) => tool.icon_url)
      .filter(isManagedIconPath)
      .map((iconUrl) => path.basename(iconUrl)),
  );
  for (const iconFile of await readReferencedIconFiles(reportPath, publicDirectory)) {
    retainedFiles.add(iconFile);
  }
  const files = await fs.readdir(iconDirectory);
  await Promise.all(files
    .filter((file) => /^[a-f0-9]{24}\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i.test(file))
    .filter((file) => !retainedFiles.has(file))
    .map((file) => fs.rm(path.join(iconDirectory, file), { force: true })));

  return retainedFiles.size;
}

async function readReferencedIconFiles(reportPath: string, publicDirectory: string): Promise<Set<string>> {
  const files = new Set<string>();
  const reportsDirectory = path.dirname(reportPath);
  const candidates = [
    reportPath,
    path.join(reportsDirectory, "tools.json"),
    path.join(reportsDirectory, "latest.json"),
    path.join(reportsDirectory, "trends.json"),
  ];
  for (const directory of ["tool-snapshots", "model-snapshots"]) {
    const entries = await fs.readdir(path.join(reportsDirectory, directory)).catch(() => []);
    for (const entry of entries) {
      if (/^\d{4}-\d{2}-\d{2}\.json$/.test(entry)) {
        candidates.push(path.join(reportsDirectory, directory, entry));
      }
    }
  }
  for (const candidate of new Set(candidates)) {
    const text = await fs.readFile(candidate, "utf8").catch(() => null);
    if (!text) continue;
    for (const match of text.matchAll(/\/app-icons\/[a-f0-9]{24}\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)/gi)) {
      files.add(path.basename(match[0]));
    }
  }
  // Ensure the report directory itself exists in tests that only created temp folders.
  void publicDirectory;
  return files;
}

export interface HuggingFaceModelIconItem {
  id?: string;
  url?: string;
  author?: string;
  icon_url?: string;
}

export interface CacheHuggingFaceModelIconsOptions {
  publicDirectory?: string;
  resolveAvatarUrl?: HuggingFaceAvatarResolver;
  timeoutMs?: number;
}

/** Cache author avatars for Hugging Face model snapshot items. */
export async function cacheHuggingFaceModelIcons(
  items: HuggingFaceModelIconItem[],
  options: CacheHuggingFaceModelIconsOptions = {},
): Promise<number> {
  const publicDirectory = path.resolve(options.publicDirectory ?? "public");
  const iconDirectory = path.join(publicDirectory, "app-icons");
  await fs.mkdir(iconDirectory, { recursive: true });
  const resolveAvatarUrl = options.resolveAvatarUrl ?? createHuggingFaceAvatarResolver();
  const timeoutMs = options.timeoutMs ?? ICON_RESOLUTION_TIMEOUT_MS;
  let cachedCount = 0;

  await mapWithConcurrency(items, 6, async (item) => {
    const url = typeof item.url === "string" && item.url.trim()
      ? item.url.trim()
      : typeof item.id === "string" && item.id.trim()
        ? `https://huggingface.co/${item.id.trim()}`
        : null;
    const owner = (url ? huggingFaceModelOwner(url) : null) ??
      (typeof item.author === "string" && item.author.trim() ? item.author.trim() : null);
    let iconUrl: string | null = null;

    if (owner) {
      const avatarUrl = await resolveAvatarUrl(owner).catch(() => null);
      if (avatarUrl && url) {
        iconUrl = await downloadIcon(avatarUrl, url, iconDirectory, timeoutMs).catch(() => null);
      }
    }

    if (!iconUrl && typeof item.icon_url === "string" && isManagedIconPath(item.icon_url)) {
      const existing = await fs.stat(path.join(publicDirectory, item.icon_url.slice(1))).then(() => true).catch(() => false);
      if (existing) {
        iconUrl = item.icon_url;
      }
    }

    if (iconUrl) {
      item.icon_url = iconUrl;
      cachedCount += 1;
    } else {
      delete item.icon_url;
    }
  });

  return cachedCount;
}

import dns from "node:dns/promises";
import net from "node:net";

export const DEFAULT_USER_AGENT = "ai-tech-radar/1.0";
export const DISCOVERY_USER_AGENT = "ai-tech-radar-tool-discovery/1.0";
export const MAX_ATTEMPTS = 3;
export const DEFAULT_TIMEOUT_MS = 20_000;
export const PAGE_TIMEOUT_MS = 8_000;
export const MAX_PAGE_BYTES = 750_000;
export const MAX_REDIRECTS = 5;

export const RETRYABLE_HTTP_STATUS = new Set([429, 500, 502, 503, 504]);

export const BLOCKED_HOSTS = new Set([
  "news.ycombinator.com",
  "twitter.com",
  "x.com",
  "reddit.com",
  "youtube.com",
  "youtu.be",
  "linkedin.com",
  "facebook.com",
  "instagram.com",
  "discord.com",
  "t.me",
]);

export interface FetchJsonOptions {
  headers?: Record<string, string>;
  sendGitHubAuth?: boolean;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  useRunCache?: boolean;
}

export interface PageMetadata {
  page_title: string | null;
  page_description: string | null;
  site_name: string | null;
  canonical: string | null;
  url?: string;
  verified_at?: string;
}

export class HttpStatusError extends Error {
  status: number;
  headers: Headers;
  url: string;

  constructor(url: string, status: number, statusText: string, headers: Headers) {
    super(`HTTP Error ${status}: ${statusText} (${url})`);
    this.name = "HttpStatusError";
    this.status = status;
    this.headers = headers;
    this.url = url;
  }
}

let activeRunCache: Map<string, unknown> | null = null;
let searchPaceQueue: Promise<void> = Promise.resolve();
let lastGithubSearchAt = 0;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withRunJsonCache<T>(fn: () => Promise<T>): Promise<T> {
  activeRunCache = new Map();
  try {
    return await fn();
  } finally {
    activeRunCache = null;
  }
}

function getHeader(headers: Headers | Record<string, string> | undefined, name: string): string | null {
  if (!headers) return null;
  if (headers instanceof Headers) return headers.get(name);
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) return value;
  }
  return null;
}

/** Calculate a bounded retry delay in seconds, honoring Retry-After and rate-limit resets. */
export function retryDelaySeconds(
  attempt: number,
  headers?: Headers | Record<string, string>,
): number {
  const retryAfter = getHeader(headers, "retry-after");
  if (retryAfter) {
    const asSeconds = Number(retryAfter);
    if (Number.isFinite(asSeconds)) {
      return Math.min(15, Math.max(0, asSeconds));
    }
    const parsedDate = Date.parse(retryAfter);
    if (!Number.isNaN(parsedDate)) {
      return Math.min(15, Math.max(0, (parsedDate - Date.now()) / 1000));
    }
  }

  const resetAt = getHeader(headers, "x-ratelimit-reset");
  if (resetAt) {
    const parsed = Number(resetAt);
    if (Number.isFinite(parsed)) {
      return Math.min(15, Math.max(0, parsed - Date.now() / 1000));
    }
  }

  return Math.min(2 ** attempt, 8);
}

async function paceGithubSearch(url: string, sleepImpl: (ms: number) => Promise<void>): Promise<void> {
  if (!url.startsWith("https://api.github.com/search/")) return;
  const minIntervalMs = process.env.GITHUB_TOKEN ? 250 : 750;
  const previous = searchPaceQueue;
  let release!: () => void;
  searchPaceQueue = new Promise((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    const elapsed = Date.now() - lastGithubSearchAt;
    if (elapsed < minIntervalMs) {
      await sleepImpl(minIntervalMs - elapsed);
    }
    lastGithubSearchAt = Date.now();
  } finally {
    release();
  }
}

async function fetchWithRetry<T>(
  url: string,
  options: FetchJsonOptions,
  acceptDefault: string,
  parseBody: (response: Response) => Promise<T>,
): Promise<T> {
  const useCache = options.useRunCache ?? true;
  if (useCache && activeRunCache?.has(url)) {
    return activeRunCache.get(url) as T;
  }

  const sendGitHubAuth = options.sendGitHubAuth ?? true;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchFn = options.fetchImpl ?? fetch;
  const sleepFn = options.sleepImpl ?? defaultSleep;

  const headers: Record<string, string> = {
    "User-Agent": DEFAULT_USER_AGENT,
    Accept: acceptDefault,
    ...(options.headers ?? {}),
  };
  if (sendGitHubAuth && process.env.GITHUB_TOKEN && !headers.Authorization) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    try {
      await paceGithubSearch(url, sleepFn);
      const response = await fetchFn(url, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        throw new HttpStatusError(url, response.status, response.statusText, response.headers);
      }
      const data = await parseBody(response);
      if (useCache && activeRunCache) {
        activeRunCache.set(url, data);
      }
      return data;
    } catch (error) {
      const isHttp = error instanceof HttpStatusError;
      const rateLimited =
        isHttp &&
        error.status === 403 &&
        error.headers.get("x-ratelimit-remaining") === "0";
      const retryable = isHttp ? RETRYABLE_HTTP_STATUS.has(error.status) || rateLimited : true;
      if (!retryable || attempt === MAX_ATTEMPTS - 1) {
        throw error;
      }
      const delaySec = retryDelaySeconds(attempt, isHttp ? error.headers : undefined);
      await sleepFn(delaySec * 1000);
    }
  }
  throw new Error("Request failed without returning a response.");
}

export async function fetchJson<T = unknown>(
  url: string,
  options: FetchJsonOptions = {},
): Promise<T> {
  const sendGitHubAuth = options.sendGitHubAuth ?? true;
  return fetchWithRetry(
    url,
    options,
    sendGitHubAuth ? "application/vnd.github+json" : "application/json",
    (response) => response.json() as Promise<T>,
  );
}

export async function fetchPublicJson<T = unknown>(
  url: string,
  options: Omit<FetchJsonOptions, "sendGitHubAuth"> = {},
): Promise<T> {
  return fetchJson<T>(url, {
    ...options,
    sendGitHubAuth: false,
    headers: {
      "User-Agent": DISCOVERY_USER_AGENT,
      Accept: "application/json",
      ...(options.headers ?? {}),
    },
  });
}

export async function fetchPublicText(
  url: string,
  options: Omit<FetchJsonOptions, "sendGitHubAuth"> = {},
): Promise<string> {
  return fetchWithRetry(
    url,
    {
      ...options,
      sendGitHubAuth: false,
      headers: {
        "User-Agent": DISCOVERY_USER_AGENT,
        ...(options.headers ?? {}),
      },
    },
    "application/atom+xml,application/rss+xml,application/xml,text/xml;q=0.9,*/*;q=0.8",
    (response) => response.text(),
  );
}

/** Return a canonical HTTP(S) URL without credentials, tracking queries, or fragments. */
export function normalizeUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    const protocol = parsed.protocol.toLowerCase();
    if ((protocol !== "http:" && protocol !== "https:") || !parsed.hostname) return null;
    if (parsed.username || parsed.password) return null;
    let host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
    if (host.startsWith("www.")) host = host.slice(4);
    if (!host) return null;
    const defaultPort = protocol === "http:" ? "80" : "443";
    const portSuffix = parsed.port && parsed.port !== defaultPort ? `:${parsed.port}` : "";
    let pathname = (parsed.pathname || "/").replace(/\/{2,}/g, "/");
    if (pathname !== "/") pathname = pathname.replace(/\/+$/, "") || "/";
    return `${protocol}//${host}${portSuffix}${pathname}`;
  } catch {
    return null;
  }
}

function isGlobalIpAddress(ip: string): boolean {
  const cleaned = ip.replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();
  const kind = net.isIP(cleaned);
  if (kind === 4) {
    const octets = cleaned.split(".").map((n) => Number(n));
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 192 && b === 0 && (octets[2] === 0 || octets[2] === 2)) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a >= 224) return false;
    return true;
  }
  if (kind === 6) {
    if (cleaned.startsWith("::ffff:")) {
      return isGlobalIpAddress(cleaned.slice(7));
    }
    if (cleaned === "::" || cleaned === "::1") return false;
    if (cleaned.startsWith("fc") || cleaned.startsWith("fd")) return false;
    if (/^fe[89ab]/.test(cleaned)) return false;
    if (cleaned.startsWith("ff")) return false;
    return true;
  }
  return false;
}

export async function isPublicHost(hostname: string | null | undefined): Promise<boolean> {
  if (!hostname) return false;
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.+$/, "");
  if (!host || BLOCKED_HOSTS.has(host)) return false;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }
  if (net.isIP(host)) return isGlobalIpAddress(host);
  try {
    const records = await dns.lookup(host, { all: true });
    return records.length > 0 && records.every((record) => isGlobalIpAddress(record.address));
  } catch {
    return false;
  }
}

export function validateRedirectTarget(
  originalUrl: string,
  locationHeader: string,
): { destination: string; hostname: string } | null {
  try {
    const original = new URL(originalUrl);
    const resolved = new URL(locationHeader, original);
    const protocol = resolved.protocol.toLowerCase();
    if (protocol !== "http:" && protocol !== "https:") return null;
    if (original.protocol.toLowerCase() === "https:" && protocol !== "https:") return null;
    if (resolved.username || resolved.password || !resolved.hostname) return null;
    return { destination: resolved.toString(), hostname: resolved.hostname };
  } catch {
    return null;
  }
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(Number.parseInt(hex, 16)));
}

function cleanMetaValue(value: string | undefined, limit: number): string {
  if (!value) return "";
  const stripped = decodeHtmlEntities(value.replace(/<[^>]+>/g, " "));
  const collapsed = stripped.replace(/\s+/g, " ").trim();
  return collapsed.length > limit ? `${collapsed.slice(0, limit)}…` : collapsed;
}

function parseAttributes(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (const match of rawAttrs.matchAll(attrRe)) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
  }
  return attrs;
}

/** Parse title, OpenGraph/meta description, site name, and canonical link from HTML. */
export function parseHtmlMetadata(htmlText: string): PageMetadata {
  const titleMatch = htmlText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch ? cleanMetaValue(titleMatch[1], 180) || null : null;

  const meta: Record<string, string> = {};
  for (const match of htmlText.matchAll(/<meta\b([^>]*?)>/gi)) {
    const attrs = parseAttributes(match[1]);
    const key = (attrs.property || attrs.name || "").toLowerCase();
    const content = attrs.content;
    if (key && content && !(key in meta)) {
      meta[key] = cleanMetaValue(content, 500);
    }
  }

  let canonical: string | null = null;
  for (const match of htmlText.matchAll(/<link\b([^>]*?)>/gi)) {
    const attrs = parseAttributes(match[1]);
    const relTokens = (attrs.rel || "").toLowerCase().split(/\s+/);
    if (relTokens.includes("canonical") && attrs.href) {
      canonical = attrs.href;
      break;
    }
  }

  return {
    page_title: pageTitle,
    page_description: meta["og:description"] || meta.description || meta["twitter:description"] || null,
    site_name: meta["og:site_name"] || null,
    canonical,
  };
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string | null> {
  const reader = response.body?.getReader();
  if (!reader) {
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > maxBytes) return null;
    return new TextDecoder("utf-8", { fatal: false }).decode(buffer);
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(combined);
}

/** Fetch a bounded public HTML page with redirect SSRF guards and return published metadata. */
export async function verifyProductPage(
  url: string,
  options: { fetchImpl?: typeof fetch; hostCheckImpl?: (host: string) => Promise<boolean> } = {},
): Promise<PageMetadata | null> {
  const normalized = normalizeUrl(url);
  if (!normalized) return null;

  const hostCheck = options.hostCheckImpl ?? isPublicHost;
  const fetchFn = options.fetchImpl ?? fetch;

  let currentUrl = normalized;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const parsedHost = new URL(currentUrl).hostname;
    if (!(await hostCheck(parsedHost))) return null;

    try {
      const response = await fetchFn(currentUrl, {
        headers: {
          "User-Agent": DISCOVERY_USER_AGENT,
          Accept: "text/html,application/xhtml+xml;q=0.9",
        },
        redirect: "manual",
        signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) return null;
        const checked = validateRedirectTarget(currentUrl, location);
        if (!checked || !(await hostCheck(checked.hostname))) return null;
        currentUrl = checked.destination;
        continue;
      }

      if (response.status < 200 || response.status >= 300) return null;
      const contentType = (response.headers.get("content-type") || "").toLowerCase();
      if (contentType && !contentType.includes("html")) return null;

      const htmlText = await readBoundedText(response, MAX_PAGE_BYTES);
      if (htmlText === null) return null;

      const metadata = parseHtmlMetadata(htmlText);
      const finalUrl = normalizeUrl(currentUrl);
      let canonical = metadata.canonical
        ? normalizeUrl(new URL(metadata.canonical, currentUrl).toString())
        : null;
      if (canonical && finalUrl) {
        if (new URL(canonical).hostname !== new URL(finalUrl).hostname) {
          canonical = null;
        }
      }
      metadata.url = canonical || finalUrl || normalized;
      metadata.verified_at = new Date().toISOString();
      return metadata;
    } catch {
      return null;
    }
  }
  return null;
}

/** Map async tasks over an array using a bounded worker pool. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        const index = cursor;
        cursor += 1;
        if (index >= items.length) break;
        results[index] = await worker(items[index], index);
      }
    }),
  );
  return results;
}

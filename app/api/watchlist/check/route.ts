import { request as httpRequest } from "node:http";
import type { IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import type { DiscoveredTool, RadarItem } from "@/types/radar";
import { isAllowedOrigin } from "@/lib/request-origin";
import {
  buildDiscoveredToolFromWebSignal,
  buildRadarItemFromGithubApi,
  buildRadarItemFromGithubAtom,
  checkHuggingFaceModelUpdate,
  checkOpenRouterModelUpdate,
  extractWebAppSignal,
  isPublicIpAddress,
  isSafePublicHttpUrl,
  parseWatchlistTarget,
  type GithubReleasePayload,
  type GithubRepoPayload,
  type ModelCheckResult,
  type WatchlistTarget,
} from "@/lib/watchlist-checker";
import {
  BoundedTtlCache,
  SlidingWindowRateLimiter,
  buildPinnedRequestTarget,
  headersForRedirect,
  resolvePublicAddress,
} from "@/lib/watchlist-ssrf.server";

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
export const MAX_BATCH_TARGETS = 20;
const CHECK_CONCURRENCY = 4;
const MAX_BODY_BYTES = 512 * 1024;
const MAX_JSON_BYTES = 512 * 1024;
const REQUEST_TIMEOUT_MS = 6000;

export const runtime = "nodejs";

export interface WatchlistCheckEntryResult {
  requested: string;
  canonicalUrl?: string;
  ok: boolean;
  kind?: "repo" | "tool";
  item?: RadarItem;
  tool?: DiscoveredTool;
  error?: string;
}

const checkCache = new BoundedTtlCache<WatchlistCheckEntryResult>(MAX_CACHE_ENTRIES, CACHE_TTL_MS);
const rateLimiter = new SlidingWindowRateLimiter(30, 60_000);

function firstHeaderIp(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  return first || null;
}

function getClientIp(request: Request): string {
  return (
    firstHeaderIp(request.headers.get("x-vercel-forwarded-for")) ??
    firstHeaderIp(request.headers.get("cf-connecting-ip")) ??
    request.headers.get("x-real-ip")?.trim() ??
    firstHeaderIp(request.headers.get("x-forwarded-for")) ??
    "unknown"
  );
}

async function mapBounded<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

function requestPinnedUrl(
  url: URL,
  address: { address: string; family: 4 | 6 },
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const target = buildPinnedRequestTarget(url.toString(), address, isPublicIpAddress);
  const headers = Object.fromEntries(new Headers(init.headers).entries());
  headers.host = target.hostHeader;

  const options = {
    hostname: target.hostname,
    family: target.family,
    port: target.port,
    path: target.path,
    method: init.method ?? "GET",
    headers,
    agent: false,
    signal: AbortSignal.timeout(timeoutMs),
    ...(target.servername ? { servername: target.servername } : {}),
  };

  return new Promise((resolve, reject) => {
    const onResponse = (incoming: IncomingMessage) => {
      const responseHeaders = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
          for (const entry of value) responseHeaders.append(name, entry);
        } else {
          responseHeaders.set(name, value);
        }
      }

      const status = incoming.statusCode ?? 200;
      const body = status === 204 || status === 205 || status === 304
        ? null
        : Readable.toWeb(incoming) as ReadableStream<Uint8Array>;
      resolve(new Response(body, {
        status,
        statusText: incoming.statusMessage,
        headers: responseHeaders,
      }));
    };

    const request = url.protocol === "https:"
      ? httpsRequest(options, onResponse)
      : httpRequest(options, onResponse);
    request.on("error", reject);
    request.end();
  });
}

async function safeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  let currentUrl = url;
  let currentInit = init;
  for (let hop = 0; hop < 3; hop += 1) {
    if (!isSafePublicHttpUrl(currentUrl)) {
      throw new Error("Blocked unsafe or private URL target.");
    }
    const parsedUrl = new URL(currentUrl);
    const hopStartedAt = Date.now();
    const address = await resolvePublicAddress(
      parsedUrl.hostname,
      isPublicIpAddress,
      undefined,
      REQUEST_TIMEOUT_MS,
    );
    const remainingTimeout = REQUEST_TIMEOUT_MS - (Date.now() - hopStartedAt);
    if (remainingTimeout <= 0) throw new Error("URL check timed out.");
    const response = await requestPinnedUrl(parsedUrl, address, currentInit, remainingTimeout);
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return response;
      const resolved = new URL(location, currentUrl).toString();
      if (!isSafePublicHttpUrl(resolved)) {
        await response.body?.cancel().catch(() => undefined);
        throw new Error("Redirect target is not a public HTTP(S) host.");
      }
      if (parsedUrl.protocol === "https:" && new URL(resolved).protocol !== "https:") {
        await response.body?.cancel().catch(() => undefined);
        throw new Error("Blocked insecure HTTP downgrade redirect.");
      }
      await response.body?.cancel().catch(() => undefined);
      currentInit = {
        ...currentInit,
        headers: headersForRedirect(currentUrl, resolved, currentInit.headers),
      };
      currentUrl = resolved;
      continue;
    }
    return response;
  }
  throw new Error("Too many redirects while checking URL.");
}

async function readBoundedText(response: Response, maxBytes = MAX_BODY_BYTES): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        chunks.push(value.subarray(0, value.byteLength - (total - maxBytes)));
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  }

  return new TextDecoder().decode(Buffer.concat(chunks));
}

async function readBoundedJson<T>(response: Response): Promise<T> {
  const raw = await readBoundedText(response, MAX_JSON_BYTES);
  return JSON.parse(raw) as T;
}

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "ai-tech-radar-watchlist/1.0",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

async function checkGithubTargetViaAtom(
  requested: string,
  target: Extract<WatchlistTarget, { kind: "github" }>,
): Promise<WatchlistCheckEntryResult> {
  const releasesAtomUrl = `${target.canonicalUrl}/releases.atom`;
  const commitsAtomUrl = `${target.canonicalUrl}/commits.atom`;
  const headers = {
    Accept: "application/atom+xml, application/xml, text/html",
    "User-Agent": "ai-tech-radar-watchlist/1.0",
  };

  const [releasesRes, commitsRes, htmlRes] = await Promise.all([
    safeFetch(releasesAtomUrl, { headers }).catch(() => null),
    safeFetch(commitsAtomUrl, { headers }).catch(() => null),
    safeFetch(target.canonicalUrl, { headers: { Accept: "text/html" } }).catch(() => null),
  ]);

  if (
    (!releasesRes || !releasesRes.ok) &&
    (!commitsRes || !commitsRes.ok) &&
    (!htmlRes || !htmlRes.ok)
  ) {
    return {
      requested,
      canonicalUrl: target.canonicalUrl,
      ok: false,
      error: "GitHub API rate-limited and repository feeds were unavailable.",
    };
  }

  const releasesSignal =
    releasesRes && releasesRes.ok
      ? extractWebAppSignal({
          url: releasesAtomUrl,
          contentType: releasesRes.headers.get("content-type") ?? "application/atom+xml",
          body: await readBoundedText(releasesRes),
        })
      : null;

  const commitsSignal =
    commitsRes && commitsRes.ok
      ? extractWebAppSignal({
          url: commitsAtomUrl,
          contentType: commitsRes.headers.get("content-type") ?? "application/atom+xml",
          body: await readBoundedText(commitsRes),
        })
      : null;

  let description: string | null = null;
  if (htmlRes && htmlRes.ok) {
    const htmlSignal = extractWebAppSignal({
      url: target.canonicalUrl,
      contentType: "text/html",
      body: await readBoundedText(htmlRes),
    });
    description = htmlSignal.description;
  }

  return {
    requested,
    canonicalUrl: target.canonicalUrl,
    ok: true,
    kind: "repo",
    item: buildRadarItemFromGithubAtom({
      owner: target.owner,
      repo: target.repo,
      canonicalUrl: target.canonicalUrl,
      releasesSignal,
      commitsSignal,
      description,
    }),
  };
}

async function checkGithubTarget(
  requested: string,
  target: Extract<WatchlistTarget, { kind: "github" }>,
): Promise<WatchlistCheckEntryResult> {
  const repoUrl = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`;
  const releaseUrl = `${repoUrl}/releases/latest`;
  const headers = githubHeaders();

  const repoResponse = await safeFetch(repoUrl, { headers });
  if (repoResponse.status === 403 || repoResponse.status === 429) {
    await repoResponse.body?.cancel().catch(() => undefined);
    return checkGithubTargetViaAtom(requested, target);
  }
  if (!repoResponse.ok) {
    await repoResponse.body?.cancel().catch(() => undefined);
    return {
      requested,
      canonicalUrl: target.canonicalUrl,
      ok: false,
      error:
        repoResponse.status === 404
          ? "Repository not found or private on GitHub."
          : `GitHub returned status ${repoResponse.status}.`,
    };
  }

  const repoData = await readBoundedJson<GithubRepoPayload>(repoResponse);
  let releaseData: GithubReleasePayload | null = null;

  try {
    const releaseResponse = await safeFetch(releaseUrl, { headers });
    if (releaseResponse.ok) {
      releaseData = await readBoundedJson<GithubReleasePayload>(releaseResponse);
    } else {
      await releaseResponse.body?.cancel().catch(() => undefined);
    }
  } catch {
    // Missing or timed-out release lookup still yields fresh commit/push telemetry.
  }

  return {
    requested,
    canonicalUrl: repoData.html_url || target.canonicalUrl,
    ok: true,
    kind: "repo",
    item: buildRadarItemFromGithubApi({ repoData, releaseData }),
  };
}

interface HuggingFaceSpaceApiPayload {
  id?: string;
  likes?: number;
  lastModified?: string;
  createdAt?: string;
  sdk?: string;
  tags?: string[];
  cardData?: {
    title?: string;
    short_description?: string;
    sdk?: string;
  };
}

async function checkHuggingFaceSpaceTarget(
  requested: string,
  target: Extract<WatchlistTarget, { kind: "huggingface_space" }>,
): Promise<WatchlistCheckEntryResult> {
  const apiUrl = `https://huggingface.co/api/spaces/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.space)}`;
  const response = await safeFetch(apiUrl, {
    headers: { Accept: "application/json", "User-Agent": "ai-tech-radar-watchlist/1.0" },
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return {
      requested,
      canonicalUrl: target.canonicalUrl,
      ok: false,
      error:
        response.status === 404
          ? "Hugging Face Space not found or private."
          : `Hugging Face returned status ${response.status}.`,
    };
  }

  const data = await readBoundedJson<HuggingFaceSpaceApiPayload>(response);
  const now = new Date().toISOString();
  const updatedAt = data.lastModified ?? data.createdAt ?? now;
  const tool: DiscoveredTool = {
    name: data.cardData?.title?.trim() || `${target.owner}/${target.space}`,
    description:
      data.cardData?.short_description?.trim() ||
      `Hugging Face Space by ${target.owner}.`,
    url: target.canonicalUrl,
    categories: ["Hugging Face Space"],
    published_at: updatedAt,
    repository_created_at: data.createdAt ?? null,
    discovery_sources: [
      { type: "huggingface", url: target.canonicalUrl, published_at: updatedAt },
    ],
    signals: {
      likes: typeof data.likes === "number" ? data.likes : undefined,
      updated_at: updatedAt,
      topics: data.tags?.slice(0, 6),
    },
    verification: {
      status: "verified",
      method: "huggingface_api",
      verified_at: now,
    },
  };

  return {
    requested,
    canonicalUrl: target.canonicalUrl,
    ok: true,
    kind: "tool",
    tool,
  };
}

async function checkWebAppTarget(
  requested: string,
  target: Extract<WatchlistTarget, { kind: "web_app" }>,
): Promise<WatchlistCheckEntryResult> {
  const response = await safeFetch(target.canonicalUrl, {
    headers: {
      Accept: "application/rss+xml, application/atom+xml, text/html, application/xml;q=0.9",
      "User-Agent": "ai-tech-radar-watchlist/1.0",
    },
  });

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return {
      requested,
      canonicalUrl: target.canonicalUrl,
      ok: false,
      error: `URL returned HTTP ${response.status}.`,
    };
  }

  const body = await readBoundedText(response);
  let signal = extractWebAppSignal({
    url: target.canonicalUrl,
    contentType: response.headers.get("content-type"),
    body,
    lastModifiedHeader: response.headers.get("last-modified"),
  });

  if (signal.discoveredFeedUrl && signal.discoveredFeedUrl !== target.canonicalUrl) {
    try {
      const feedResponse = await safeFetch(signal.discoveredFeedUrl, {
        headers: { Accept: "application/rss+xml, application/atom+xml, application/xml" },
      });
      if (feedResponse.ok) {
        const feedBody = await readBoundedText(feedResponse);
        const feedSignal = extractWebAppSignal({
          url: signal.discoveredFeedUrl,
          contentType: feedResponse.headers.get("content-type"),
          body: feedBody,
          lastModifiedHeader: feedResponse.headers.get("last-modified"),
        });
        signal = {
          ...signal,
          updatedAt: feedSignal.updatedAt ?? signal.updatedAt,
          latestHeadline: feedSignal.latestHeadline ?? signal.latestHeadline,
          latestUrl: feedSignal.latestUrl ?? signal.latestUrl,
        };
      } else {
        await feedResponse.body?.cancel().catch(() => undefined);
      }
    } catch {
      // Fall back cleanly to HTML metadata when companion feed fails.
    }
  }

  const tool = buildDiscoveredToolFromWebSignal({
    url: target.canonicalUrl,
    signal,
  });

  return {
    requested,
    canonicalUrl: target.canonicalUrl,
    ok: true,
    kind: "tool",
    tool,
  };
}

async function resolveTarget(requested: string): Promise<WatchlistCheckEntryResult> {
  const parsed = parseWatchlistTarget(requested);
  if (!parsed) {
    return {
      requested,
      ok: false,
      error: "Enter a GitHub repo (owner/repo) or a public https:// URL.",
    };
  }

  const cached = checkCache.get(parsed.canonicalUrl);
  if (cached) {
    return { ...cached, requested };
  }

  let result: WatchlistCheckEntryResult;
  try {
    if (parsed.kind === "github") {
      result = await checkGithubTarget(requested, parsed);
    } else if (parsed.kind === "huggingface_space") {
      result = await checkHuggingFaceSpaceTarget(requested, parsed);
    } else if (parsed.kind === "huggingface_model") {
      const checkResult = await checkHuggingFaceModelUpdate(parsed, undefined, { timeoutMs: REQUEST_TIMEOUT_MS });
      result = {
        requested,
        canonicalUrl: parsed.canonicalUrl,
        ok: !checkResult.error,
        kind: "tool",
        tool: {
          name: parsed.modelId,
          description: checkResult.raw?.description as string ?? `Hugging Face model: ${parsed.modelId}`,
          url: parsed.canonicalUrl,
          categories: ["Hugging Face Model"],
          published_at: checkResult.latestReleasePublishedAt ?? new Date().toISOString(),
          repository_created_at: null,
          discovery_sources: [
            { type: "huggingface", url: parsed.canonicalUrl, published_at: checkResult.latestReleasePublishedAt ?? new Date().toISOString() },
          ],
          signals: {
            likes: checkResult.raw?.likes as number | undefined,
            updated_at: checkResult.latestReleasePublishedAt ?? new Date().toISOString(),
            topics: checkResult.raw?.tags as string[] | undefined,
          },
          verification: {
            status: "verified",
            method: "huggingface_api",
            verified_at: new Date().toISOString(),
          },
        },
        error: checkResult.error,
      };
    } else if (parsed.kind === "openrouter_model") {
      const checkResult = await checkOpenRouterModelUpdate(parsed, undefined, { timeoutMs: REQUEST_TIMEOUT_MS });
      result = {
        requested,
        canonicalUrl: parsed.canonicalUrl,
        ok: !checkResult.error,
        kind: "tool",
        tool: {
          name: parsed.modelSlug,
          description: checkResult.raw?.description as string ?? `OpenRouter model: ${parsed.modelSlug}`,
          url: parsed.canonicalUrl,
          categories: ["OpenRouter Model"],
          published_at: checkResult.latestReleasePublishedAt ?? new Date().toISOString(),
          repository_created_at: null,
          discovery_sources: [
            { type: "openrouter", url: parsed.canonicalUrl, published_at: checkResult.latestReleasePublishedAt ?? new Date().toISOString() },
          ],
          signals: {
            likes: undefined,
            updated_at: checkResult.latestReleasePublishedAt ?? new Date().toISOString(),
            topics: undefined,
          },
          verification: {
            status: "verified",
            method: "openrouter_api",
            verified_at: new Date().toISOString(),
          },
        },
        error: checkResult.error,
      };
    } else {
      result = await checkWebAppTarget(requested, parsed);
    }
  } catch (error) {
    result = {
      requested,
      canonicalUrl: parsed.canonicalUrl,
      ok: false,
      error: error instanceof Error ? error.message : "Live check failed.",
    };
  }

  if (result.ok) {
    checkCache.set(parsed.canonicalUrl, result);
  }

  return result;
}

/**
 * Resolves and checks live updates for watched repositories, Hugging Face Spaces,
 * and public app/changelog URLs outside or rotated off the daily snapshot.
 */
export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin watchlist requests are not allowed." }, { status: 403 });
  }

  const rate = rateLimiter.check(getClientIp(request));
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many watchlist checks. Please wait before trying again." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSec),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Request body must be an object." }, { status: 400 });
  }

  const body = payload as { target?: unknown; targets?: unknown };
  const rawTargets: string[] = [];
  if (typeof body.target === "string" && body.target.trim()) {
    rawTargets.push(body.target.trim());
  }
  if (Array.isArray(body.targets)) {
    for (const entry of body.targets) {
      if (typeof entry === "string" && entry.trim()) {
        rawTargets.push(entry.trim());
      }
    }
  }

  const uniqueTargets = [...new Set(rawTargets)].slice(0, MAX_BATCH_TARGETS);
  if (uniqueTargets.length === 0) {
    return NextResponse.json(
      { error: "Provide at least one target repository or URL to check." },
      { status: 400 },
    );
  }

  const results = await mapBounded(uniqueTargets, CHECK_CONCURRENCY, (target) => resolveTarget(target));
  return NextResponse.json(
    { checkedAt: new Date().toISOString(), results },
    {
      headers: {
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
  );
}

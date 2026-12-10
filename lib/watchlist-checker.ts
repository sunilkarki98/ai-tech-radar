import type { DiscoveredTool, RadarItem } from "../types/radar.ts";

export type WatchlistTarget =
  | { kind: "github"; owner: string; repo: string; canonicalUrl: string }
  | { kind: "huggingface_space"; owner: string; space: string; canonicalUrl: string }
  | { kind: "web_app"; canonicalUrl: string };

const BLOCKED_HOSTS = new Set([
  "localhost",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
]);

function parseIpv4(address: string): number[] | null {
  const parts = address.split(".");
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part))) return null;
  const values = parts.map(Number);
  if (values.some((part) => part > 255)) return null;
  return values;
}

function parseIpv6(address: string): number[] | null {
  let normalized = address.toLowerCase();
  if (normalized.includes("%") || normalized.includes(":::")) return null;

  if (normalized.includes(".")) {
    const lastColon = normalized.lastIndexOf(":");
    const ipv4 = parseIpv4(normalized.slice(lastColon + 1));
    if (lastColon < 0 || ipv4 === null) return null;
    const high = ((ipv4[0] << 8) | ipv4[1]).toString(16);
    const low = ((ipv4[2] << 8) | ipv4[3]).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${high}:${low}`;
  }

  if (!normalized.includes(":")) return null;
  const compression = normalized.indexOf("::");
  let parts: string[];
  if (compression >= 0) {
    if (normalized.indexOf("::", compression + 2) >= 0) return null;
    const left = normalized.slice(0, compression).split(":").filter(Boolean);
    const right = normalized.slice(compression + 2).split(":").filter(Boolean);
    const zeros = 8 - left.length - right.length;
    if (zeros < 1) return null;
    parts = [...left, ...Array.from({ length: zeros }, () => "0"), ...right];
  } else {
    parts = normalized.split(":");
    if (parts.length !== 8) return null;
  }

  if (parts.length !== 8 || !parts.every((part) => /^[0-9a-f]{1,4}$/.test(part))) return null;
  return parts.map((part) => Number.parseInt(part, 16));
}

function isInCidr(value: number[], network: number[], prefix: number, bitsPerPart: number): boolean {
  const fullParts = Math.floor(prefix / bitsPerPart);
  for (let index = 0; index < fullParts; index += 1) {
    if (value[index] !== network[index]) return false;
  }
  const remainingBits = prefix % bitsPerPart;
  if (remainingBits === 0) return true;
  const mask = ((1 << remainingBits) - 1) << (bitsPerPart - remainingBits);
  return (value[fullParts] & mask) === (network[fullParts] & mask);
}

const IPV4_BLOCKED_RANGES = [
  { network: "0.0.0.0", prefix: 8 },
  { network: "10.0.0.0", prefix: 8 },
  { network: "100.64.0.0", prefix: 10 },
  { network: "127.0.0.0", prefix: 8 },
  { network: "169.254.0.0", prefix: 16 },
  { network: "172.16.0.0", prefix: 12 },
  { network: "192.0.0.0", prefix: 24 },
  { network: "192.0.2.0", prefix: 24 },
  { network: "192.88.99.0", prefix: 24 },
  { network: "192.168.0.0", prefix: 16 },
  { network: "198.18.0.0", prefix: 15 },
  { network: "198.51.100.0", prefix: 24 },
  { network: "203.0.113.0", prefix: 24 },
  { network: "224.0.0.0", prefix: 4 },
  { network: "240.0.0.0", prefix: 4 },
].map(({ network, prefix }) => ({ network: parseIpv4(network)!, prefix }));

const IPV6_BLOCKED_RANGES = [
  { network: "2001::", prefix: 23 },
  { network: "2001:db8::", prefix: 32 },
  { network: "2002::", prefix: 16 },
  { network: "3ffe::", prefix: 16 },
  { network: "3fff::", prefix: 20 },
].map(({ network, prefix }) => ({ network: parseIpv6(network)!, prefix }));

const GLOBAL_IPV6_NETWORK = parseIpv6("2000::")!;

export function isPublicIpAddress(address: string): boolean {
  const ipv4 = parseIpv4(address);
  if (ipv4 !== null) {
    return !IPV4_BLOCKED_RANGES.some(({ network, prefix }) => isInCidr(ipv4, network, prefix, 8));
  }

  const ipv6 = parseIpv6(address);
  if (ipv6 === null || !isInCidr(ipv6, GLOBAL_IPV6_NETWORK, 3, 16)) return false;
  return !IPV6_BLOCKED_RANGES.some(({ network, prefix }) => isInCidr(ipv6, network, prefix, 16));
}

/**
 * Verifies a URL is public HTTP/HTTPS and not targeting loopback, RFC1918, or metadata IPs.
 */
export function isSafePublicHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    if (!host) return false;
    if (
      BLOCKED_HOSTS.has(host) ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return false;
    }
    const address = host.replace(/^\[|\]$/g, "");
    if ((address.includes(":") || /^\d+(?:\.\d+){0,3}$/.test(address)) && !isPublicIpAddress(address)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Parses a user-supplied target (`owner/repo`, GitHub URL, HF Space URL, or public app URL).
 */
export function parseWatchlistTarget(rawInput: string): WatchlistTarget | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const shorthandMatch = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(trimmed);
  if (shorthandMatch && !shorthandMatch[1].includes(".")) {
    const owner = shorthandMatch[1];
    const repo = shorthandMatch[2].replace(/\.git$/i, "");
    return {
      kind: "github",
      owner,
      repo,
      canonicalUrl: `https://github.com/${owner}/${repo}`,
    };
  }

  const candidateUrl =
    /^https?:\/\//i.test(trimmed)
      ? trimmed
      : /^(?:www\.)?(?:github\.com|huggingface\.co)\//i.test(trimmed)
        ? `https://${trimmed}`
        : null;

  if (!candidateUrl || !isSafePublicHttpUrl(candidateUrl)) return null;

  const parsed = new URL(candidateUrl);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const parts = parsed.pathname.split("/").filter(Boolean);

  if (host === "github.com" && parts.length >= 2) {
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, "");
    if (owner && repo) {
      return {
        kind: "github",
        owner,
        repo,
        canonicalUrl: `https://github.com/${owner}/${repo}`,
      };
    }
  }

  if (host === "huggingface.co" && parts[0] === "spaces" && parts.length >= 3) {
    return {
      kind: "huggingface_space",
      owner: parts[1],
      space: parts[2],
      canonicalUrl: `https://huggingface.co/spaces/${parts[1]}/${parts[2]}`,
    };
  }

  return {
    kind: "web_app",
    canonicalUrl: parsed.toString(),
  };
}

export interface GithubRepoPayload {
  full_name: string;
  html_url: string;
  description?: string | null;
  stargazers_count?: number;
  forks_count?: number;
  subscribers_count?: number;
  language?: string | null;
  license?: { spdx_id?: string | null; name?: string | null } | null;
  created_at?: string | null;
  updated_at?: string | null;
  pushed_at?: string | null;
  homepage?: string | null;
  topics?: string[];
}

export interface GithubReleasePayload {
  tag_name?: string | null;
  published_at?: string | null;
  html_url?: string | null;
  prerelease?: boolean;
}

/**
 * Maps GitHub REST repository + release responses into a tracked RadarItem snapshot.
 */
export function buildRadarItemFromGithubApi(options: {
  repoData: GithubRepoPayload;
  releaseData?: GithubReleasePayload | null;
  nowMs?: number;
}): RadarItem {
  const { repoData, releaseData } = options;
  const nowMs = options.nowMs ?? Date.now();
  const releaseTag = releaseData?.tag_name?.trim() || undefined;
  const releasePublishedAt = releaseData?.published_at || undefined;
  const releaseParsedMs = releasePublishedAt ? Date.parse(releasePublishedAt) : NaN;
  const releaseAgeDays =
    Number.isFinite(releaseParsedMs)
      ? Math.max(0, Math.floor((nowMs - releaseParsedMs) / 86_400_000))
      : undefined;

  const spdx = repoData.license?.spdx_id;
  const license = spdx && spdx !== "NOASSERTION" ? spdx : repoData.license?.name ?? undefined;

  return {
    title: repoData.full_name,
    url: repoData.html_url,
    category: "Custom tracked repository",
    description: repoData.description?.trim() || "Tracked GitHub repository.",
    stars: repoData.stargazers_count,
    forks: repoData.forks_count,
    watchers: repoData.subscribers_count,
    language: repoData.language ?? undefined,
    license,
    topics: repoData.topics ?? [],
    created: repoData.created_at ?? undefined,
    updated: repoData.updated_at ?? undefined,
    pushed_at: repoData.pushed_at ?? undefined,
    homepage: repoData.homepage ?? undefined,
    latest_release_tag: releaseTag,
    latest_release_published_at: releasePublishedAt,
    latest_release_age_days: releaseAgeDays,
    latest_release_url: releaseData?.html_url ?? undefined,
    latest_release_prerelease: releaseData?.prerelease,
    release_lookup_status: releaseTag ? "found" : "no_published_release",
  };
}

export interface ExtractedWebAppSignal {
  title: string;
  description: string;
  updatedAt: string | null;
  latestHeadline: string | null;
  latestUrl: string | null;
  discoveredFeedUrl: string | null;
}

function decodeBasicEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractFirstTag(xml: string, tags: string[]): string | null {
  for (const tag of tags) {
    const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i").exec(xml);
    if (match?.[1]) {
      const cleaned = decodeBasicEntities(match[1]);
      if (cleaned) return cleaned;
    }
  }
  return null;
}

function extractAtomLink(block: string): string | null {
  const relAlt = /<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["'][^>]*>/i.exec(block);
  if (relAlt?.[1]) return relAlt[1];
  const anyHref = /<link[^>]+href=["']([^"']+)["'][^>]*>/i.exec(block);
  return anyHref?.[1] ?? null;
}

function toIsoDate(raw?: string | null): string | null {
  if (!raw) return null;
  const parsed = Date.parse(raw.trim());
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

/**
 * Extracts latest changelog/RSS/Atom release details or page title/description/Last-Modified.
 */
export function extractWebAppSignal(options: {
  url: string;
  contentType?: string | null;
  body: string;
  lastModifiedHeader?: string | null;
}): ExtractedWebAppSignal {
  const { url, body, lastModifiedHeader } = options;
  const contentType = (options.contentType ?? "").toLowerCase();
  const isFeed =
    contentType.includes("xml") ||
    /<(?:rss|feed)\b/i.test(body.slice(0, 600));

  if (isFeed) {
    const channelHead = body.split(/<(?:item|entry)\b/i)[0] ?? body;
    const feedTitle = extractFirstTag(channelHead, ["title"]) ?? new URL(url).hostname;
    const entryMatch = /<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/i.exec(body);
    const entryBlock = entryMatch?.[2] ?? "";
    const latestHeadline = extractFirstTag(entryBlock, ["title"]);
    const rawLink =
      extractFirstTag(entryBlock, ["link"]) ?? extractAtomLink(entryBlock);
    let latestUrl: string | null = null;
    if (rawLink) {
      try {
        const candidate = new URL(rawLink, url).toString();
        if (isSafePublicHttpUrl(candidate)) {
          latestUrl = candidate;
        }
      } catch {
        latestUrl = null;
      }
    }
    const rawDate = extractFirstTag(entryBlock, [
      "pubDate",
      "published",
      "updated",
      "dc:date",
    ]);
    const updatedAt = toIsoDate(rawDate) ?? toIsoDate(lastModifiedHeader);
    const description =
      extractFirstTag(entryBlock, ["description", "summary", "content"]) ??
      feedTitle;

    return {
      title: feedTitle,
      description: description.slice(0, 220),
      updatedAt,
      latestHeadline,
      latestUrl,
      discoveredFeedUrl: null,
    };
  }

  const rawTitle = extractFirstTag(body, ["title"]) ?? new URL(url).hostname;
  const title = rawTitle.split(/\s+[—–|-]\s+/)[0]?.trim() || rawTitle;
  const metaDescMatch =
    /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']+)["'][^>]*>/i.exec(
      body,
    ) ??
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["'](?:description|og:description)["'][^>]*>/i.exec(
      body,
    );
  const description = metaDescMatch?.[1]
    ? decodeBasicEntities(metaDescMatch[1]).slice(0, 220)
    : `Tracked web app on ${new URL(url).hostname}.`;

  const altFeedMatch =
    /<link[^>]+rel=["']alternate["'][^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]+href=["']([^"']+)["'][^>]*>/i.exec(
      body,
    ) ??
    /<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]+href=["']([^"']+)["'][^>]*>/i.exec(
      body,
    );
  let discoveredFeedUrl: string | null = null;
  if (altFeedMatch?.[1]) {
    try {
      const candidate = new URL(altFeedMatch[1], url).toString();
      if (isSafePublicHttpUrl(candidate)) discoveredFeedUrl = candidate;
    } catch {
      discoveredFeedUrl = null;
    }
  }

  return {
    title,
    description,
    updatedAt: toIsoDate(lastModifiedHeader),
    latestHeadline: null,
    latestUrl: null,
    discoveredFeedUrl,
  };
}

/**
 * Converts a resolved public web app or changelog signal into a DiscoveredTool record.
 */
export function buildDiscoveredToolFromWebSignal(options: {
  url: string;
  signal: ExtractedWebAppSignal;
  nameOverride?: string;
  verifiedAt?: string;
}): DiscoveredTool {
  const { url, signal, nameOverride } = options;
  const verifiedAt = options.verifiedAt ?? new Date().toISOString();
  return {
    name: nameOverride?.trim() || signal.title,
    description: signal.description,
    url,
    categories: ["Tracked app or changelog"],
    published_at: signal.updatedAt ?? verifiedAt,
    discovery_sources: [{ type: "web", url, published_at: signal.updatedAt ?? undefined }],
    source_urls: signal.discoveredFeedUrl ? [signal.discoveredFeedUrl] : undefined,
    signals: {
      updated_at: signal.updatedAt ?? verifiedAt,
      ...(signal.latestHeadline ? { latest_update: signal.latestHeadline } : {}),
      ...(signal.latestUrl ? { latest_update_url: signal.latestUrl } : {}),
    },
    verification: {
      status: "verified",
      method: "watchlist_live_check",
      verified_at: verifiedAt,
    },
  };
}

/**
 * Extracts a GitHub release tag from a releases/tag URL or Atom entry title.
 */
export function buildRadarItemFromGithubAtom(options: {
  owner: string;
  repo: string;
  canonicalUrl: string;
  releasesSignal?: ExtractedWebAppSignal | null;
  commitsSignal?: ExtractedWebAppSignal | null;
  description?: string | null;
  nowMs?: number;
}): RadarItem {
  const { owner, repo, canonicalUrl, releasesSignal, commitsSignal, description } = options;
  const nowMs = options.nowMs ?? Date.now();
  const releaseUrl = releasesSignal?.latestUrl ?? undefined;
  const tagFromUrl = releaseUrl?.match(/\/releases\/tag\/([^/?#]+)/i)?.[1];
  const decodedTag = tagFromUrl ? decodeURIComponent(tagFromUrl) : undefined;
  const releaseTag =
    decodedTag || releasesSignal?.latestHeadline?.trim() || undefined;
  const releasePublishedAt = releasesSignal?.updatedAt ?? undefined;
  const parsedReleaseMs = releasePublishedAt ? Date.parse(releasePublishedAt) : NaN;
  const releaseAgeDays = Number.isFinite(parsedReleaseMs)
    ? Math.max(0, Math.floor((nowMs - parsedReleaseMs) / 86_400_000))
    : undefined;

  return {
    title: `${owner}/${repo}`,
    url: canonicalUrl,
    category: "Custom tracked repository",
    description:
      description?.trim() ||
      commitsSignal?.latestHeadline?.trim() ||
      `Tracked GitHub repository ${owner}/${repo}.`,
    pushed_at: commitsSignal?.updatedAt ?? releasePublishedAt,
    latest_release_tag: releaseTag,
    latest_release_published_at: releasePublishedAt,
    latest_release_age_days: releaseAgeDays,
    latest_release_url: releaseUrl,
    release_lookup_status: releaseTag ? "found" : "no_published_release",
  };
}

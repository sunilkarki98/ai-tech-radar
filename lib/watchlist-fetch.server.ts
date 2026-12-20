import { request as httpRequest } from "node:http";
import type { IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { Readable } from "node:stream";
import { isPublicIpAddress, isSafePublicHttpUrl } from "./watchlist-checker.ts";
import {
  buildPinnedRequestTarget,
  headersForRedirect,
  resolvePublicAddress,
  type WatchlistResolvedAddress,
} from "./watchlist-ssrf.server.ts";

export const MAX_BODY_BYTES = 512 * 1024;
export const MAX_JSON_BYTES = 512 * 1024;
export const REQUEST_TIMEOUT_MS = 6000;
export const MAX_SAFE_FETCH_HOPS = 3;

export interface SafeFetchDeps {
  /** URL safety check; defaults to the SSRF-aware host/IP validation. */
  isSafeUrl?: (url: string) => boolean;
  /** DNS resolution step; defaults to a pinned public-address lookup. */
  resolveAddress?: (
    hostname: string,
    timeoutMs: number,
  ) => Promise<WatchlistResolvedAddress>;
  /** Transport used for one hop; defaults to a DNS-pinned HTTP(S) request. */
  requestImpl?: (
    url: URL,
    address: WatchlistResolvedAddress,
    init: RequestInit,
    timeoutMs: number,
  ) => Promise<Response>;
  /** Maximum redirect hops before failing (default 3). */
  maxHops?: number;
}

/**
 * Perform a single request against a vetted IP address while preserving the
 * original Host header and TLS servername so virtual hosts and certificates
 * still match.
 */
export function requestPinnedUrl(
  url: URL,
  address: WatchlistResolvedAddress,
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

async function defaultResolveAddress(
  hostname: string,
  timeoutMs: number,
): Promise<WatchlistResolvedAddress> {
  return resolvePublicAddress(hostname, isPublicIpAddress, undefined, timeoutMs);
}

/**
 * Fetch a URL with SSRF guards: every hop (including redirects) is checked
 * against the public-IP allowlist, resolved, and pinned to the vetted
 * address. Cross-origin redirects drop credential headers; HTTPS-to-HTTP
 * downgrades are rejected. Failures throw with a descriptive message.
 */
export async function safeFetch(
  url: string,
  init: RequestInit = {},
  deps: SafeFetchDeps = {},
): Promise<Response> {
  const isSafeUrl = deps.isSafeUrl ?? isSafePublicHttpUrl;
  const resolveAddress = deps.resolveAddress ?? defaultResolveAddress;
  const requestImpl = deps.requestImpl ?? requestPinnedUrl;
  const maxHops = Math.max(1, deps.maxHops ?? MAX_SAFE_FETCH_HOPS);

  let currentUrl = url;
  let currentInit = init;
  for (let hop = 0; hop < maxHops; hop += 1) {
    if (!isSafeUrl(currentUrl)) {
      throw new Error("Blocked unsafe or private URL target.");
    }
    const parsedUrl = new URL(currentUrl);
    const hopStartedAt = Date.now();
    const address = await resolveAddress(parsedUrl.hostname, REQUEST_TIMEOUT_MS);
    const remainingTimeout = REQUEST_TIMEOUT_MS - (Date.now() - hopStartedAt);
    if (remainingTimeout <= 0) throw new Error("URL check timed out.");
    const response = await requestImpl(parsedUrl, address, currentInit, remainingTimeout);
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return response;
      const resolved = new URL(location, currentUrl).toString();
      if (!isSafeUrl(resolved)) {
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

/**
 * Read a response body up to `maxBytes`. With `mode: "truncate"` an oversized
 * body is cut at the limit (usable for HTML/Atom previews); with
 * `mode: "reject"` an oversized body returns null so callers can fail with a
 * clear error instead of feeding truncated text to a JSON parser.
 */
async function readBoundedBody(
  response: Response,
  maxBytes: number,
  mode: "truncate" | "reject",
): Promise<string | null> {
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
        if (mode === "reject") {
          await reader.cancel().catch(() => undefined);
          return null;
        }
        chunks.push(value.subarray(0, value.byteLength - (total - maxBytes)));
        await reader.cancel().catch(() => undefined);
        break;
      }
      chunks.push(value);
    }
  }

  return new TextDecoder().decode(Buffer.concat(chunks));
}

/** Read a bounded text body, truncating oversized responses at `maxBytes`. */
export async function readBoundedText(
  response: Response,
  maxBytes = MAX_BODY_BYTES,
): Promise<string> {
  return (await readBoundedBody(response, maxBytes, "truncate")) ?? "";
}

/** Read a bounded JSON body; oversized or invalid payloads throw clearly. */
export async function readBoundedJson<T>(response: Response): Promise<T> {
  const raw = await readBoundedBody(response, MAX_JSON_BYTES, "reject");
  if (raw === null) {
    throw new Error(`Response exceeded the ${MAX_JSON_BYTES} byte limit.`);
  }
  try {
    return JSON.parse(raw) as T;
  } catch (cause) {
    throw new Error("Watchlist check received an invalid JSON response.", { cause });
  }
}

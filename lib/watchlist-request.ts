import { isIP } from "node:net";

export const MAX_BATCH_TARGETS = 20;
export const MAX_WATCHLIST_BODY_BYTES = 16 * 1024;
export const MAX_WATCHLIST_TARGET_LENGTH = 2048;

export class RequestBodyTooLargeError extends Error {
  constructor() {
    super("Request body is too large.");
    this.name = "RequestBodyTooLargeError";
  }
}

export interface WatchlistRequestBodyResult {
  targets: string[];
  error?: string;
}

export function parseWatchlistRequestBody(payload: unknown): WatchlistRequestBodyResult {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { targets: [], error: "Request body must be an object." };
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

  if (rawTargets.some((target) => target.length > MAX_WATCHLIST_TARGET_LENGTH)) {
    return {
      targets: [],
      error: `Each target must be ${MAX_WATCHLIST_TARGET_LENGTH} characters or fewer.`,
    };
  }

  const uniqueTargets = [...new Set(rawTargets)];
  if (uniqueTargets.length > MAX_BATCH_TARGETS) {
    return {
      targets: [],
      error: `Provide at most ${MAX_BATCH_TARGETS} targets per request.`,
    };
  }
  if (uniqueTargets.length === 0) {
    return {
      targets: [],
      error: "Provide at least one target repository or URL to check.",
    };
  }

  return { targets: uniqueTargets };
}

export async function readBoundedRequestBody(
  request: Request,
  maxBytes = MAX_WATCHLIST_BODY_BYTES,
): Promise<string> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new RequestBodyTooLargeError();
    }
  }

  if (!request.body) return "";

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new RequestBodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The lock may already be released after cancellation.
    }
  }

  return new TextDecoder().decode(Buffer.concat(chunks));
}

/**
 * Watchlist checks allowed per client per minute. Self-hosted deployments
 * can tune it with WATCHLIST_RATE_LIMIT_MAX; invalid values fall back to the
 * default of 30 and the value is clamped to a sane range.
 */
export function rateLimitMaxFromEnv(
  env: Record<string, string | undefined> = process.env,
): number {
  const parsed = Number(env.WATCHLIST_RATE_LIMIT_MAX ?? "");
  if (!Number.isFinite(parsed) || parsed < 1) return 30;
  return Math.min(600, Math.floor(parsed));
}

function firstValidIp(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  if (!first || first.length > 64) return null;
  return isIP(first) ? first : null;
}

/**
 * Rate-limit keys come only from headers written by a known hosting platform.
 * Generic X-Forwarded-For/X-Real-IP headers are client-spoofable on unknown
 * deployments, so they are ignored unless proxy trust is explicitly enabled.
 */
export function getWatchlistClientKey(
  headers: Headers,
  env: Record<string, string | undefined> = process.env,
): string {
  if (env.VERCEL === "1" || env.VERCEL_ENV) {
    return firstValidIp(headers.get("x-vercel-forwarded-for")) ?? "unknown";
  }

  if (env.CF_PAGES || env.CF_WORKERS) {
    return firstValidIp(headers.get("cf-connecting-ip")) ?? "unknown";
  }

  if (env.WATCHLIST_TRUST_PROXY_HEADERS === "1") {
    return (
      firstValidIp(headers.get("x-real-ip")) ??
      firstValidIp(headers.get("x-forwarded-for")) ??
      "unknown"
    );
  }

  return "unknown";
}

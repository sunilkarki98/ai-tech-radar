import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

export interface WatchlistResolvedAddress {
  address: string;
  family: 4 | 6;
}

export type WatchlistAddressResolver = (hostname: string) => Promise<WatchlistResolvedAddress[]>;

const REDIRECT_CREDENTIAL_HEADERS = ["authorization", "cookie", "proxy-authorization"];

export function headersForRedirect(
  fromUrl: string,
  toUrl: string,
  headers?: HeadersInit,
): Headers {
  const nextHeaders = new Headers(headers);
  if (new URL(fromUrl).origin !== new URL(toUrl).origin) {
    for (const name of REDIRECT_CREDENTIAL_HEADERS) nextHeaders.delete(name);
  }
  return nextHeaders;
}

async function resolveAllAddresses(hostname: string): Promise<WatchlistResolvedAddress[]> {
  const addresses = await dnsLookup(hostname, { all: true, verbatim: true });
  return addresses.map(({ address, family }) => ({
    address,
    family: family as 4 | 6,
  }));
}

export async function resolvePublicAddress(
  hostname: string,
  isPublicAddress: (address: string) => boolean,
  resolver: WatchlistAddressResolver = resolveAllAddresses,
  timeoutMs = 6000,
): Promise<WatchlistResolvedAddress> {
  const normalized = hostname.replace(/^\[|\]$/g, "");
  const literalFamily = isIP(normalized);
  let addresses: WatchlistResolvedAddress[];
  if (literalFamily) {
    addresses = [{ address: normalized, family: literalFamily as 4 | 6 }];
  } else {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      addresses = await Promise.race([
        resolver(normalized),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Public DNS lookup timed out.")), timeoutMs);
          timer.unref?.();
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  if (
    addresses.length === 0 ||
    addresses.some(({ address, family }) => isIP(address) !== family || !isPublicAddress(address))
  ) {
    throw new Error("Blocked unsafe or private URL target.");
  }

  return addresses.find(({ family }) => family === 4) ?? addresses[0];
}

export interface PinnedRequestTarget {
  hostname: string;
  family: 4 | 6;
  port: number;
  path: string;
  hostHeader: string;
  servername?: string;
}

export function buildPinnedRequestTarget(
  value: string,
  address: WatchlistResolvedAddress,
  isPublicAddress: (address: string) => boolean,
): PinnedRequestTarget {
  const url = new URL(value);
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(address.address) !== address.family || !isPublicAddress(address.address)) {
    throw new Error("Blocked unsafe or private URL target.");
  }

  return {
    hostname: address.address,
    family: address.family,
    port: url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80,
    path: `${url.pathname}${url.search}`,
    hostHeader: url.host,
    ...(isIP(hostname) === 0 ? { servername: hostname } : {}),
  };
}

export class BoundedTtlCache<T> {
  private readonly entries = new Map<string, { expiresAt: number; value: T }>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries = 500, ttlMs = 5 * 60 * 1000) {
    this.maxEntries = Math.max(1, maxEntries);
    this.ttlMs = Math.max(1, ttlMs);
  }

  get(key: string, now = Date.now()): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now) {
      this.entries.delete(key);
      return undefined;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, now = Date.now()): void {
    this.entries.delete(key);
    if (this.entries.size >= this.maxEntries) {
      for (const [candidateKey, candidate] of this.entries) {
        if (candidate.expiresAt <= now) this.entries.delete(candidateKey);
      }
      while (this.entries.size >= this.maxEntries) {
        const oldestKey = this.entries.keys().next().value;
        if (oldestKey === undefined) break;
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(key, { expiresAt: now + this.ttlMs, value });
  }

  get size(): number {
    return this.entries.size;
  }
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;

  constructor(maxRequests = 30, windowMs = 60_000, maxKeys = 2000) {
    this.maxRequests = Math.max(1, maxRequests);
    this.windowMs = Math.max(1, windowMs);
    this.maxKeys = Math.max(1, maxKeys);
  }

  check(key: string, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const cutoff = now - this.windowMs;
    const existing = this.buckets.get(key) ?? [];
    const active = existing.filter((timestamp) => timestamp > cutoff);

    if (active.length >= this.maxRequests) {
      this.buckets.delete(key);
      this.buckets.set(key, active);
      const retryAfterMs = Math.max(1000, active[0] + this.windowMs - now);
      return { allowed: false, retryAfterSec: Math.ceil(retryAfterMs / 1000) };
    }

    active.push(now);
    this.buckets.delete(key);
    if (this.buckets.size >= this.maxKeys) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey !== undefined) this.buckets.delete(oldestKey);
    }
    this.buckets.set(key, active);
    return { allowed: true, retryAfterSec: 0 };
  }
}

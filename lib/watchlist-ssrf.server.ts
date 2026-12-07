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

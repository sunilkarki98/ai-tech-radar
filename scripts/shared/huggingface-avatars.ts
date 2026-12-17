import { fetchPublicJson } from "./http.ts";

const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,98}[A-Za-z0-9])?$/;
const RESERVED_HF_PATHS = new Set([
  "api",
  "datasets",
  "docs",
  "learn",
  "models",
  "organizations",
  "papers",
  "posts",
  "settings",
  "spaces",
  "tasks",
  "users",
]);
const AVATAR_TIMEOUT_MS = 6_000;

export type AvatarJsonFetcher = typeof fetchPublicJson;

function huggingFacePathParts(value: string): { host: string; parts: string[] } | null {
  try {
    const parsed = new URL(value.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "huggingface.co" && host !== "hf.co") return null;
    const parts = parsed.pathname
      .split("/")
      .filter(Boolean)
      .map((part) => {
        try {
          return decodeURIComponent(part);
        } catch {
          return part;
        }
      });
    return { host, parts };
  } catch {
    return null;
  }
}

/** Extract the author namespace from a Hugging Face Space URL. */
export function huggingFaceSpaceOwner(value: string): string | null {
  const parsed = huggingFacePathParts(value);
  if (!parsed || parsed.parts.length < 3) return null;
  if (parsed.parts[0].toLowerCase() !== "spaces") return null;
  const owner = parsed.parts[1].trim();
  return OWNER_PATTERN.test(owner) ? owner : null;
}

/** Extract the author namespace from a Hugging Face model URL. */
export function huggingFaceModelOwner(value: string): string | null {
  const parsed = huggingFacePathParts(value);
  if (!parsed || parsed.parts.length !== 2) return null;
  if (RESERVED_HF_PATHS.has(parsed.parts[0].toLowerCase())) return null;
  const owner = parsed.parts[0].trim();
  return OWNER_PATTERN.test(owner) ? owner : null;
}

function validAvatarUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
    if (host === "huggingface.co") {
      if (!parsed.pathname.startsWith("/avatars/")) return null;
    } else if (host !== "cdn-avatars.huggingface.co" && !host.endsWith(".huggingface.co")) {
      return null;
    }
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

async function fetchOwnerAvatar(
  owner: string,
  fetchJson: AvatarJsonFetcher,
): Promise<string | null> {
  if (!OWNER_PATTERN.test(owner)) return null;
  const encodedOwner = encodeURIComponent(owner);
  for (const namespace of ["organizations", "users"] as const) {
    try {
      const data = await fetchJson<{ avatarUrl?: unknown }>(
        `https://huggingface.co/api/${namespace}/${encodedOwner}/avatar`,
        { timeoutMs: AVATAR_TIMEOUT_MS },
      );
      const avatarUrl = validAvatarUrl(data?.avatarUrl);
      if (avatarUrl) return avatarUrl;
    } catch {
      // Organizations return 404 from the users endpoint and vice versa.
    }
  }
  return null;
}

export type HuggingFaceAvatarResolver = (owner: string) => Promise<string | null>;

/** Build a request-scoped resolver that caches one avatar lookup per owner. */
export function createHuggingFaceAvatarResolver(
  fetchJson: AvatarJsonFetcher = fetchPublicJson,
): HuggingFaceAvatarResolver {
  const cache = new Map<string, Promise<string | null>>();
  return (owner: string) => {
    const normalized = owner.trim();
    if (!OWNER_PATTERN.test(normalized)) return Promise.resolve(null);
    const key = normalized.toLowerCase();
    let pending = cache.get(key);
    if (!pending) {
      pending = fetchOwnerAvatar(normalized, fetchJson).catch(() => null);
      cache.set(key, pending);
    }
    return pending;
  };
}

export function resolveHuggingFaceOwnerAvatar(
  owner: string,
  fetchJson: AvatarJsonFetcher = fetchPublicJson,
): Promise<string | null> {
  return fetchOwnerAvatar(owner.trim(), fetchJson).catch(() => null);
}

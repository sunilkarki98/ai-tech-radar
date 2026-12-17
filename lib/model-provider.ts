const OPENROUTER_HOST = "openrouter.ai";
const PROVIDER_SLUG_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;
const RESERVED_OPENROUTER_PATHS = new Set(["apps", "models", "rankings", "docs", "api"]);
const PROVIDER_ICON_ALIASES: Record<string, string> = {
  mistralai: "mistral",
  "x-ai": "xai",
  "meta-llama": "meta",
};

/** Extract the model provider slug from an OpenRouter model URL. */
export function openRouterProviderFromUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== OPENROUTER_HOST) return null;
    const segments = parsed.pathname
      .split("/")
      .filter(Boolean)
      .map((segment) => decodeURIComponent(segment));
    if (segments.length < 2) return null;
    const provider = segments[0].trim();
    if (!provider || RESERVED_OPENROUTER_PATHS.has(provider.toLowerCase())) return null;
    if (!PROVIDER_SLUG_PATTERN.test(provider)) return null;
    return provider;
  } catch {
    return null;
  }
}

/** Public provider brand icon used by OpenRouter's own model catalog. */
export function openRouterProviderIconUrl(provider: string): string {
  const slug = provider.trim().toLowerCase();
  const canonical = PROVIDER_ICON_ALIASES[slug] ?? slug;
  return `https://openrouter.ai/images/icons/brands/${encodeURIComponent(canonical)}.svg`;
}

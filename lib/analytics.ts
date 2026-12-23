/**
 * Funnel analytics events sent to GA4 via window.gtag.
 *
 * GA4 itself is only loaded in app/layout.tsx when
 * NEXT_PUBLIC_GA_MEASUREMENT_ID is set, so every call here must no-op
 * safely when gtag is absent (server render, local dev, blocked scripts).
 * No PII: params are slugs, facet values and counts; the one free-text
 * param is the Explore search term (truncated), which is the product
 * signal a discovery site needs.
 */

export const ANALYTICS_EVENTS = [
  "search",
  "filter_applied",
  "tool_profile_view",
  "outbound_click",
  "watchlist_save",
  "watchlist_remove",
  "share",
  "badge_embed_copy",
  "compare_add",
  "compare_remove",
  "since_last_visit_view",
  "since_last_visit_click",
  "toolkit_change_click",
  "task_view",
  "task_pick_click",
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

export type AnalyticsParams = Record<
  string,
  string | number | boolean | null | undefined
>;

type GtagFn = (
  command: "event",
  eventName: string,
  params: Record<string, string | number | boolean>,
) => void;

const MAX_STRING_LENGTH = 100;
const PARAM_KEY_PATTERN = /^[a-z][a-z0-9_]*$/;

export function sanitizeAnalyticsParams(
  params: AnalyticsParams = {},
): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (!PARAM_KEY_PATTERN.test(key)) continue;
    if (value === undefined || value === null) continue;
    if (typeof value === "string") {
      const trimmed = value.trim().slice(0, MAX_STRING_LENGTH);
      if (trimmed) clean[key] = trimmed;
    } else if (typeof value === "number") {
      if (Number.isFinite(value)) clean[key] = value;
    } else if (typeof value === "boolean") {
      clean[key] = value;
    }
  }
  return clean;
}

function resolveGtag(): GtagFn | undefined {
  if (typeof window === "undefined") return undefined;
  const gtag = (window as { gtag?: unknown }).gtag;
  return typeof gtag === "function" ? (gtag as GtagFn) : undefined;
}

/**
 * Send one funnel event. Unknown event names are dropped so typos can't
 * pollute GA4. `gtagFn` is injectable for tests; production callers omit it.
 */
export function trackEvent(
  name: AnalyticsEventName,
  params: AnalyticsParams = {},
  gtagFn: GtagFn | undefined = resolveGtag(),
): boolean {
  if (!(ANALYTICS_EVENTS as readonly string[]).includes(name)) return false;
  if (!gtagFn) return false;
  try {
    gtagFn("event", name, sanitizeAnalyticsParams(params));
    return true;
  } catch {
    return false;
  }
}

/** Destination type for an outbound URL, without sending the URL itself. */
export function outboundDestinationType(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host === "github.com") return "github";
    if (host === "huggingface.co") return "huggingface";
    if (host.endsWith(".hf.space")) return "hf_space";
    return "website";
  } catch {
    return "website";
  }
}

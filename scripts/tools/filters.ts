import { clean, safeInt } from "../shared/text.ts";

export interface DiscoverySignals {
  stars?: number;
  forks?: number;
  points?: number;
  comments?: number;
  likes?: number;
  updated_at?: string;
  topics?: string[];
  [key: string]: unknown;
}

export interface DiscoverySourceRecord {
  type?: string | null;
  url?: string | null;
  published_at?: string | null;
  repository_created_at?: string | null;
}

export interface CandidateRecord {
  name?: string | null;
  description?: string | null;
  url?: string | null;
  source_url?: string | null;
  source_type?: string | null;
  published_at?: string | null;
  repository_created_at?: string | null;
  signals?: DiscoverySignals;
  homepage_needs_verification?: boolean;
  repository_name?: string | null;
  author?: string | null;
  source_urls?: string[];
  discovery_sources?: DiscoverySourceRecord[];
  source_types?: string[];
  categories?: string[];
  repository_names?: string[];
}

export const TOOL_EVIDENCE_TERMS = [
  "agent", "mcp", "llm", "inference", "ai api", "sdk", "automation",
  "workflow", "browser automation", "browser use", "image generation",
  "video generation", "voice generation", "speech recognition",
  "speech synthesis", "embedding", "vector search", "observability",
  "monitoring", "hosting", "deployment", "gateway", "router",
  "developer tool", "developer platform", "tool calling",
  "text to speech", "transcription", "fine-tuning", "fine tuning",
  "generative ai", "model serving", "model api",
  "llm security", "ai security", "agent security", "prompt injection",
  "guardrail", "guardrails", "ai red team",
  "ui design", "design system", "wireframe", "figma", "prototype",
  "ui builder", "ui component", "video editor", "3d modeling",
  "image editing", "video editing", "face swap", "outpaint",
  "text to image", "image to video", "3d",
  "seo", "copywriting", "marketing automation", "landing page",
  "lead generation", "content creation", "social media",
  "newsletter", "brand", "analytics", "presentation", "diagram",
] as const;

export const EXCLUSION_TERMS = [
  "job board", "job listing", "internship", "hiring", "resume template",
  "wallpaper", "course", "tutorial", "awesome list", "curated list",
  "roadmap", "newsletter", "podcast", "awesome-list",
  "awesome reverse-engineered", "provider list", "list of providers",
  "free proxy list", "proxy list", "exchange rates", "used cars",
  "rental listings", "architecture pattern", "design pattern",
] as const;

export const GENERIC_PAGE_NAMES = new Set([
  "github", "gitlab", "your account", "account", "sign in", "log in",
  "login", "home", "welcome", "not found", "page not found",
  "access denied", "forbidden", "error", "404",
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function containsPhrase(text: string, phrase: string): boolean {
  const pattern = new RegExp(`(?<![a-z0-9])${escapeRegex(phrase)}(?![a-z0-9])`);
  return pattern.test(text);
}

/** Require concrete software capability evidence and reject resource lists. */
export function isToolCandidate(name?: string | null, description?: string | null): boolean {
  const text = `${name ?? ""} ${description ?? ""}`.toLowerCase();
  if (EXCLUSION_TERMS.some((term) => containsPhrase(text, term))) {
    return false;
  }
  return TOOL_EVIDENCE_TERMS.some((term) => containsPhrase(text, term));
}

export function toolCategory(text: string | null | undefined): string {
  const value = String(text ?? "").toLowerCase();
  if (
    [
      "llm security", "ai security", "agent security", "prompt injection",
      "guardrail", "ai red team", "ai firewall",
    ].some((term) => value.includes(term))
  ) {
    return "AI Security & Guardrails";
  }
  if (
    [
      "speech recognition", "speech synthesis", "text to speech",
      "voice generation", "voice cloning", "transcription", "audio generation",
      "voice assistant",
    ].some((term) => value.includes(term))
  ) {
    return "Speech & audio";
  }
  if (
    [
      "image generation", "video generation", "generative media",
      "image editing", "video editing", "face swap", "outpaint",
      "text to image", "image to video", "3d", "animate",
    ].some((term) => value.includes(term))
  ) {
    return "Generative media";
  }
  if (
    [
      "inference", "model serving", "model api", "llm api", "gateway",
      "router", "embedding", "vector search",
    ].some((term) => value.includes(term))
  ) {
    return "Model APIs & inference";
  }
  if (
    [
      "figma", "wireframe", "design system", "ui builder", "ui component",
      "ui design", "prototyping", "prototype", "3d modeling", "canvas editor",
      "video editor", "design-tools", "ui/ux",
    ].some((term) => value.includes(term))
  ) {
    return "Design & UI/UX";
  }
  if (
    [
      "seo", "copywriting", "email campaign", "landing page",
      "lead generation", "marketing automation", "social media", "growth analytics",
      "newsletter", "conversion", "outreach", "marketing",
    ].some((term) => value.includes(term))
  ) {
    return "Marketing & growth";
  }
  if (
    ["agent", "mcp", "tool calling", "function calling", "browser use"].some((term) =>
      value.includes(term),
    )
  ) {
    return "Agent tools & integrations";
  }
  if (["workflow", "automation", "integration platform"].some((term) => value.includes(term))) {
    return "Automation & integrations";
  }
  return "Developer tools & infrastructure";
}

function isGenericPageName(value: unknown): boolean {
  const normalized = String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return !normalized || GENERIC_PAGE_NAMES.has(normalized);
}

export function selectProductName(
  page: { site_name?: string | null; page_title?: string | null },
  fallback: string | null | undefined,
): string {
  for (const value of [page.site_name, fallback, page.page_title]) {
    const candidate = clean(value, 120);
    if (candidate && !isGenericPageName(candidate)) {
      return candidate;
    }
  }
  return clean(fallback || "Unnamed tool", 120);
}

export function hasUsefulDescription(value: unknown): boolean {
  const candidate = clean(value, 500);
  const withoutLinks = candidate.replace(/!?\[[^\]]*\]\([^)]*\)/g, "").trim();
  const withoutUrls = withoutLinks.replace(/https?:\/\/\S+/g, "").trim();
  const words = withoutUrls.match(/[A-Za-z0-9][A-Za-z0-9+._-]*/g) ?? [];
  return withoutUrls.length >= 35 && words.length >= 5;
}

export function candidateFreshness(item: CandidateRecord): string {
  const dates: string[] = [];
  if (item.signals?.updated_at) dates.push(String(item.signals.updated_at));
  if (item.published_at) dates.push(String(item.published_at));
  for (const source of item.discovery_sources ?? []) {
    if (source.published_at) dates.push(String(source.published_at));
  }
  dates.sort();
  return dates.length > 0 ? dates[dates.length - 1] : "";
}

export function candidateSignalScore(item: CandidateRecord): number {
  const signals = item.signals ?? {};
  const sourceCount = item.source_types?.length ?? item.discovery_sources?.length ?? 1;
  const sourceBonus = 25 * Math.max(0, sourceCount - 1);
  return (
    safeInt(signals.points) +
    3 * safeInt(signals.comments) +
    safeInt(signals.stars) +
    2 * safeInt(signals.likes) +
    sourceBonus
  );
}

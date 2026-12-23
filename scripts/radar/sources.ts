import { isCodeRepoUrl } from "../../lib/link-label.ts";
import { fetchJson, HttpStatusError, mapWithConcurrency } from "../shared/http.ts";
import { clean, extractReadmeSummary, parseDatetime, safeInt } from "../shared/text.ts";
import {
  AGENT_CATEGORIES,
  isAgentCategoryRelevant,
  securityMaintenance,
  type MaintenanceStatus,
} from "./classifiers.ts";
import { matchSecurityTypes } from "../../lib/security-classification.ts";
import { isAccountResaleListing } from "../../lib/trust-filter.ts";
import { aiRepoRelevanceDecision, repoSignalScore, type ScoreBreakdown } from "./scoring.ts";

export type JsonFetcher = <T = unknown>(url: string) => Promise<T>;

export interface RadarCollectorItem {
  title: string;
  url: string;
  description: string;
  category: string;
  categories?: string[];
  score: number | null;
  breakout_score?: number | null;
  cross_source_signals?: string[];
  meta: string;
  signals?: string[];
  score_breakdown?: ScoreBreakdown;
  stars?: number;
  forks?: number;
  is_fork?: boolean;
  watchers?: number;
  language?: string;
  license?: string | null;
  topics?: string[];
  archived?: boolean;
  disabled?: boolean;
  open_issues_count?: number;
  homepage?: string | null;
  created?: string;
  updated?: string | null;
  created_at?: string | null;
  pushed_at?: string | null;
  default_branch?: string | null;
  points?: number;
  comments?: number;
  likes?: number;
  author?: string | null;
  published_at?: string | null;
  discussion_url?: string | null;
  external_url?: string | null;
  last_modified?: string;
  sdk?: string | null;
  tags?: string[];
  filter_tags?: string[];
  runtime_stage?: string | null;
  agent_ecosystem?: boolean;
  agent_type?: string;
  agent_types?: string[];
  security_ecosystem?: boolean;
  security_type?: string;
  security_types?: string[];
  maintenance_status?: MaintenanceStatus;
  maintenance_days?: number | null;
  readme_summary?: string;
  release_lookup_status?: string;
  latest_release_tag?: string;
  latest_release_published_at?: string | null;
  latest_release_age_days?: number | null;
  latest_release_url?: string | null;
  latest_release_prerelease?: boolean;
  ai_relevance_evidence?: string[];
  ai_relevance_filter_summary?: {
    candidates_checked: number;
    rejected_candidates: number;
    rejection_reasons: Record<string, number>;
  };
  [key: string]: unknown;
}

export interface GithubSearchRepo {
  full_name?: string;
  html_url?: string;
  description?: string | null;
  created_at?: string | null;
  pushed_at?: string | null;
  stargazers_count?: unknown;
  forks_count?: unknown;
  watchers_count?: unknown;
  fork?: boolean;
  language?: string | null;
  license?: { spdx_id?: string | null; name?: string | null } | null;
  topics?: unknown;
  archived?: boolean;
  disabled?: boolean;
  open_issues_count?: unknown;
  homepage?: string | null;
  default_branch?: string | null;
}

export interface SourceContext {
  now?: Date;
  getJson?: JsonFetcher;
  githubReposFn?: typeof githubRepos;
}

export interface SourceDefinition {
  heading: string;
  collect: (ctx?: SourceContext) => Promise<RadarCollectorItem[]>;
}

const HF_SPACE_FILTER_TAGS = [
  "text-generation",
  "image-generation",
  "automatic-speech-recognition",
  "text-to-speech",
  "agents",
  "mcp",
] as const;

const AGENT_SEARCH_QUERIES = [
  "topic:ai-agents",
  "topic:ai-agent",
  "topic:agent-infrastructure",
  "topic:ai-search",
  "topic:agent-skills",
  "topic:mcp-server",
  "topic:llm-security",
] as const;

function isoDateDaysAgo(now: Date, days: number): string {
  return new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
}

export async function githubLatestRelease(
  fullName: string | null | undefined,
  ctx: SourceContext = {},
): Promise<Record<string, unknown>> {
  if (typeof fullName !== "string" || !/^[^/]+\/[^/]+$/.test(fullName)) {
    return { release_lookup_status: "unavailable" };
  }
  const now = ctx.now ?? new Date();
  const getJson = ctx.getJson ?? fetchJson;
  try {
    const data = await getJson<{
      tag_name?: string;
      published_at?: string | null;
      html_url?: string | null;
      prerelease?: boolean;
    }>(`https://api.github.com/repos/${fullName}/releases/latest`);
    if (!data || typeof data !== "object" || !data.tag_name) {
      return { release_lookup_status: "unavailable" };
    }
    const publishedAt = data.published_at ?? null;
    const publishedDt = parseDatetime(publishedAt);
    const releaseAgeDays = publishedDt
      ? Math.max(0, Math.floor((now.getTime() - publishedDt.getTime()) / 86_400_000))
      : null;
    return {
      release_lookup_status: "found",
      latest_release_tag: clean(data.tag_name, 80),
      latest_release_published_at: publishedAt,
      latest_release_age_days: releaseAgeDays,
      latest_release_url: data.html_url ?? null,
      latest_release_prerelease: Boolean(data.prerelease),
    };
  } catch (error) {
    if (error instanceof HttpStatusError && error.status === 404) {
      return { release_lookup_status: "no_published_release" };
    }
    return { release_lookup_status: "unavailable" };
  }
}

export async function githubReadmeSummary(
  fullName: string | null | undefined,
  ctx: SourceContext = {},
): Promise<string | null> {
  if (typeof fullName !== "string" || !/^[^/]+\/[^/]+$/.test(fullName)) return null;
  const getJson = ctx.getJson ?? fetchJson;
  try {
    const data = await getJson<{ content?: string; encoding?: string }>(
      `https://api.github.com/repos/${fullName}/readme`,
    );
    if (!data || typeof data.content !== "string" || data.encoding !== "base64") return null;
    const markdown = Buffer.from(data.content, "base64").toString("utf8");
    return extractReadmeSummary(markdown);
  } catch {
    return null;
  }
}

export async function githubRepos(
  query: string,
  category: string,
  sort = "stars",
  limit = 8,
  requireAiRelevance = false,
  ctx: SourceContext = {},
): Promise<RadarCollectorItem[]> {
  const now = ctx.now ?? new Date();
  const getJson = ctx.getJson ?? fetchJson;
  const fetchLimit = requireAiRelevance ? Math.min(100, limit * 3) : limit;
  const params = new URLSearchParams({
    q: query,
    sort,
    order: "desc",
    per_page: String(fetchLimit),
  });
  const data = await getJson<{ items?: GithubSearchRepo[] }>(
    `https://api.github.com/search/repositories?${params.toString()}`,
  );
  if (!data || !Array.isArray(data.items)) {
    throw new Error("GitHub Search API returned an unexpected response.");
  }

  const results: RadarCollectorItem[] = [];
  const rejectionReasons: Record<string, number> = {};
  let rejectedCandidates = 0;

  for (const item of data.items) {
    if (!item || typeof item !== "object" || !item.full_name || !item.html_url) continue;
    // Trust Pack: never collect grey-market account/subscription resale listings.
    if (
      isAccountResaleListing({
        title: item.full_name,
        description: item.description,
        url: item.html_url,
        homepage: item.homepage,
        topics: Array.isArray(item.topics)
          ? item.topics.filter((t): t is string => typeof t === "string")
          : [],
      })
    ) {
      continue;
    }

    let relevanceEvidence: string[] = [];
    if (requireAiRelevance) {
      const decision = aiRepoRelevanceDecision(item);
      if (!decision.relevant) {
        rejectedCandidates += 1;
        const reasonKey = decision.reason ?? "Excluded";
        rejectionReasons[reasonKey] = (rejectionReasons[reasonKey] ?? 0) + 1;
        continue;
      }
      relevanceEvidence = decision.evidence;
    }

    const createdAt = item.created_at ?? null;
    const pushedAt = item.pushed_at ?? null;
    const created = (createdAt ?? "").slice(0, 10);
    const updated = (pushedAt ?? "").slice(0, 10);
    const stars = safeInt(item.stargazers_count);
    const forks = safeInt(item.forks_count);
    const { score, signals, breakdown } = repoSignalScore(item, now);
    const language = item.language || "Not listed";
    let licenseName = item.license?.spdx_id || item.license?.name || null;
    if (typeof licenseName === "string" && ["NOASSERTION", "NONE"].includes(licenseName.toUpperCase())) {
      licenseName = null;
    }
    const topics = Array.isArray(item.topics)
      ? item.topics.filter((t): t is string => typeof t === "string").map((t) => clean(t, 80))
      : [];

    const candidate: RadarCollectorItem = {
      title: item.full_name,
      ...(requireAiRelevance ? { ai_relevance_evidence: relevanceEvidence } : {}),
      url: item.html_url,
      description: clean(item.description) || "No description provided.",
      category,
      score,
      signals,
      score_breakdown: breakdown,
      stars,
      forks,
      is_fork: Boolean(item.fork),
      watchers: safeInt(item.watchers_count),
      language,
      license: licenseName,
      topics,
      archived: Boolean(item.archived),
      disabled: Boolean(item.disabled),
      open_issues_count: safeInt(item.open_issues_count),
      homepage: item.homepage || null,
      created,
      updated,
      created_at: createdAt,
      pushed_at: pushedAt,
      default_branch: item.default_branch ?? null,
      meta: `★ ${stars.toLocaleString("en-US")} · ${language} · updated ${updated || "unknown"}`,
    };

    const securityTypes = matchSecurityTypes(candidate);
    if (securityTypes.length > 0) {
      candidate.security_ecosystem = true;
      candidate.security_type = securityTypes[0];
      candidate.security_types = securityTypes;
      const [maintenanceStatus, maintenanceDays] = securityMaintenance(candidate, now);
      candidate.maintenance_status = maintenanceStatus;
      candidate.maintenance_days = maintenanceDays;
    }

    results.push(candidate);
  }

  if (requireAiRelevance) {
    const filterSummary = {
      candidates_checked: data.items.length,
      rejected_candidates: rejectedCandidates,
      rejection_reasons: rejectionReasons,
    };
    for (const result of results) {
      result.ai_relevance_filter_summary = filterSummary;
    }
    return results.slice(0, limit);
  }
  return results;
}

async function collectMultiQueryRepos(
  queries: readonly string[],
  category: string,
  sort = "stars",
  limit = 8,
  ctx: SourceContext = {},
): Promise<RadarCollectorItem[]> {
  const fetchRepos = ctx.githubReposFn ?? githubRepos;
  const byUrl = new Map<string, RadarCollectorItem>();
  for (const query of queries) {
    const batch = await fetchRepos(query, category, sort, limit, true, ctx);
    for (const item of batch) {
      const existing = byUrl.get(item.url);
      if (!existing || (item.score ?? -1) > (existing.score ?? -1)) {
        byUrl.set(item.url, item);
      }
    }
  }
  return [...byUrl.values()]
    .sort((a, b) => {
      const scoreDiff = (b.score ?? -1) - (a.score ?? -1);
      if (scoreDiff !== 0) return scoreDiff;
      const starDiff = (b.stars ?? 0) - (a.stars ?? 0);
      if (starDiff !== 0) return starDiff;
      return String(b.updated ?? "").localeCompare(String(a.updated ?? ""));
    })
    .slice(0, limit);
}

export function newAiRepos(ctx: SourceContext = {}): Promise<RadarCollectorItem[]> {
  const now = ctx.now ?? new Date();
  const since = isoDateDaysAgo(now, 30);
  const fetchRepos = ctx.githubReposFn ?? githubRepos;
  return fetchRepos(`topic:ai created:>=${since} stars:>5`, "New AI projects", "stars", 12, true, ctx);
}

export function establishedAiRepos(ctx: SourceContext = {}): Promise<RadarCollectorItem[]> {
  return collectMultiQueryRepos(
    ["topic:ai stars:>1000", "topic:llm stars:>1000"],
    "Established AI projects",
    "stars",
    12,
    ctx,
  );
}

export function emergingAiRepos(ctx: SourceContext = {}): Promise<RadarCollectorItem[]> {
  const now = ctx.now ?? new Date();
  const since = isoDateDaysAgo(now, 30);
  const fetchRepos = ctx.githubReposFn ?? githubRepos;
  return fetchRepos(
    `topic:ai pushed:>=${since} stars:1..500`,
    "Emerging AI projects (1–500 stars)",
    "updated",
    12,
    true,
    ctx,
  );
}

export function recentlyActiveAiRepos(ctx: SourceContext = {}): Promise<RadarCollectorItem[]> {
  const now = ctx.now ?? new Date();
  const since = isoDateDaysAgo(now, 30);
  return collectMultiQueryRepos(
    [`topic:ai pushed:>=${since} stars:>20`, `topic:llm pushed:>=${since} stars:>20`],
    "Recently active projects",
    "updated",
    12,
    ctx,
  );
}

export function recentlyActiveWatchlist(ctx: SourceContext = {}): Promise<RadarCollectorItem[]> {
  const now = ctx.now ?? new Date();
  const since = isoDateDaysAgo(now, 7);
  const fetchRepos = ctx.githubReposFn ?? githubRepos;
  return fetchRepos(`topic:ai pushed:>=${since} stars:>50`, "Recently active watchlist", "stars", 12, true, ctx);
}

export function localAiAndRagRepos(ctx: SourceContext = {}): Promise<RadarCollectorItem[]> {
  const now = ctx.now ?? new Date();
  const since = isoDateDaysAgo(now, 90);
  return collectMultiQueryRepos(
    [
      `topic:llama-cpp pushed:>=${since} stars:>25`,
      `topic:ollama pushed:>=${since} stars:>25`,
      `topic:local-llm pushed:>=${since} stars:>15`,
      `topic:rag pushed:>=${since} stars:>50`,
    ],
    "Local AI & RAG",
    "stars",
    12,
    ctx,
  );
}

export function creatorAndMediaRepos(ctx: SourceContext = {}): Promise<RadarCollectorItem[]> {
  const now = ctx.now ?? new Date();
  const since = isoDateDaysAgo(now, 90);
  return collectMultiQueryRepos(
    [
      `topic:comfyui pushed:>=${since} stars:>25`,
      `topic:text-to-speech pushed:>=${since} stars:>25`,
      `topic:video-generation pushed:>=${since} stars:>25`,
      `topic:image-generation pushed:>=${since} stars:>25`,
    ],
    "Generative media & audio",
    "stars",
    12,
    ctx,
  );
}

const HACKER_NEWS_SEARCHES: ReadonlyArray<{ tags: string; query: string }> = [
  { tags: "show_hn", query: "AI" },
  { tags: "show_hn", query: "LLM" },
  { tags: "show_hn", query: "agent" },
  { tags: "show_hn", query: "MCP" },
  { tags: "story", query: "AI" },
  { tags: "story", query: "LLM" },
];

function isCodeOrPaperUrl(url: string): boolean {
  if (isCodeRepoUrl(url)) return true;
  return /https?:\/\/(?:www\.)?huggingface\.co\/papers\//i.test(url);
}

export async function hackerNews(ctx: SourceContext = {}): Promise<RadarCollectorItem[]> {
  const now = ctx.now ?? new Date();
  const getJson = ctx.getJson ?? fetchJson;
  const cutoffEpoch = Math.floor((now.getTime() - 7 * 86_400_000) / 1000);
  const byId = new Map<string, RadarCollectorItem>();
  let successfulQueries = 0;
  let lastError: unknown = null;

  await mapWithConcurrency(HACKER_NEWS_SEARCHES, 4, async ({ tags, query }) => {
    const params = new URLSearchParams({
      tags,
      numericFilters: `created_at_i>${cutoffEpoch}`,
      query,
      hitsPerPage: "20",
    });
    try {
      const data = await getJson<{
        hits?: Array<{
          title?: string;
          url?: string;
          objectID?: string;
          points?: unknown;
          num_comments?: unknown;
          story_text?: string;
          author?: string;
          created_at?: string;
        }>;
      }>(`https://hn.algolia.com/api/v1/search_by_date?${params.toString()}`);

      if (!data || !Array.isArray(data.hits)) {
        throw new Error("Hacker News API returned an unexpected response.");
      }
      successfulQueries += 1;

      for (const item of data.hits) {
        if (!item || typeof item !== "object" || !item.title) continue;
        const discussionUrl = item.objectID ? `https://news.ycombinator.com/item?id=${item.objectID}` : null;
        const url = item.url || discussionUrl;
        if (!url) continue;
        if (!isCodeOrPaperUrl(url)) continue;
        const points = safeInt(item.points);
        const comments = safeInt(item.num_comments);
        if (points < 5 && comments < 2) continue;
        if (
          isAccountResaleListing({ title: item.title, description: item.story_text, url })
        ) {
          continue;
        }

        const key = String(item.objectID || url);
        if (byId.has(key)) continue;

        byId.set(key, {
          title: clean(item.title, 180),
          url,
          discussion_url: discussionUrl,
          external_url: item.url ?? null,
          description: clean(item.story_text || item.title),
          category: "Hacker News discussions",
          score: null,
          meta: `▲ ${points} points · ${comments} comments`,
          points,
          comments,
          author: item.author ?? null,
          published_at: item.created_at ?? null,
        });
      }
    } catch (error) {
      lastError = error;
    }
  });

  if (successfulQueries === 0 && lastError) {
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  return [...byId.values()]
    .sort((a, b) => {
      const engDiff = ((b.points ?? 0) + 2 * (b.comments ?? 0)) - ((a.points ?? 0) + 2 * (a.comments ?? 0));
      if (engDiff !== 0) return engDiff;
      return String(b.published_at ?? "").localeCompare(String(a.published_at ?? ""));
    })
    .slice(0, 20);
}

export async function huggingfaceSpaces(ctx: SourceContext = {}): Promise<RadarCollectorItem[]> {
  const now = ctx.now ?? new Date();
  const getJson = ctx.getJson ?? fetchJson;
  const cutoff = new Date(now.getTime() - 7 * 86_400_000);
  const byId = new Map<string, RadarCollectorItem>();

  const tagBatches = await mapWithConcurrency(HF_SPACE_FILTER_TAGS, 4, async (filterTag) => {
    const params = new URLSearchParams({
      filter: filterTag,
      sort: "lastModified",
      direction: "-1",
      limit: "30",
      full: "true",
    });
    const data = await getJson<Array<{
      id?: string;
      lastModified?: string;
      disabled?: boolean;
      likes?: unknown;
      sdk?: string;
      description?: string;
      tags?: unknown;
      cardData?: { short_description?: string; title?: string; license?: string; tags?: unknown };
      runtime?: { stage?: string };
    }>>(`https://huggingface.co/api/spaces?${params.toString()}`);
    if (!Array.isArray(data)) {
      throw new Error("Hugging Face Spaces API returned an unexpected response.");
    }
    return [filterTag, data] as const;
  });

  for (const [filterTag, data] of tagBatches) {
    for (const item of data) {
      if (!item || typeof item !== "object" || !item.id) continue;
      const when = parseDatetime(item.lastModified);
      if (!when || when < cutoff || item.disabled) continue;

      const ident = item.id;
      const cardData = item.cardData && typeof item.cardData === "object" ? item.cardData : {};
      const runtime = item.runtime && typeof item.runtime === "object" ? item.runtime : {};
      const tags = Array.isArray(item.tags) ? item.tags : [];
      const cardTags = Array.isArray(cardData.tags) ? cardData.tags : [];
      const normalizedTags = [...new Set(
        [...tags, ...cardTags].filter((t): t is string => typeof t === "string").map((t) => clean(t, 80)),
      )];
      const likes = safeInt(item.likes);
      const description =
        cardData.short_description ||
        cardData.title ||
        item.description ||
        `Recently updated AI Space tagged for ${filterTag}.`;

      if (
        isAccountResaleListing({
          title: ident,
          description,
          url: `https://huggingface.co/spaces/${ident}`,
          tags: normalizedTags,
        })
      ) {
        continue;
      }

      const candidate: RadarCollectorItem = {
        title: ident,
        url: `https://huggingface.co/spaces/${ident}`,
        description: clean(description),
        category: "Hugging Face AI demos",
        score: null,
        meta: `♥ ${likes.toLocaleString("en-US")} likes · updated ${when.toISOString().slice(0, 10)}`,
        likes,
        updated: when.toISOString().slice(0, 10),
        last_modified: when.toISOString(),
        sdk: item.sdk ?? null,
        license: cardData.license ?? null,
        tags: normalizedTags,
        filter_tags: [filterTag],
        runtime_stage: runtime.stage ?? null,
        disabled: false,
      };

      const existing = byId.get(ident);
      if (existing) {
        const mergedFilterTags = [...new Set([...(existing.filter_tags ?? []), filterTag])].sort();
        const mergedTags = [...new Set([...(existing.tags ?? []), ...normalizedTags])];
        existing.filter_tags = mergedFilterTags;
        existing.tags = mergedTags;
        const existingDate = parseDatetime(existing.last_modified);
        if (existingDate && when > existingDate) {
          candidate.filter_tags = mergedFilterTags;
          candidate.tags = mergedTags;
          byId.set(ident, candidate);
        }
      } else {
        byId.set(ident, candidate);
      }
    }
  }

  return [...byId.values()]
    .sort((a, b) => {
      const dateDiff = String(b.last_modified ?? "").localeCompare(String(a.last_modified ?? ""));
      if (dateDiff !== 0) return dateDiff;
      return (b.likes ?? 0) - (a.likes ?? 0);
    })
    .slice(0, 12);
}

function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export async function huggingfacePapers(ctx: SourceContext = {}): Promise<RadarCollectorItem[]> {
  const getJson = ctx.getJson ?? fetchJson;
  const data = await getJson<Array<{
    title?: string;
    summary?: string;
    publishedAt?: string;
    numComments?: unknown;
    paper?: {
      id?: string;
      title?: string;
      summary?: string;
      publishedAt?: string;
      upvotes?: unknown;
      githubRepo?: string;
      projectPage?: string;
    };
  }>>("https://huggingface.co/api/daily_papers?limit=25");

  if (!Array.isArray(data)) {
    throw new Error("Hugging Face Daily Papers API returned an unexpected response.");
  }

  const results: RadarCollectorItem[] = [];
  const seenIds = new Set<string>();

  for (const entry of data) {
    if (!entry || typeof entry !== "object") continue;
    const paper = entry.paper && typeof entry.paper === "object" ? entry.paper : {};
    const paperId = String(paper.id ?? "").trim();
    const title = clean(entry.title || paper.title, 180);
    if (!paperId || !title || seenIds.has(paperId)) continue;
    seenIds.add(paperId);

    const upvotes = safeInt(paper.upvotes);
    const comments = safeInt(entry.numComments);
    const publishedRaw = entry.publishedAt ?? paper.publishedAt ?? null;
    const publishedDt = parseDatetime(publishedRaw);
    const updated = publishedDt ? publishedDt.toISOString().slice(0, 10) : null;
    const summary = clean(entry.summary || paper.summary) || title;
    const githubRepo = safeHttpUrl(paper.githubRepo);
    const projectPage = safeHttpUrl(paper.projectPage);

    const metaParts = [`▲ ${upvotes.toLocaleString("en-US")} upvotes`, `${comments} comments`];
    if (updated) metaParts.push(`published ${updated}`);

    results.push({
      title,
      url: `https://huggingface.co/papers/${paperId}`,
      discussion_url: githubRepo,
      homepage: projectPage || githubRepo,
      description: summary,
      category: "Hugging Face AI papers",
      score: null,
      meta: metaParts.join(" · "),
      points: upvotes,
      comments,
      updated,
      published_at: publishedDt ? publishedDt.toISOString() : publishedRaw,
      topics: ["research", "paper", "arxiv"],
    });
  }

  return results
    .sort((a, b) => {
      const scoreDiff = ((b.points ?? 0) + (b.comments ?? 0)) - ((a.points ?? 0) + (a.comments ?? 0));
      if (scoreDiff !== 0) return scoreDiff;
      return String(b.published_at ?? "").localeCompare(String(a.published_at ?? ""));
    })
    .slice(0, 12);
}

export const MAX_AGENT_ECOSYSTEM_ITEMS = 60;

function compareAgentItems(a: RadarCollectorItem, b: RadarCollectorItem): number {
  const starDiff = (b.stars ?? 0) - (a.stars ?? 0);
  if (starDiff !== 0) return starDiff;
  const scoreDiff = (b.score ?? -1) - (a.score ?? -1);
  if (scoreDiff !== 0) return scoreDiff;
  return String(b.updated ?? "").localeCompare(String(a.updated ?? ""));
}

export async function agentEcosystem(
  ctx: SourceContext = {},
  limit: number = MAX_AGENT_ECOSYSTEM_ITEMS,
): Promise<RadarCollectorItem[]> {
  const fetchRepos = ctx.githubReposFn ?? githubRepos;
  const byUrl = new Map<string, RadarCollectorItem>();

  for (const query of AGENT_SEARCH_QUERIES) {
    const batch = await fetchRepos(query, "AI agent ecosystem", "stars", 100, false, ctx);
    for (const item of batch) {
      const matches = AGENT_CATEGORIES.filter((cat) => isAgentCategoryRelevant(item, cat));
      if (matches.length === 0) continue;

      item.agent_ecosystem = true;
      item.agent_type = matches[0];
      item.agent_types = [...matches];

      const existing = byUrl.get(item.url);
      if (existing) {
        existing.agent_types = [...new Set([...(existing.agent_types ?? []), ...matches])].sort();
      } else {
        byUrl.set(item.url, item);
      }
    }
  }

  // Round-robin select across agent lanes so every subcategory is represented without flooding the catalog.
  const buckets = new Map<string, RadarCollectorItem[]>();
  for (const lane of AGENT_CATEGORIES) buckets.set(lane, []);
  for (const item of [...byUrl.values()].sort(compareAgentItems)) {
    const primary = item.agent_type ?? AGENT_CATEGORIES[0];
    const bucket = buckets.get(primary) ?? [];
    bucket.push(item);
    buckets.set(primary, bucket);
  }

  const selected: RadarCollectorItem[] = [];
  const cursors = new Map<string, number>();
  while (selected.length < limit) {
    let addedInPass = false;
    for (const lane of AGENT_CATEGORIES) {
      const bucket = buckets.get(lane) ?? [];
      const idx = cursors.get(lane) ?? 0;
      if (idx < bucket.length) {
        selected.push(bucket[idx]);
        cursors.set(lane, idx + 1);
        addedInPass = true;
        if (selected.length >= limit) break;
      }
    }
    if (!addedInPass) break;
  }

  return selected.sort(compareAgentItems);
}

async function githubTrending(ctx: SourceContext = {}): Promise<RadarCollectorItem[]> {
  const now = ctx.now ?? new Date();
  const getJson = ctx.getJson ?? fetchJson;
  try {
    // Use gh-trending-api (unofficial but reliable) or GitHub's trending page
    // We'll use the public ghapi.huchen.dev wrapper which proxies GitHub Trending
    const data = await getJson<Array<{
      author?: string;
      name?: string;
      url?: string;
      description?: string;
      language?: string;
      stars?: number;
      forks?: number;
      builtBy?: Array<{ username?: string; href?: string }>;
    }>>("https://ghapi.huchen.dev/repositories?language=python&since=daily");
    
    if (!Array.isArray(data)) {
      throw new Error("GitHub Trending API returned an unexpected response.");
    }

    const results: RadarCollectorItem[] = [];
    for (const item of data.slice(0, 15)) {
      if (!item || typeof item !== "object" || !item.name || !item.url) continue;
      
      const fullName = item.author ? `${item.author}/${item.name}` : item.name;
      const repoUrl = item.url.startsWith("http") ? item.url : `https://github.com${item.url}`;
      const stars = safeInt(item.stars);
      const forks = safeInt(item.forks);
      const language = item.language || "Not listed";
      
      // Filter for AI-relevant repos
      const desc = clean(item.description || "", 500).toLowerCase();
      const aiKeywords = ["ai", "llm", "machine learning", "deep learning", "neural", "transformer", 
                          "gpt", "bert", "diffusion", "agent", "mcp", "rag", "inference", "training",
                          "pytorch", "tensorflow", "jax", "huggingface", "openai", "anthropic"];
      const isAiRelevant = aiKeywords.some(kw => desc.includes(kw)) || 
                          ["python", "rust", "typescript", "javascript"].includes((language || "").toLowerCase());
      
      if (!isAiRelevant) continue;

      results.push({
        title: fullName,
        url: repoUrl,
        description: clean(item.description || "Trending AI repository on GitHub.", 500),
        category: "GitHub Trending (AI-relevant)",
        score: null,
        meta: `★ ${stars.toLocaleString("en-US")} · ${language} · ${forks} forks`,
        stars,
        forks,
        language,
        topics: ["trending", "github-trending"],
        created: now.toISOString().slice(0, 10),
        updated: now.toISOString().slice(0, 10),
        pushed_at: now.toISOString(),
      });
    }
    return results.filter((item) => !isAccountResaleListing(item)).slice(0, 12);
  } catch (error) {
    if (error instanceof HttpStatusError && error.status === 404) {
      return [];
    }
    // Fallback: try alternative trending source
    try {
      const data = await getJson<Array<{
        author?: string;
        name?: string;
        url?: string;
        description?: string;
        language?: string;
        stars?: number;
        forks?: number;
      }>>("https://gtrend.ybie.dev/api/repositories?language=python&since=daily");
      
      if (!Array.isArray(data)) throw new Error("Fallback trending API failed");
      
      const results: RadarCollectorItem[] = [];
      for (const item of data.slice(0, 15)) {
        if (!item || typeof item !== "object" || !item.name || !item.url) continue;
        const fullName = item.author ? `${item.author}/${item.name}` : item.name;
        const repoUrl = item.url.startsWith("http") ? item.url : `https://github.com${item.url}`;
        const stars = safeInt(item.stars);
        const forks = safeInt(item.forks);
        const language = item.language || "Not listed";
        
        const desc = clean(item.description || "", 500).toLowerCase();
        const aiKeywords = ["ai", "llm", "machine learning", "deep learning", "neural", "transformer", 
                            "gpt", "bert", "diffusion", "agent", "mcp", "rag", "inference", "training",
                            "pytorch", "tensorflow", "jax", "huggingface", "openai", "anthropic"];
        const isAiRelevant = aiKeywords.some(kw => desc.includes(kw)) || 
                            ["python", "rust", "typescript", "javascript"].includes((language || "").toLowerCase());
        
        if (!isAiRelevant) continue;

        results.push({
          title: fullName,
          url: repoUrl,
          description: clean(item.description || "Trending AI repository on GitHub.", 500),
          category: "GitHub Trending (AI-relevant)",
          score: null,
          meta: `★ ${stars.toLocaleString("en-US")} · ${language} · ${forks} forks`,
          stars,
          forks,
          language,
          topics: ["trending", "github-trending"],
          created: now.toISOString().slice(0, 10),
          updated: now.toISOString().slice(0, 10),
          pushed_at: now.toISOString(),
        });
      }
      return results.filter((item) => !isAccountResaleListing(item)).slice(0, 12);
    } catch {
      return [];
    }
  }
}

export const SOURCES: SourceDefinition[] = [
  { heading: "New AI projects (created in the last 30 days)", collect: newAiRepos },
  { heading: "Emerging AI projects (1–500 stars, active in the last 30 days)", collect: emergingAiRepos },
  { heading: "Established AI projects (1,000+ stars)", collect: establishedAiRepos },
  { heading: "Recently active AI projects (updated in the last 30 days)", collect: recentlyActiveAiRepos },
  { heading: "Recently active watchlist (pushed in the last 7 days)", collect: recentlyActiveWatchlist },
  { heading: "Local AI & RAG (self-hosted models and retrieval)", collect: localAiAndRagRepos },
  { heading: "Generative media & audio (open-source creative tools)", collect: creatorAndMediaRepos },
  { heading: "GitHub Trending (AI-relevant, daily)", collect: githubTrending },
  { heading: "Hacker News discussions (last 7 days)", collect: hackerNews },
  { heading: "Hugging Face AI papers (daily research)", collect: huggingfacePapers },
  { heading: "AI agent ecosystem — skills, frameworks, tools and infrastructure", collect: agentEcosystem },
];

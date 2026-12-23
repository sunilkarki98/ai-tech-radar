import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isCodeRepoUrl } from "../lib/link-label.ts";
import { isAccountResaleListing } from "../lib/trust-filter.ts";
import {
  fetchJson,
  fetchPublicJson,
  fetchPublicText,
  mapWithConcurrency,
  normalizeUrl,
  verifyProductPage,
  withRunJsonCache,
  type PageMetadata,
} from "./shared/http.ts";
import { clean, safeInt } from "./shared/text.ts";
import { cacheDiscoveredToolIcons, type ToolWithIconHints } from "./shared/app-icons.ts";
import type { ToolDiscoverySource, ToolDiscoverySourceType } from "../types/radar.ts";
import {
  EXCLUSION_TERMS,
  candidateFreshness,
  candidateSignalScore,
  containsPhrase,
  hasUsefulDescription,
  isToolCandidate,
  selectProductName,
  toolCategory,
  type CandidateRecord,
  type DiscoverySourceRecord,
} from "./tools/filters.ts";

export const MAX_CANDIDATES = 100;
export const MAX_PAGE_VERIFICATIONS = 60;

function isToolDiscoverySourceType(value: string | null | undefined): value is ToolDiscoverySourceType {
  return value === "github" || value === "hacker_news" || value === "huggingface" ||
    value === "product_hunt" || value === "web" || value === "npm" || value === "pypi";
}

export const GITHUB_QUERIES = [
  "topic:ai-tools",
  "topic:llm-inference",
  "topic:mcp-server",
  "topic:ai-agent",
  '"OpenAI-compatible" in:description',
] as const;

export const HACKER_NEWS_QUERIES = [
  "AI",
  "LLM",
  "agent",
  "inference",
  "MCP",
  "UI design",
  "Figma",
  "SEO",
  "marketing",
] as const;

export const HUGGING_FACE_FILTERS = [
  "image-generation",
  "image-editing",
  "video-generation",
  "text-to-speech",
  "automatic-speech-recognition",
  "3d",
  "agents",
] as const;

export const PRODUCT_HUNT_FEEDS = [
  { category: "artificial-intelligence", url: "https://www.producthunt.com/feed?category=artificial-intelligence" },
  { category: "design-tools", url: "https://www.producthunt.com/feed?category=design-tools" },
  { category: "marketing", url: "https://www.producthunt.com/feed?category=marketing" },
  { category: "productivity", url: "https://www.producthunt.com/feed?category=productivity" },
] as const;

export interface ToolDiscoveryDependencies {
  fetchGithubJson?: typeof fetchJson;
  fetchPublic?: typeof fetchPublicJson;
  fetchPublicText?: typeof fetchPublicText;
  verifyPage?: (url: string) => Promise<PageMetadata | null>;
}

export async function githubCandidates(
  now: Date = new Date(),
  deps: ToolDiscoveryDependencies = {},
): Promise<[CandidateRecord[], string[]]> {
  const since = new Date(now.getTime() - 120 * 86_400_000).toISOString().slice(0, 10);
  const getGithub = deps.fetchGithubJson ?? fetchJson;
  const candidates: CandidateRecord[] = [];
  const failures: string[] = [];

  for (const query of GITHUB_QUERIES) {
    const params = new URLSearchParams({
      q: `${query} pushed:>=${since} stars:>=2`,
      sort: "updated",
      order: "desc",
      per_page: "25",
    });
    const url = `https://api.github.com/search/repositories?${params.toString()}`;
    try {
      const data = await getGithub<{
        items?: Array<{
          full_name?: string;
          html_url?: string;
          homepage?: string;
          description?: string;
          created_at?: string;
          pushed_at?: string;
          updated_at?: string;
          stargazers_count?: unknown;
          forks_count?: unknown;
          topics?: unknown;
        }>;
      }>(url);
      if (!data || !Array.isArray(data.items)) {
        throw new Error("GitHub Search API returned an unexpected response.");
      }
      for (const repo of data.items) {
        if (!repo || typeof repo !== "object") continue;
        const fullName = repo.full_name;
        const repoUrl = normalizeUrl(repo.html_url);
        if (!fullName || !repoUrl) continue;

        const description = clean(repo.description, 500);
        if (!isToolCandidate(fullName, description)) continue;

        const homepage = normalizeUrl(repo.homepage);
        if (!homepage || isCodeRepoUrl(homepage)) continue;
        const slugName = fullName.split("/").pop()?.replace(/[-_]/g, " ") ?? fullName;
        const topics = Array.isArray(repo.topics)
          ? repo.topics.filter((t): t is string => typeof t === "string").map((t) => clean(t, 60)).slice(0, 12)
          : [];

        candidates.push({
          name: clean(slugName, 100),
          description,
          url: homepage,
          source_url: repoUrl,
          source_type: "github",
          repository_created_at: repo.created_at ?? null,
          signals: {
            stars: safeInt(repo.stargazers_count),
            forks: safeInt(repo.forks_count),
            updated_at: repo.pushed_at ?? repo.updated_at,
            topics,
          },
          homepage_needs_verification: true,
          repository_name: fullName,
        });
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      failures.push(`GitHub search (${query}): ${err.name}: ${err.message}`);
    }
  }

  return [candidates, failures];
}

export async function hackerNewsCandidates(
  now: Date = new Date(),
  deps: ToolDiscoveryDependencies = {},
): Promise<[CandidateRecord[], string[]]> {
  const cutoff = Math.floor((now.getTime() - 90 * 86_400_000) / 1000);
  const getPublic = deps.fetchPublic ?? fetchPublicJson;
  const candidates: CandidateRecord[] = [];
  const failures: string[] = [];

  const batches = await mapWithConcurrency(HACKER_NEWS_QUERIES, 4, async (query) => {
    const params = new URLSearchParams({
      query,
      tags: "show_hn",
      numericFilters: `created_at_i>${cutoff}`,
      hitsPerPage: "40",
    });
    const url = `https://hn.algolia.com/api/v1/search_by_date?${params.toString()}`;
    try {
      const data = await getPublic<{
        hits?: Array<{
          title?: string;
          url?: string;
          objectID?: string;
          story_text?: string;
          created_at?: string;
          points?: unknown;
          num_comments?: unknown;
        }>;
      }>(url);
      if (!data || !Array.isArray(data.hits)) {
        throw new Error("Hacker News Algolia API returned an unexpected response.");
      }
      return { hits: data.hits, failure: null as string | null };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      return { hits: [], failure: `Hacker News Show HN (${query}): ${err.name}: ${err.message}` };
    }
  });

  for (const { hits, failure } of batches) {
    if (failure) {
      failures.push(failure);
      continue;
    }
    for (const story of hits) {
      if (!story || typeof story !== "object" || !story.title || !story.url) continue;
      if (isCodeRepoUrl(story.url) || /https?:\/\/(?:www\.)?huggingface\.co\/papers\//i.test(story.url)) continue;
      const name = clean(story.title, 180).replace(/^show hn:\s*/i, "");
      candidates.push({
        name,
        description: clean(story.story_text || name, 500),
        url: normalizeUrl(story.url),
        source_url: story.objectID ? `https://news.ycombinator.com/item?id=${story.objectID}` : null,
        source_type: "hacker_news",
        published_at: story.created_at ?? null,
        signals: {
          points: safeInt(story.points),
          comments: safeInt(story.num_comments),
        },
      });
    }
  }

  return [candidates, failures];
}

export async function huggingfaceSpaceCandidates(
  now: Date = new Date(),
  deps: ToolDiscoveryDependencies = {},
): Promise<[CandidateRecord[], string[]]> {
  const cutoffMs = now.getTime() - 30 * 86_400_000;
  const getPublic = deps.fetchPublic ?? fetchPublicJson;
  const candidates: CandidateRecord[] = [];
  const failures: string[] = [];
  const seen = new Set<string>();

  const batches = await mapWithConcurrency(HUGGING_FACE_FILTERS, 4, async (filterTag) => {
    const params = new URLSearchParams({
      filter: filterTag,
      sort: "trendingScore",
      direction: "-1",
      limit: "25",
      full: "true",
    });
    const url = `https://huggingface.co/api/spaces?${params.toString()}`;
    try {
      const data = await getPublic<Array<{
        id?: string;
        disabled?: boolean;
        lastModified?: string;
        likes?: unknown;
        description?: string;
        tags?: unknown;
        author?: string;
        cardData?: { title?: string; short_description?: string };
      }>>(url);
      if (!Array.isArray(data)) {
        throw new Error("Hugging Face Spaces API returned an unexpected response.");
      }
      return { filterTag, spaces: data, failure: null as string | null };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      return { filterTag, spaces: [], failure: `Hugging Face Spaces (${filterTag}): ${err.name}: ${err.message}` };
    }
  });

  for (const { filterTag, spaces, failure } of batches) {
    if (failure) {
      failures.push(failure);
      continue;
    }
    for (const space of spaces) {
      if (!space || typeof space !== "object" || typeof space.id !== "string") continue;
      const ident = space.id;
      if (seen.has(ident) || space.disabled) continue;

      const card = space.cardData && typeof space.cardData === "object" ? space.cardData : {};
      const description = clean(card.short_description || space.description, 500);
      if (!hasUsefulDescription(description)) continue;
      const lowerText = `${ident} ${description}`.toLowerCase();
      if (EXCLUSION_TERMS.some((term) => containsPhrase(lowerText, term))) continue;
      const likes = safeInt(space.likes);
      if (!isToolCandidate(ident, description) && likes < 3) continue;

      const modifiedMs = Date.parse(String(space.lastModified ?? ""));
      if (Number.isNaN(modifiedMs) || modifiedMs < cutoffMs) continue;

      const modifiedIso = new Date(modifiedMs).toISOString();
      const rawTags = Array.isArray(space.tags)
        ? space.tags.filter((t): t is string => typeof t === "string").map((t) => clean(t, 60))
        : [];
      const tags = [...new Set([filterTag, ...rawTags])].slice(0, 12);
      seen.add(ident);
      const pageUrl = `https://huggingface.co/spaces/${ident}`;
      const spaceShortName = ident.split("/").pop() ?? ident;
      const author = typeof space.author === "string" && space.author.trim()
        ? clean(space.author, 100)
        : clean(ident.split("/")[0], 100);
      candidates.push({
        name: clean(card.title || spaceShortName, 120),
        description,
        url: pageUrl,
        source_url: pageUrl,
        source_type: "huggingface",
        ...(author ? { author } : {}),
        published_at: modifiedIso,
        signals: {
          likes,
          updated_at: modifiedIso,
          topics: tags,
        },
        homepage_needs_verification: true,
      });
    }
  }

  return [candidates, failures];
}

function decodeXmlText(value: string): string {
  const withoutCdata = value.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1");
  return withoutCdata
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'");
}

function extractTagText(block: string, tagName: string): string {
  const match = block.match(new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i"));
  return match ? decodeXmlText(match[1].trim()) : "";
}

function extractAlternateLink(block: string): string | null {
  const linkTags = block.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    const rel = tag.match(/rel=["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
    if ((!rel || rel === "alternate") && href) {
      return decodeXmlText(href);
    }
  }
  return null;
}

/** Parse Product Hunt Atom feed entries into verified-format tool candidates. */
export function parseProductHuntAtomFeed(
  xml: string,
  categoryTag: string,
  now: Date = new Date(),
): CandidateRecord[] {
  const cutoffMs = now.getTime() - 30 * 86_400_000;
  const entryMatches = xml.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) ?? [];
  const results: CandidateRecord[] = [];

  for (const entry of entryMatches) {
    const rawHref = extractAlternateLink(entry);
    const productUrl = normalizeUrl(rawHref);
    if (!productUrl) continue;

    const title = clean(extractTagText(entry, "title"), 120);
    if (!title) continue;

    const rawContent = extractTagText(entry, "content");
    const decodedHtml = decodeXmlText(rawContent);
    const paragraph = decodedHtml.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? decodedHtml;
    const description = clean(paragraph.replace(/<[^>]+>/g, " "), 500);
    const combinedLower = `${title} ${description}`.toLowerCase();
    if (EXCLUSION_TERMS.some((term) => containsPhrase(combinedLower, term))) continue;

    const publishedRaw = extractTagText(entry, "published") || extractTagText(entry, "updated");
    const publishedMs = Date.parse(publishedRaw);
    if (!Number.isNaN(publishedMs) && publishedMs < cutoffMs) continue;
    const publishedIso = !Number.isNaN(publishedMs) ? new Date(publishedMs).toISOString() : now.toISOString();

    results.push({
      name: title,
      description: description || `${title} launched on Product Hunt.`,
      url: productUrl,
      source_url: productUrl,
      source_type: "product_hunt",
      published_at: publishedIso,
      signals: {
        updated_at: publishedIso,
        topics: ["product-hunt", categoryTag],
      },
    });
  }

  return results;
}

export async function productHuntCandidates(
  now: Date = new Date(),
  deps: ToolDiscoveryDependencies = {},
): Promise<[CandidateRecord[], string[]]> {
  const getPublicText = deps.fetchPublicText ?? fetchPublicText;
  const candidates: CandidateRecord[] = [];
  const failures: string[] = [];
  const seen = new Set<string>();

  const batches = await mapWithConcurrency(PRODUCT_HUNT_FEEDS, 2, async (feed) => {
    try {
      const xml = await getPublicText(feed.url);
      return { feed, entries: parseProductHuntAtomFeed(xml, feed.category, now), failure: null as string | null };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      return { feed, entries: [], failure: `Product Hunt (${feed.category}): ${err.name}: ${err.message}` };
    }
  });

  for (const { entries, failure } of batches) {
    if (failure) {
      failures.push(failure);
      continue;
    }
    for (const entry of entries) {
      if (!entry.url || seen.has(entry.url)) continue;
      seen.add(entry.url);
      candidates.push(entry);
    }
  }

  return [candidates, failures];
}

// ─── npm Registry ───
export async function npmCandidates(
  now: Date = new Date(),
  deps: ToolDiscoveryDependencies = {},
): Promise<[CandidateRecord[], string[]]> {
  const getPublicJson = deps.fetchPublic ?? fetchPublicJson;
  const candidates: CandidateRecord[] = [];
  const failures: string[] = [];

  // Search for AI-relevant packages on npm
  const queries = [
    "llm", "ai", "machine-learning", "agents", "mcp", "rag", "inference",
    "openai", "anthropic", "huggingface", "langchain", "llamaindex",
    "vector-database", "embedding", "transformers", "pytorch", "tensorflow"
  ];

  for (const query of queries) {
    try {
      const data = await getPublicJson<{
        objects: Array<{
          package: {
            name: string;
            description: string;
            version: string;
            keywords: string[];
            links: { repository?: string; homepage?: string; npm?: string };
            publisher?: { username: string; email: string };
            score: { final: number; detail: { quality: number; popularity: number; maintenance: number } };
            downloads?: { lastWeek: number; lastMonth: number; lastYear: number };
          };
        }>;
      }>(`https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=25&boostExact=false`);
      
      if (!data?.objects) continue;
      
      for (const obj of data.objects) {
        const pkg = obj.package;
        if (!pkg.name || !pkg.description) continue;
        
        const repoUrl = pkg.links?.repository || pkg.links?.homepage || pkg.links?.npm || `https://www.npmjs.com/package/${pkg.name}`;
        const downloads = pkg.downloads?.lastMonth || 0;
        
        // Filter for packages with meaningful downloads (>100/month) or high quality score
        if (downloads < 100 && (obj.package.score?.detail?.quality || 0) < 0.7) continue;
        
        candidates.push({
          name: pkg.name,
          description: clean(pkg.description, 500),
          url: repoUrl,
          source_url: `https://www.npmjs.com/package/${pkg.name}`,
          source_type: "npm",
          published_at: now.toISOString(),
          repository_created_at: null,
          signals: {
            npm_downloads_monthly: downloads,
            npm_downloads_weekly: pkg.downloads?.lastWeek || 0,
            npm_quality_score: obj.package.score?.detail?.quality || 0,
            npm_popularity_score: obj.package.score?.detail?.popularity || 0,
            npm_maintenance_score: obj.package.score?.detail?.maintenance || 0,
            npm_final_score: obj.package.score?.final || 0,
            npm_version: pkg.version,
            npm_keywords: pkg.keywords || [],
          },
          categories: [toolCategory(`${pkg.description} ${(pkg.keywords || []).join(" ")}`)],
        });
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      failures.push(`npm search (${query}): ${err.name}: ${err.message}`);
    }
  }

  return [candidates, failures];
}

// ─── PyPI Registry ───
export async function pypiCandidates(
  now: Date = new Date(),
  deps: ToolDiscoveryDependencies = {},
): Promise<[CandidateRecord[], string[]]> {
  const getPublicJson = deps.fetchPublic ?? fetchPublicJson;
  const candidates: CandidateRecord[] = [];
  const failures: string[] = [];

  // Search for AI-relevant packages on PyPI
  const queries = [
    "llm", "ai", "machine-learning", "agents", "mcp", "rag", "inference",
    "openai", "anthropic", "huggingface", "langchain", "llamaindex",
    "vector-database", "embedding", "transformers", "pytorch", "tensorflow",
    "fastapi", "streamlit", "gradio", "chainlit"
  ];

  for (const query of queries) {
    try {
      const data = await getPublicJson<{
        projects: Array<{
          name: string;
          summary: string;
          version: string;
          _pypi_ordering?: number;
        }>;
      }>(`https://pypi.org/search/?q=${encodeURIComponent(query)}&page=1&format=json`);
      
      if (!data?.projects) continue;
      
      for (const proj of data.projects.slice(0, 15)) {
        if (!proj.name || !proj.summary) continue;
        
        // Fetch detailed metadata for this package
        try {
          const pkgData = await getPublicJson<{
            info: {
              name: string;
              summary: string;
              version: string;
              description: string;
              description_content_type: string;
              author: string;
              author_email: string;
              maintainer: string;
              maintainer_email: string;
              home_page: string;
              project_url: string;
              download_url: string;
              download_urls: Array<{ url: string; upload_time: string; python_version: string; size: number }>;
              license: string;
              keywords: string;
              classifiers: string[];
              requires_dist: string[];
              yanked: boolean;
              yanked_reason: string;
            };
          }>(`https://pypi.org/pypi/${encodeURIComponent(proj.name)}/json`);
          
          const info = pkgData?.info;
          if (!info) continue;
          
          const repoUrl = info.home_page || info.project_url || `https://pypi.org/project/${info.name}/`;
          const description = info.description || info.summary || "";
          const keywords = info.keywords ? info.keywords.split(/[,;\s]+/) : [];
          const classifiers = info.classifiers || [];
          
          // Estimate popularity from classifiers and download URLs
          const isAiRelevant = classifiers.some((c: string) => 
            c.includes("Artificial Intelligence") || 
            c.includes("Machine Learning") ||
            c.includes("Natural Language") ||
            c.includes("Computer Vision") ||
            c.includes("Scientific/Engineering :: Artificial Intelligence")
          ) || keywords.some((k: string) => 
            ["ai", "llm", "machine-learning", "agent", "mcp", "rag", "inference", "transformer", "embedding"].some(t => k.toLowerCase().includes(t))
          );
          
          if (!isAiRelevant) continue;
          
          // Estimate monthly downloads from recent download URLs (rough heuristic)
          const recentDownloads = info.download_urls?.filter((d: { upload_time: string }) => {
            const uploadTime = new Date(d.upload_time);
            const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            return uploadTime > monthAgo;
          }).length || 0;
          
          candidates.push({
            name: info.name,
            description: clean(description, 500),
            url: repoUrl,
            source_url: `https://pypi.org/project/${info.name}/`,
            source_type: "pypi",
            published_at: now.toISOString(),
            repository_created_at: null,
            signals: {
              pypi_version: info.version,
              pypi_license: info.license,
              pypi_classifiers: classifiers,
              pypi_keywords: keywords,
              pypi_recent_uploads: recentDownloads,
              pypi_requires_dist: info.requires_dist || [],
            },
            categories: [toolCategory(`${description} ${keywords.join(" ")}`)],
          });
        } catch {
          // Skip packages that fail detailed fetch
        }
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      failures.push(`PyPI search (${query}): ${err.name}: ${err.message}`);
    }
  }

  return [candidates, failures];
}

export function mergeCandidates(candidates: CandidateRecord[]): CandidateRecord[] {
  const merged = new Map<string, CandidateRecord>();
  for (const candidate of candidates) {
    // Trust Pack: never collect grey-market account/subscription resale listings.
    if (
      isAccountResaleListing({
        name: candidate.name,
        description: candidate.description,
        url: candidate.url,
        homepage: candidate.source_url,
      })
    ) {
      continue;
    }
    const url = normalizeUrl(candidate.url);
    if (!url) continue;
    let current = merged.get(url);
    const source: DiscoverySourceRecord = {
      type: candidate.source_type ?? null,
      url: candidate.source_url ?? null,
      published_at: candidate.published_at ?? null,
      repository_created_at: candidate.repository_created_at ?? null,
    };
    if (!current) {
      current = {
        name: candidate.name,
        description: candidate.description,
        url,
        source_urls: [],
        discovery_sources: [],
        source_types: [],
        signals: {},
        categories: [],
      };
      merged.set(url, current);
    }

    if (candidate.source_type && !current.source_types?.includes(candidate.source_type)) {
      current.source_types?.push(candidate.source_type);
    }
    const sourceSerialized = JSON.stringify(source);
    if (!current.discovery_sources?.some((entry) => JSON.stringify(entry) === sourceSerialized)) {
      current.discovery_sources?.push(source);
    }
    if (candidate.source_url && !current.source_urls?.includes(candidate.source_url)) {
      current.source_urls?.push(candidate.source_url);
    }

    for (const [key, value] of Object.entries(candidate.signals ?? {})) {
      if (key === "stars" || key === "forks" || key === "points" || key === "comments" || key === "likes") {
        current.signals![key] = Math.max(safeInt(current.signals?.[key]), safeInt(value));
      } else if (value && current.signals?.[key] === undefined) {
        current.signals![key] = value;
      }
    }

    const description = candidate.description ?? "";
    if (description.length > (current.description ?? "").length) {
      current.description = description;
    }
    if (candidate.homepage_needs_verification) {
      current.homepage_needs_verification = true;
    }
    if (candidate.author && !current.author) {
      current.author = candidate.author;
    }
    if (candidate.repository_name) {
      current.repository_names = [
        ...new Set([...(current.repository_names ?? []), candidate.repository_name]),
      ].sort();
    }
  }
  return [...merged.values()];
}

export function selectTopCandidates(combined: CandidateRecord[], limit = MAX_CANDIDATES): CandidateRecord[] {
  if (combined.length <= limit) return combined;
  const selected = new Set<number>();
  for (const sourceType of ["product_hunt", "hacker_news", "huggingface"] as const) {
    let count = 0;
    for (let i = 0; i < combined.length; i += 1) {
      if (combined[i].source_types?.includes(sourceType)) {
        selected.add(i);
        count += 1;
        if (count >= 25) break;
      }
    }
  }
  for (let i = 0; i < combined.length && selected.size < limit; i += 1) {
    selected.add(i);
  }
  return [...selected].sort((a, b) => a - b).slice(0, limit).map((idx) => combined[idx]);
}

export function selectVerificationIndices(
  combined: CandidateRecord[],
  budget = MAX_PAGE_VERIFICATIONS,
): number[] {
  const hnMandatory: number[] = [];
  const hfMandatory: number[] = [];
  const optional: number[] = [];
  for (let i = 0; i < combined.length; i += 1) {
    const candidate = combined[i];
    const sourceTypes = candidate.source_types ?? [];
    if (sourceTypes.includes("product_hunt") && sourceTypes.length === 1 && !candidate.homepage_needs_verification) {
      continue;
    }
    // npm/pypi packages don't need page verification since they have structured registry data
    const isRegistrySource = sourceTypes.includes("npm") || sourceTypes.includes("pypi");
    const isGithub = sourceTypes.includes("github");
    const needsPage =
      sourceTypes.includes("hacker_news") ||
      sourceTypes.includes("huggingface") ||
      Boolean(candidate.homepage_needs_verification);
    if (!needsPage || isRegistrySource) continue;
    if (sourceTypes.includes("huggingface") && !isGithub) {
      hfMandatory.push(i);
    } else if (sourceTypes.includes("hacker_news") && !isGithub) {
      hnMandatory.push(i);
    } else {
      optional.push(i);
    }
  }
  const interleavedMandatory: number[] = [];
  const maxMandatory = Math.max(hnMandatory.length, hfMandatory.length);
  for (let i = 0; i < maxMandatory; i += 1) {
    if (i < hnMandatory.length) interleavedMandatory.push(hnMandatory[i]);
    if (i < hfMandatory.length) interleavedMandatory.push(hfMandatory[i]);
  }
  return [...interleavedMandatory, ...optional].slice(0, budget);
}

export async function discoverTools(
  options: {
    now?: Date;
    collectGithub?: typeof githubCandidates;
    collectHackerNews?: typeof hackerNewsCandidates;
    collectHuggingFace?: typeof huggingfaceSpaceCandidates;
    collectProductHunt?: typeof productHuntCandidates;
    collectNpm?: typeof npmCandidates;
    collectPypi?: typeof pypiCandidates;
    verifyPage?: (url: string) => Promise<PageMetadata | null>;
  } = {},
) {
  const current = options.now ?? new Date();
  const runGithub = options.collectGithub ?? ((d: Date) => githubCandidates(d));
  const runHn = options.collectHackerNews ?? ((d: Date) => hackerNewsCandidates(d));
  const runHf = options.collectHuggingFace ?? ((d: Date) => huggingfaceSpaceCandidates(d));
  const runPh = options.collectProductHunt ?? ((d: Date) => productHuntCandidates(d));
  const runNpm = options.collectNpm ?? ((d: Date) => npmCandidates(d));
  const runPypi = options.collectPypi ?? ((d: Date) => pypiCandidates(d));
  const verifyFn = options.verifyPage ?? ((url: string) => verifyProductPage(url));

  return withRunJsonCache(async () => {
    const [
      [github, githubFailures],
      [hackerNews, hnFailures],
      [huggingface, hfFailures],
      [productHunt, phFailures],
      [npm, npmFailures],
      [pypi, pypiFailures],
    ] = await Promise.all([
      runGithub(current), 
      runHn(current), 
      runHf(current), 
      runPh(current),
      runNpm(current),
      runPypi(current),
    ]);

    const failures = [...githubFailures, ...hnFailures, ...hfFailures, ...phFailures, ...npmFailures, ...pypiFailures];
    let combined = mergeCandidates([...github, ...hackerNews, ...huggingface, ...productHunt, ...npm, ...pypi]);
    combined.sort((a, b) => {
      const scoreDiff = candidateSignalScore(b) - candidateSignalScore(a);
      if (scoreDiff !== 0) return scoreDiff;
      return candidateFreshness(b).localeCompare(candidateFreshness(a));
    });
    combined = selectTopCandidates(combined, MAX_CANDIDATES);

    const verifyIndices = selectVerificationIndices(combined, MAX_PAGE_VERIFICATIONS);
    const pagesByIndex = new Map<number, PageMetadata | null>();
    if (verifyIndices.length > 0) {
      const verifiedPages = await mapWithConcurrency(verifyIndices, 6, async (idx) => {
        const targetUrl = combined[idx].url;
        return targetUrl ? verifyFn(targetUrl) : null;
      });
      verifyIndices.forEach((idx, pos) => pagesByIndex.set(idx, verifiedPages[pos]));
    }

    const verified: ToolWithIconHints[] = [];

    for (let i = 0; i < combined.length; i += 1) {
      const candidate = combined[i];
      const page = pagesByIndex.get(i) ?? null;
      const sourceTypes = candidate.source_types ?? [];
      const isHackerNews = sourceTypes.includes("hacker_news");
      const isHuggingface = sourceTypes.includes("huggingface");
      const isProductHunt = sourceTypes.includes("product_hunt");

      if (isHackerNews && !page && !isHuggingface && !isProductHunt) {
        continue;
      }

      let name = candidate.name || "Unnamed tool";
      let description = candidate.description || "";
      let finalUrl = candidate.url || "";
      let verificationMethod: string;
      let verifiedAt: string;

      const resolvedPageUrl = page?.url || finalUrl;
      if (isProductHunt && !isCodeRepoUrl(finalUrl)) {
        verificationMethod = "product_hunt_atom_feed";
        verifiedAt = current.toISOString();
      } else if (page && !isCodeRepoUrl(resolvedPageUrl) && !/https?:\/\/(?:www\.)?huggingface\.co\/papers\//i.test(resolvedPageUrl)) {
        name = selectProductName(page, name);
        if (hasUsefulDescription(page.page_description)) {
          description = page.page_description!;
        }
        finalUrl = resolvedPageUrl;
        verificationMethod = "public_product_page_http";
        verifiedAt = page.verified_at || current.toISOString();
      } else if (isHuggingface && !isCodeRepoUrl(finalUrl)) {
        verificationMethod = "huggingface_space_api";
        verifiedAt = current.toISOString();
      } else {
        continue;
      }

      if (
        !isProductHunt &&
        !isHuggingface &&
        !isToolCandidate(name, description) &&
        !isToolCandidate(candidate.name, candidate.description)
      ) {
        continue;
      }

      const sourceRecords = (candidate.discovery_sources ?? []).flatMap((src): ToolDiscoverySource[] => {
        if (!isToolDiscoverySourceType(src.type)) return [];
        const cleaned: ToolDiscoverySource = { type: src.type };
        if (src.url) cleaned.url = src.url;
        if (src.published_at) cleaned.published_at = src.published_at;
        if (src.repository_created_at) cleaned.repository_created_at = src.repository_created_at;
        return [cleaned];
      });
      const publishedDates = sourceRecords
        .map((src) => src.published_at)
        .filter((d): d is string => Boolean(d))
        .sort();
      const createdDates = sourceRecords
        .map((src) => src.repository_created_at)
        .filter((d): d is string => Boolean(d))
        .sort();

      const topicText = Array.isArray(candidate.signals?.topics)
        ? candidate.signals.topics.join(" ")
        : "";

      verified.push({
        name: clean(name, 120),
        description: clean(description, 500),
        url: finalUrl,
        ...(candidate.author ? { author: clean(candidate.author, 100) } : {}),
        categories: [toolCategory(`${name} ${description} ${topicText}`)],
        published_at: publishedDates.length > 0 ? publishedDates[publishedDates.length - 1] : null,
        repository_created_at: createdDates.length > 0 ? createdDates[createdDates.length - 1] : null,
        discovery_sources: sourceRecords,
        source_urls: candidate.source_urls ?? [],
        signals: candidate.signals ?? {},
        icon_hints: {
          page_url: page?.url || finalUrl,
          icon_urls: page?.icon_urls ?? [],
          manifest_url: page?.manifest_url ?? null,
          apple_touch_icon_urls: page?.apple_touch_icon_urls ?? [],
        },
        verification: {
          status: "verified",
          method: verificationMethod,
          verified_at: verifiedAt,
        },
      });
    }

    const byUrl = new Map<string, (typeof verified)[number]>();
    for (const item of verified) {
      const normalized = normalizeUrl(item.url);
      if (!normalized) continue;
      const existing = byUrl.get(normalized);
      if (!existing) {
        byUrl.set(normalized, item);
        continue;
      }
      const seen = new Set(existing.discovery_sources.map((src) => JSON.stringify(src)));
      for (const src of item.discovery_sources) {
        const key = JSON.stringify(src);
        if (!seen.has(key)) {
          existing.discovery_sources.push(src);
          seen.add(key);
        }
      }
      existing.source_urls = [...new Set([...(existing.source_urls ?? []), ...(item.source_urls ?? [])])].sort();
      existing.author ??= item.author;
      existing.icon_hints ??= item.icon_hints;
    }

    const items = [...byUrl.values()].sort((a, b) => {
      const scoreDiff = candidateSignalScore(b) - candidateSignalScore(a);
      if (scoreDiff !== 0) return scoreDiff;
      return candidateFreshness(b).localeCompare(candidateFreshness(a));
    });

    return {
      schema_version: 2,
      generated_at: current.toISOString(),
      total: items.length,
      sources: [
        { name: "GitHub Repository Search API", status: githubFailures.length === 0 ? "available" : "partial" },
        { name: "Hacker News Algolia Show HN", status: hnFailures.length === 0 ? "available" : "partial" },
        { name: "Hugging Face Spaces API", status: hfFailures.length === 0 ? "available" : "partial" },
        { name: "Product Hunt Atom Feeds", status: phFailures.length === 0 ? "available" : "partial" },
      ],
      sources_unavailable: failures,
      verification_note:
        "Verified means the candidate was returned by a public source API and, for Show HN submissions and Hugging Face Spaces, the public product page was reachable. It is not an endorsement or a security audit.",
      items,
    };
  });
}

export async function saveToolSnapshot(
  report: { generated_at: string; items: unknown[] },
  snapshotsDir: string = "reports/tool-snapshots",
): Promise<string> {
  const dateText = /^\d{4}-\d{2}-\d{2}/.test(report.generated_at)
    ? report.generated_at.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const resolvedDir = path.resolve(snapshotsDir);
  await fs.mkdir(resolvedDir, { recursive: true });
  const snapshotPath = path.join(resolvedDir, `${dateText}.json`);
  await fs.writeFile(
    snapshotPath,
    `${JSON.stringify({ date: dateText, generated_at: report.generated_at, items: report.items }, null, 2)}\n`,
    "utf8",
  );
  return snapshotPath;
}

async function main(): Promise<void> {
  const report = await discoverTools();
  const outputDir = path.resolve("reports");
  await fs.mkdir(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, "tools.json");
  if (report.total === 0) {
    const hasExisting = await fs.stat(outputPath).then(() => true).catch(() => false);
    if (hasExisting) {
      console.warn("Tool discovery returned 0 verified items; preserving existing reports/tools.json.");
      return;
    }
  }
  const iconCount = await cacheDiscoveredToolIcons(report.items);
  await fs.writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  const snapshotPath = await saveToolSnapshot(report);
  console.log(`Created reports/tools.json (${snapshotPath}) with ${report.total} verified tool candidates and ${iconCount} cached app icons.`);
  if (report.sources_unavailable.length > 0) {
    console.log("Some discovery queries were unavailable:");
    console.log(report.sources_unavailable.join("\n"));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}

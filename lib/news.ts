import { readFile } from "node:fs/promises";
import path from "node:path";
import type {
  NewsArticle,
  NewsCategory,
  NewsReport,
  RadarDispatchItem,
  RadarItem,
  RadarReport,
} from "../types/radar.ts";

export interface NewsFeedSource {
  sourceId: string;
  sourceName: string;
  category: NewsCategory;
  url: string;
  kind: "xml" | "hn_algolia";
}

export const DEFAULT_NEWS_FEEDS: readonly NewsFeedSource[] = [
  // ─── AI Lab / Vendor Blogs ───
  {
    sourceId: "openai",
    sourceName: "OpenAI News",
    category: "AI Labs",
    url: "https://openai.com/news/rss.xml",
    kind: "xml",
  },
  {
    sourceId: "huggingface-blog",
    sourceName: "Hugging Face Blog",
    category: "AI Labs",
    url: "https://huggingface.co/blog/feed.xml",
    kind: "xml",
  },
  {
    sourceId: "google-ai-blog",
    sourceName: "Google AI Blog",
    category: "AI Labs",
    url: "https://ai.googleblog.com/feeds/posts/default",
    kind: "xml",
  },
  {
    sourceId: "deepmind-blog",
    sourceName: "DeepMind Blog",
    category: "AI Labs",
    url: "https://deepmind.google/blog/rss.xml",
    kind: "xml",
  },
  {
    sourceId: "anthropic-blog",
    sourceName: "Anthropic Blog",
    category: "AI Labs",
    url: "https://www.anthropic.com/news/feed.xml",
    kind: "xml",
  },
  {
    sourceId: "meta-ai-blog",
    sourceName: "Meta AI Blog",
    category: "AI Labs",
    url: "https://ai.meta.com/blog/rss/",
    kind: "xml",
  },
  {
    sourceId: "nvidia-blog",
    sourceName: "NVIDIA AI Blog",
    category: "AI Labs",
    url: "https://blogs.nvidia.com/blog/category/ai/feed/",
    kind: "xml",
  },
  {
    sourceId: "microsoft-ai-blog",
    sourceName: "Microsoft AI Blog",
    category: "AI Labs",
    url: "https://www.microsoft.com/en-us/research/blog/feed/",
    kind: "xml",
  },
  {
    sourceId: "cohere-blog",
    sourceName: "Cohere Blog",
    category: "AI Labs",
    url: "https://cohere.com/blog/rss.xml",
    kind: "xml",
  },
  {
    sourceId: "mistral-blog",
    sourceName: "Mistral AI Blog",
    category: "AI Labs",
    url: "https://mistral.ai/news/rss.xml",
    kind: "xml",
  },

  // ─── Research Paper Feeds (ArXiv) ───
  {
    sourceId: "arxiv-cs-ai",
    sourceName: "ArXiv cs.AI",
    category: "Research Papers",
    url: "https://export.arxiv.org/rss/cs.AI",
    kind: "xml",
  },
  {
    sourceId: "arxiv-cs-lg",
    sourceName: "ArXiv cs.LG (Machine Learning)",
    category: "Research Papers",
    url: "https://export.arxiv.org/rss/cs.LG",
    kind: "xml",
  },
  {
    sourceId: "arxiv-cs-cl",
    sourceName: "ArXiv cs.CL (Computation & Language)",
    category: "Research Papers",
    url: "https://export.arxiv.org/rss/cs.CL",
    kind: "xml",
  },
  {
    sourceId: "arxiv-cs-cv",
    sourceName: "ArXiv cs.CV (Computer Vision)",
    category: "Research Papers",
    url: "https://export.arxiv.org/rss/cs.CV",
    kind: "xml",
  },
  {
    sourceId: "arxiv-stat-ml",
    sourceName: "ArXiv stat.ML (Statistics & ML)",
    category: "Research Papers",
    url: "https://export.arxiv.org/rss/stat.ML",
    kind: "xml",
  },

  // ─── Engineering & Industry ───
  {
    sourceId: "simon-willison",
    sourceName: "Simon Willison",
    category: "Engineering",
    url: "https://simonwillison.net/atom/everything/",
    kind: "xml",
  },
  {
    sourceId: "techcrunch-ai",
    sourceName: "TechCrunch AI",
    category: "Industry News",
    url: "https://techcrunch.com/category/artificial-intelligence/feed/",
    kind: "xml",
  },
  {
    sourceId: "venturebeat-ai",
    sourceName: "VentureBeat AI",
    category: "Industry News",
    url: "https://venturebeat.com/category/ai/feed/",
    kind: "xml",
  },
  {
    sourceId: "the-verge-ai",
    sourceName: "The Verge AI",
    category: "Industry News",
    url: "https://www.theverge.com/ai-artificial-intelligence/rss/index.xml",
    kind: "xml",
  },

  // ─── Community ───
  {
    sourceId: "hn-ai-stories",
    sourceName: "Hacker News AI",
    category: "Community",
    url: "https://hn.algolia.com/api/v1/search_by_date?tags=story&query=AI&numericFilters=points%3E%3D15&hitsPerPage=15",
    kind: "hn_algolia",
  },
  {
    sourceId: "hn-llm-stories",
    sourceName: "Hacker News LLM",
    category: "Community",
    url: "https://hn.algolia.com/api/v1/search_by_date?tags=story&query=LLM&numericFilters=points%3E%3D15&hitsPerPage=15",
    kind: "hn_algolia",
  },
  {
    sourceId: "hn-agent-stories",
    sourceName: "Hacker News Agents",
    category: "Community",
    url: "https://hn.algolia.com/api/v1/search_by_date?tags=story&query=agent&numericFilters=points%3E%3D15&hitsPerPage=15",
    kind: "hn_algolia",
  },
];

const NEWS_REPORT_URL =
  process.env.NEWS_REPORT_URL ??
  "https://raw.githubusercontent.com/sunilkarki98/ai-tech-radar/main/reports/news.json";

const DEFAULT_FETCH_TIMEOUT_MS = 4000;
const STALE_SNAPSHOT_MS = 6 * 60 * 60 * 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&nbsp;/gi, " ");
}

function stripHtmlToPlain(html: string, maxLen = 280): string {
  const decoded = decodeXmlEntities(html);
  const plain = decoded
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= maxLen) return plain;
  const sliced = plain.slice(0, maxLen).replace(/\s+\S*$/, "").trim();
  return `${sliced}…`;
}

function extractTagContent(block: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = block.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i"));
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return "";
}

function extractAtomLink(block: string): string | null {
  const linkTags = block.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    const rel = tag.match(/rel=["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
    if ((!rel || rel === "alternate") && href) {
      return decodeXmlEntities(href).trim();
    }
  }
  const plainLink = extractTagContent(block, ["link", "id"]);
  return plainLink ? decodeXmlEntities(plainLink).trim() : null;
}

function parseIsoDate(raw: string, fallback: Date): string {
  const cleaned = stripHtmlToPlain(raw, 80);
  const ms = Date.parse(cleaned);
  return Number.isNaN(ms) ? fallback.toISOString() : new Date(ms).toISOString();
}

export function parseFeedXml(
  xml: string,
  meta: {
    sourceId: string;
    sourceName: string;
    category: NewsCategory;
    sourceUrl: string;
    now?: Date;
    limit?: number;
  },
): NewsArticle[] {
  const fallbackNow = meta.now ?? new Date();
  const limit = meta.limit ?? 12;
  const itemBlocks = xml.match(/<(?:item|entry)\b[^>]*>[\s\S]*?<\/(?:item|entry)>/gi) ?? [];
  const results: NewsArticle[] = [];

  for (const block of itemBlocks) {
    if (results.length >= limit) break;
    const isEntry = /^<entry\b/i.test(block.trim());
    const rawLink = isEntry
      ? extractAtomLink(block)
      : decodeXmlEntities(extractTagContent(block, ["link"])).trim();
    if (!isHttpUrl(rawLink)) continue;

    const title = stripHtmlToPlain(extractTagContent(block, ["title"]), 180);
    if (!title) continue;

    const rawBody = extractTagContent(block, [
      "description",
      "summary",
      "content:encoded",
      "content",
    ]);
    const summary = stripHtmlToPlain(rawBody, 280) || `Read full article from ${meta.sourceName}.`;
    const authorRaw =
      extractTagContent(block, ["dc:creator", "author"]) || "";
    const author = stripHtmlToPlain(extractTagContent(authorRaw, ["name"]) || authorRaw, 80);
    const publishedRaw = extractTagContent(block, ["pubDate", "published", "updated", "dc:date"]);

    results.push({
      id: `${meta.sourceId}::${rawLink}`,
      title,
      url: rawLink,
      summary,
      published_at: parseIsoDate(publishedRaw, fallbackNow),
      sourceId: meta.sourceId,
      sourceName: meta.sourceName,
      sourceUrl: meta.sourceUrl,
      category: meta.category,
      ...(author ? { author } : {}),
    });
  }

  return results;
}

export function buildRadarDispatch(report: RadarReport | null, limit = 6): RadarDispatchItem[] {
  if (!report) return [];
  const dispatch: RadarDispatchItem[] = [];
  const seenUrls = new Set<string>();

  const candidatePool = (report.top_discoveries?.length ? [...report.top_discoveries, ...report.items] : report.items);
  const breakouts = candidatePool
    .filter(
      (item) =>
        !item.url.includes("huggingface.co/papers/") &&
        !item.url.includes("news.ycombinator.com/") &&
        !item.category.toLowerCase().includes("established") &&
        (typeof item.stars !== "number" || item.stars <= 25_000),
    )
    .slice(0, 3);

  for (const item of breakouts) {
    if (seenUrls.has(item.url)) continue;
    seenUrls.add(item.url);
    dispatch.push({
      title: item.title,
      summary: item.readme_summary || item.description || "Breakout open-source AI repository.",
      sourceHref: item.url,
      externalUrl: item.url,
      kind: "repo",
      categoryLabel: item.agent_type || item.category,
      releaseTag: item.latest_release_tag,
      stars: item.stars,
    });
  }

  const papers = report.items
    .filter((item) => item.category.toLowerCase().includes("paper") || item.url.includes("huggingface.co/papers/"))
    .slice(0, 3);

  for (const paper of papers) {
    if (seenUrls.has(paper.url)) continue;
    seenUrls.add(paper.url);
    dispatch.push({
      title: paper.title,
      summary: paper.description || "Daily Hugging Face AI research paper.",
      sourceHref: paper.url,
      externalUrl: paper.url,
      kind: "paper",
      categoryLabel: "HF Daily Paper",
      likes: paper.likes,
    });
  }

  return dispatch.slice(0, limit);
}

function canonicalNewsUrl(raw: string): string {
  try {
    const u = new URL(raw.trim());
    u.hash = "";
    for (const key of [...u.searchParams.keys()]) {
      if (key.startsWith("utm_") || key === "ref") u.searchParams.delete(key);
    }
    return u.toString();
  } catch {
    return raw.trim();
  }
}

export async function collectNews(options: {
  now?: Date;
  feeds?: readonly NewsFeedSource[];
  fetchText?: (url: string) => Promise<string>;
} = {}): Promise<NewsReport> {
  const now = options.now ?? new Date();
  const feeds = options.feeds ?? DEFAULT_NEWS_FEEDS;
  const fetchText =
    options.fetchText ??
    (async (url: string) => {
      const response = await fetch(url, {
        headers: { "User-Agent": "ai-tech-radar-news/1.0" },
        signal: AbortSignal.timeout(DEFAULT_FETCH_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} (${url})`);
      }
      return response.text();
    });

  const settled = await Promise.all(
    feeds.map(async (feed) => {
      try {
        const body = await fetchText(feed.url);
        if (feed.kind === "hn_algolia") {
          const parsed = JSON.parse(body) as {
            hits?: Array<{
              title?: string;
              url?: string;
              objectID?: string;
              story_text?: string;
              created_at?: string;
              points?: number;
              num_comments?: number;
              author?: string;
            }>;
          };
          const articles: NewsArticle[] = [];
          for (const hit of parsed.hits ?? []) {
            if (!hit?.title) continue;
            const discussionUrl = hit.objectID
              ? `https://news.ycombinator.com/item?id=${hit.objectID}`
              : undefined;
            const targetUrl = isHttpUrl(hit.url) ? hit.url : discussionUrl;
            if (!isHttpUrl(targetUrl)) continue;
            const summary =
              stripHtmlToPlain(hit.story_text || "", 260) ||
              `Featured AI story on Hacker News (${hit.points ?? 0} points, ${hit.num_comments ?? 0} comments).`;
            articles.push({
              id: `${feed.sourceId}::${hit.objectID ?? targetUrl}`,
              title: stripHtmlToPlain(hit.title, 180),
              url: targetUrl,
              summary,
              published_at: parseIsoDate(hit.created_at ?? "", now),
              sourceId: feed.sourceId,
              sourceName: feed.sourceName,
              sourceUrl: feed.url,
              category: feed.category,
              author: hit.author,
              points: typeof hit.points === "number" ? hit.points : undefined,
              comments: typeof hit.num_comments === "number" ? hit.num_comments : undefined,
              discussionUrl,
            });
          }
          return { feed, ok: true as const, items: articles };
        }

        const parsedItems = parseFeedXml(body, {
          sourceId: feed.sourceId,
          sourceName: feed.sourceName,
          category: feed.category,
          sourceUrl: feed.url,
          now,
        });
        return { feed, ok: parsedItems.length > 0, items: parsedItems };
      } catch {
        return { feed, ok: false as const, items: [] as NewsArticle[] };
      }
    }),
  );

  const byUrl = new Map<string, NewsArticle>();
  const sourcesUnavailable: string[] = [];
  const sourceStatuses: NewsReport["sources"] = [];

  for (const result of settled) {
    sourceStatuses.push({
      id: result.feed.sourceId,
      name: result.feed.sourceName,
      category: result.feed.category,
      url: result.feed.url,
      status: result.ok ? "available" : "unavailable",
    });
    if (!result.ok) {
      sourcesUnavailable.push(result.feed.sourceName);
    }
    for (const item of result.items) {
      const key = canonicalNewsUrl(item.url);
      if (!byUrl.has(key)) {
        byUrl.set(key, item);
      }
    }
  }

  const items = [...byUrl.values()].sort(
    (a, b) => Date.parse(b.published_at) - Date.parse(a.published_at),
  );

  return {
    schema_version: 1,
    generated_at: now.toISOString(),
    total: items.length,
    sources: sourceStatuses,
    sources_unavailable: sourcesUnavailable,
    items,
  };
}

export function validateNewsReport(value: unknown): NewsReport {
  if (!isRecord(value) || !Array.isArray(value.items) || typeof value.generated_at !== "string") {
    throw new Error("News report has an unexpected shape.");
  }

  const items = value.items.filter((entry): entry is NewsArticle => {
    if (!isRecord(entry)) return false;
    return (
      typeof entry.id === "string" &&
      typeof entry.title === "string" &&
      isHttpUrl(entry.url) &&
      typeof entry.summary === "string" &&
      typeof entry.published_at === "string" &&
      typeof entry.sourceName === "string"
    );
  });

  return {
    schema_version: typeof value.schema_version === "number" ? value.schema_version : 1,
    generated_at: value.generated_at,
    total: items.length,
    sources: Array.isArray(value.sources) ? (value.sources as NewsReport["sources"]) : [],
    sources_unavailable: Array.isArray(value.sources_unavailable)
      ? value.sources_unavailable.filter((s): s is string => typeof s === "string")
      : [],
    items,
  };
}

async function readLocalNewsSnapshot(): Promise<NewsReport | null> {
  try {
    const localPath = path.join(process.cwd(), "reports", "news.json");
    const raw = await readFile(localPath, "utf8");
    return validateNewsReport(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Converts Hugging Face daily research papers from RadarReport into NewsArticle entries. */
export function papersToNewsArticles(items: RadarItem[], fallbackDate?: string | null): NewsArticle[] {
  const articles: NewsArticle[] = [];
  for (const item of items) {
    const isPaper =
      item.url.includes("huggingface.co/papers/") ||
      item.category.toLowerCase().includes("paper");
    if (!isPaper || !isHttpUrl(item.url)) continue;

    const publishedAt =
      item.published_at ??
      (item.updated ? `${item.updated}T00:00:00.000Z` : undefined) ??
      fallbackDate ??
      new Date().toISOString();
    articles.push({
      id: `hf-papers::${item.url}`,
      title: item.title,
      url: item.url,
      summary: item.description || "Daily AI research paper featured on Hugging Face.",
      published_at: publishedAt,
      sourceId: "hf-daily-papers",
      sourceName: "Hugging Face Papers",
      sourceUrl: "https://huggingface.co/papers",
      category: "Research Papers",
      points: item.points,
      comments: item.comments,
      discussionUrl: item.discussion_url && isHttpUrl(item.discussion_url) ? item.discussion_url : undefined,
    });
  }
  return articles;
}

/** Merges NewsReport articles with daily research papers sorted newest first. */
export function mergeNewsAndPapers(
  newsReport: NewsReport | null,
  radarReport: RadarReport | null,
): NewsReport | null {
  const paperArticles = radarReport
    ? papersToNewsArticles(radarReport.items, radarReport.collected_at)
    : [];
  if (!newsReport && paperArticles.length === 0) return null;

  const baseItems = newsReport?.items ?? [];
  const seen = new Set(baseItems.map((entry) => canonicalNewsUrl(entry.url)));
  const merged = [...baseItems];
  for (const paper of paperArticles) {
    const key = canonicalNewsUrl(paper.url);
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(paper);
    }
  }
  merged.sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at));

  const sources = [...(newsReport?.sources ?? [])];
  if (paperArticles.length > 0 && !sources.some((s) => s.id === "hf-daily-papers")) {
    sources.push({
      id: "hf-daily-papers",
      name: "Hugging Face Papers",
      category: "Research Papers",
      url: "https://huggingface.co/papers",
      status: "available",
    });
  }

  return {
    schema_version: newsReport?.schema_version ?? 1,
    generated_at: newsReport?.generated_at ?? radarReport?.collected_at ?? new Date().toISOString(),
    total: merged.length,
    sources,
    sources_unavailable: newsReport?.sources_unavailable ?? [],
    items: merged,
  };
}

export async function getNewsReport(): Promise<NewsReport | null> {
  const localSnapshot = await readLocalNewsSnapshot();
  const localTs = localSnapshot ? Date.parse(localSnapshot.generated_at) : NaN;
  const nowMs = Date.now();

  if (localSnapshot && Number.isFinite(localTs) && nowMs - localTs < STALE_SNAPSHOT_MS) {
    return localSnapshot;
  }

  let remoteSnapshot: NewsReport | null = null;
  try {
    const requestInit: RequestInit & { next?: { revalidate?: number } } = {
      next: { revalidate: 900 },
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(4000),
    };
    const response = await fetch(NEWS_REPORT_URL, requestInit);
    if (response.ok) {
      const parsed = validateNewsReport(await response.json());
      if (parsed.items.length > 0) {
        remoteSnapshot = parsed;
      }
    }
  } catch {
    // Fall back to live collection or local snapshot below.
  }

  const remoteTs = remoteSnapshot ? Date.parse(remoteSnapshot.generated_at) : NaN;
  const freshestSnapshot =
    remoteSnapshot && (!Number.isFinite(localTs) || (Number.isFinite(remoteTs) && remoteTs >= localTs))
      ? remoteSnapshot
      : localSnapshot;
  const freshestTs = freshestSnapshot ? Date.parse(freshestSnapshot.generated_at) : NaN;

  if (freshestSnapshot && Number.isFinite(freshestTs) && nowMs - freshestTs < STALE_SNAPSHOT_MS) {
    return freshestSnapshot;
  }

  // During `next build`, static generation must not collect live feeds: the
  // collection can exceed the export worker's 60s budget and makes builds
  // fail whenever the daily snapshot is more than STALE_SNAPSHOT_MS old.
  // Serve the freshest saved snapshot instead; the daily collector refreshes
  // it, and runtime revalidation may still collect live.
  if (process.env.NEXT_PHASE !== "phase-production-build") {
    try {
      const live = await collectNews();
      if (live.items.length > 0) return live;
    } catch {
      // Fall back to freshest saved snapshot below.
    }
  }

  return freshestSnapshot;
}

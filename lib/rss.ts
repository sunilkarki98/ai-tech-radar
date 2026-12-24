import type { RadarItem, RadarReport } from "@/types/radar";
import {
  assignCategoriesForRadarItem,
  categoriesForSearchTerm,
  categoryFromLegacyParam,
  categoryLabel,
} from "./categories.ts";

export interface RssFeedOptions {
  siteUrl: string;
  category?: string | null;
  lane?: string | null;
  limit?: number;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toRfc822(dateValue?: string | null, fallbackDate?: string | null): string {
  const candidate = dateValue || fallbackDate;
  if (candidate) {
    const parsed = Date.parse(candidate);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toUTCString();
    }
  }
  return new Date().toUTCString();
}

function matchesFeedFilter(item: RadarItem, category?: string | null, lane?: string | null): boolean {
  const normalizedLane = lane?.trim().toLowerCase();
  if (normalizedLane === "agents" || normalizedLane === "agent") {
    return Boolean(item.agent_ecosystem) || item.category === "AI agent ecosystem";
  }
  if (normalizedLane === "demos") {
    return item.category === "Hugging Face AI demos";
  }
  if (normalizedLane === "papers") {
    return item.category === "Hugging Face AI papers";
  }
  if (normalizedLane === "hn") {
    return item.category === "Hacker News discussions";
  }

  const normalizedCategory = category?.trim().toLowerCase();
  if (normalizedCategory && normalizedCategory !== "all") {
    // Visitor category vocabulary: slug, id, label or synonym
    // (e.g. ?category=writing-marketing, ?category=copywriting).
    const wanted = new Set([
      ...(categoryFromLegacyParam(normalizedCategory)
        ? [categoryFromLegacyParam(normalizedCategory)!]
        : []),
      ...categoriesForSearchTerm(normalizedCategory),
    ]);
    if (wanted.size === 0) return false;
    return assignCategoriesForRadarItem(item).some((id) => wanted.has(id));
  }
  return true;
}

function feedRankScore(item: RadarItem): number {
  if (typeof item.breakout_score === "number") return item.breakout_score;
  if (typeof item.score === "number") return item.score;
  if (typeof item.points === "number") return 40 + Math.min(25, item.points / 10);
  if (typeof item.likes === "number") return 35 + Math.min(20, item.likes / 5);
  return 0;
}

function stripHtmlMarkup(value: string): string {
  return value
    .replace(/<\/?(?:p|br|div|span|strong|b|em|i|u|s|ul|ol|li|a|h[1-6]|blockquote|code|pre|img|hr|table|thead|tbody|tr|td|th|section|article|header|footer|small|sup|sub|del|ins|figure|figcaption|main|aside|nav|label|mark|time|details|summary)\b[^>]*>/gi, " ")
    .replace(/<\/?(?:p|br|div|span|strong|b|em|i|u|s|ul|ol|li|a|h[1-6]|blockquote|code|pre|img|hr|table|thead|tbody|tr|td|th|section|article|header|footer|small|sup|sub|del|ins|figure|figcaption|main|aside|nav|label|mark|time|details|summary)\b[^>]*$/gi, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function itemPublishedAt(item: RadarItem): string | null {
  const candidates = [
    item.published_at,
    item.pushed_at,
    item.latest_release_published_at,
    item.updated,
    item.created,
  ];
  return candidates.find(
    (value): value is string =>
      typeof value === "string" &&
      value.length > 0 &&
      Number.isFinite(Date.parse(value)),
  ) ?? null;
}

function itemPublishedTimestamp(item: RadarItem): number {
  const value = itemPublishedAt(item);
  const timestamp = value ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function buildItemSummary(item: RadarItem): string {
  const summary = stripHtmlMarkup(
    item.readme_summary || item.description || "Explore source details on AI Tech Radar.",
  );
  const metaParts: string[] = [assignCategoriesForRadarItem(item).map(categoryLabel).join(", ") || "Uncategorized"];
  if (typeof item.stars === "number") metaParts.push(`${item.stars.toLocaleString("en-US")} stars`);
  if (typeof item.score === "number") metaParts.push(`Signal ${item.score}/65`);
  if (item.latest_release_tag) metaParts.push(`Release ${item.latest_release_tag}`);
  if (item.cross_source_signals?.length) metaParts.push(`Also on: ${item.cross_source_signals.join(", ")}`);
  return `${summary} (${metaParts.join(" · ")}) — Source: ${item.url}`;
}

/** Build an RSS 2.0 XML document with the most recently updated items first. */
export function buildRssFeedXml(report: RadarReport | null, options: RssFeedOptions): string {
  const origin = options.siteUrl.replace(/\/+$/, "");
  const limit = Math.max(1, Math.min(50, options.limit ?? 30));
  const laneSuffix = options.lane ? ` (${options.lane})` : options.category ? ` (${options.category})` : "";
  const feedTitle = `AI Tech Radar${laneSuffix}`;
  const lastBuild = toRfc822(report?.collected_at, report?.date);

  const filtered = (report?.items ?? [])
    .filter((item) => matchesFeedFilter(item, options.category, options.lane))
    .sort((a, b) =>
      itemPublishedTimestamp(b) - itemPublishedTimestamp(a) ||
      feedRankScore(b) - feedRankScore(a),
    )
    .slice(0, limit);

  const itemsXml = filtered
    .map((item) => {
      const itemLink = item.url;
      const pubDate = toRfc822(itemPublishedAt(item), report?.date);
      const description = buildItemSummary(item);

      return [
        "    <item>",
        `      <title>${escapeXml(item.title)}</title>`,
        `      <link>${escapeXml(itemLink)}</link>`,
        `      <guid isPermaLink="false">${escapeXml(item.url)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        ...(assignCategoriesForRadarItem(item).length > 0
          ? assignCategoriesForRadarItem(item).map(
              (id) => `      <category>${escapeXml(categoryLabel(id))}</category>`,
            )
          : [`      <category>Uncategorized</category>`]),
        `      <description>${escapeXml(description)}</description>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  const selfParams = new URLSearchParams();
  if (options.lane) selfParams.set("lane", options.lane);
  if (options.category) selfParams.set("category", options.category);
  const selfQuery = selfParams.toString();
  const selfHref = selfQuery ? `${origin}/rss.xml?${selfQuery}` : `${origin}/rss.xml`;

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(feedTitle)}</title>`,
    `    <link>${escapeXml(`${origin}/explore`)}</link>`,
    `    <atom:link href="${escapeXml(selfHref)}" rel="self" type="application/rss+xml" />`,
    `    <description>${escapeXml("Daily verified open-source AI, agent infrastructure, Hugging Face demos, research papers, and technical discussions.")}</description>`,
    "    <language>en-us</language>",
    `    <lastBuildDate>${escapeXml(lastBuild)}</lastBuildDate>`,
    itemsXml,
    "  </channel>",
    "</rss>",
    "",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

import type { RadarItem, RadarReport } from "@/types/radar";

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

function projectSlug(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .split("/")
    .join("--")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{3,}/g, "--")
    .replace(/^-+|-+$/g, "");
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
    const categories = [item.category, ...(item.categories ?? [])].map((c) => c.toLowerCase());
    return categories.includes(normalizedCategory);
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

function buildItemSummary(item: RadarItem): string {
  const summary = item.readme_summary || item.description || "Explore source details on AI Tech Radar.";
  const metaParts: string[] = [item.category];
  if (typeof item.stars === "number") metaParts.push(`${item.stars.toLocaleString("en-US")} stars`);
  if (typeof item.score === "number") metaParts.push(`Signal ${item.score}/65`);
  if (item.latest_release_tag) metaParts.push(`Release ${item.latest_release_tag}`);
  if (item.cross_source_signals?.length) metaParts.push(`Also on: ${item.cross_source_signals.join(", ")}`);
  return `${summary} (${metaParts.join(" · ")}) — Source: ${item.url}`;
}

/** Build an RSS 2.0 XML document ordered by breakout signal score. */
export function buildRssFeedXml(report: RadarReport | null, options: RssFeedOptions): string {
  const origin = options.siteUrl.replace(/\/+$/, "");
  const limit = Math.max(1, Math.min(50, options.limit ?? 30));
  const laneSuffix = options.lane ? ` (${options.lane})` : options.category ? ` (${options.category})` : "";
  const feedTitle = `AI Tech Radar${laneSuffix}`;
  const lastBuild = toRfc822(report?.collected_at, report?.date);

  const filtered = (report?.items ?? [])
    .filter((item) => matchesFeedFilter(item, options.category, options.lane))
    .sort((a, b) => feedRankScore(b) - feedRankScore(a))
    .slice(0, limit);

  const itemsXml = filtered
    .map((item) => {
      const slug = projectSlug(item.title);
      const itemLink = slug ? `${origin}/tools/${slug}` : item.url;
      const pubDate = toRfc822(item.published_at ?? item.pushed_at ?? item.updated, report?.date);
      const description = buildItemSummary(item);

      return [
        "    <item>",
        `      <title>${escapeXml(item.title)}</title>`,
        `      <link>${escapeXml(itemLink)}</link>`,
        `      <guid isPermaLink="false">${escapeXml(item.url)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <category>${escapeXml(item.category)}</category>`,
        `      <description>${escapeXml(description)}</description>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(feedTitle)}</title>`,
    `    <link>${escapeXml(`${origin}/dashboard`)}</link>`,
    `    <atom:link href="${escapeXml(`${origin}/rss.xml`)}" rel="self" type="application/rss+xml" />`,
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

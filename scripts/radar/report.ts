import fs from "node:fs/promises";
import path from "node:path";
import { canonicalGithubUrl, type TrendProjectRecord } from "../build-trends.ts";
import { classifyDiscoveryCategory } from "../../lib/discovery-taxonomy.ts";
import { mapWithConcurrency, withRunJsonCache } from "../shared/http.ts";
import { findDuplicateGroups, safeInt } from "../shared/text.ts";
import { breakoutRankScore, buildAudienceEvidence } from "./scoring.ts";
import {
  githubLatestRelease,
  githubReadmeSummary,
  SOURCES,
  type RadarCollectorItem,
  type SourceContext,
  type SourceDefinition,
} from "./sources.ts";

export interface RadarSectionPayload {
  name: string;
  items: RadarCollectorItem[];
  filter_summary: RadarCollectorItem["ai_relevance_filter_summary"] | null;
}

function mergeEcosystemField(
  existing: RadarCollectorItem,
  item: RadarCollectorItem,
  flagKey: "agent_ecosystem" | "security_ecosystem",
  singleKey: "agent_type" | "security_type",
  listKey: "agent_types" | "security_types",
): void {
  if (!item[flagKey]) return;
  existing[flagKey] = true;
  if (!existing[singleKey] && item[singleKey]) {
    existing[singleKey] = item[singleKey];
  }
  const merged = [...new Set([
    ...(existing[listKey] ?? (existing[singleKey] ? [existing[singleKey]] : [])),
    ...(item[listKey] ?? (item[singleKey] ? [item[singleKey]] : [])),
  ])];
  if (merged.length > 0) {
    existing[listKey] = merged;
  }
}

export function mergeUniqueItem(uniqueItems: Map<string, RadarCollectorItem>, item: RadarCollectorItem): void {
  const existing = uniqueItems.get(item.url);
  if (!existing) {
    uniqueItems.set(item.url, item);
    return;
  }
  const categories = existing.categories ?? (existing.category ? [existing.category] : []);
  if (item.category && !categories.includes(item.category)) {
    categories.push(item.category);
  }
  existing.categories = categories;
  mergeEcosystemField(existing, item, "agent_ecosystem", "agent_type", "agent_types");
  mergeEcosystemField(existing, item, "security_ecosystem", "security_type", "security_types");
}

function formatSectionMarkdown(
  heading: string,
  items: RadarCollectorItem[],
  error: unknown,
  sections: string[],
  failures: string[],
  uniqueItems: Map<string, RadarCollectorItem>,
): RadarCollectorItem[] {
  sections.push(`## ${heading}`, "");
  if (heading.includes("Security & Ethical Hacking")) {
    sections.push("Use scanners and testing tools only on systems you own or have explicit permission to assess.", "");
  }

  const categoryItems: RadarCollectorItem[] = [];
  if (error !== null && error !== undefined) {
    const err = error instanceof Error ? error : new Error(String(error));
    failures.push(`${heading}: ${err.name}: ${err.message}`);
    sections.push(`_Source unavailable in this run: ${err.name}._`, "");
    return categoryItems;
  }

  for (const item of items) {
    if (!item || typeof item !== "object" || !item.url || !item.title) continue;
    item.audience_evidence = buildAudienceEvidence(item);
    categoryItems.push(item);
    mergeUniqueItem(uniqueItems, item);
  }

  categoryItems.sort((a, b) => {
    const scoreDiff = (b.score ?? -1) - (a.score ?? -1);
    if (scoreDiff !== 0) return scoreDiff;
    return safeInt(b.stars ?? b.points ?? b.likes) - safeInt(a.stars ?? a.points ?? a.likes);
  });

  const filterSummary = categoryItems[0]?.ai_relevance_filter_summary;
  if (filterSummary) {
    const reasons = Object.entries(filterSummary.rejection_reasons)
      .map(([reason, count]) => `${reason} (${count})`)
      .join("; ");
    sections.push(
      `_AI relevance filter: checked ${filterSummary.candidates_checked} candidates; rejected ${filterSummary.rejected_candidates}. ${reasons}_`,
      "",
    );
  }
  if (categoryItems.length === 0) {
    sections.push("_No matching items found in this category._", "");
  }

  for (const item of categoryItems) {
    sections.push(`### [${item.title}](${item.url})`);
    if (item.score !== null && item.score !== undefined) {
      sections.push(`*Signal score ${item.score}/65 · ${item.meta}*`);
      sections.push(item.description);
      if (item.license || (item.topics && item.topics.length > 0)) {
        const evidence: string[] = [];
        if (item.license) evidence.push(`license: ${item.license}`);
        if (item.topics && item.topics.length > 0) evidence.push(`topics: ${item.topics.slice(0, 8).join(", ")}`);
        sections.push(`Project details: ${evidence.join(" · ")}`);
      }
      sections.push(`Signals: ${(item.signals ?? []).join(" · ")}`);
    } else {
      sections.push(`*${item.meta}*`);
      sections.push(item.description);
      if (item.discussion_url) {
        const linkLabel = item.discussion_url.includes("github.com/") ? "Repository link" : "Hacker News discussion";
        sections.push(`[${linkLabel}](${item.discussion_url})`);
      }
    }
    sections.push("");
  }

  return categoryItems;
}

async function loadTrendsMap(trendsPath = path.resolve("reports", "trends.json")): Promise<Map<string, TrendProjectRecord>> {
  const byUrl = new Map<string, TrendProjectRecord>();
  try {
    const raw = await fs.readFile(trendsPath, "utf8");
    const parsed = JSON.parse(raw) as { projects?: TrendProjectRecord[] };
    if (!parsed || !Array.isArray(parsed.projects)) return byUrl;
    for (const project of parsed.projects) {
      const canonical = canonicalGithubUrl(project?.url);
      if (canonical) byUrl.set(canonical, project);
    }
  } catch {
    // Missing or unreadable trends.json is non-fatal during initial runs.
  }
  return byUrl;
}

export async function generateRadarReport(
  options: { now?: Date; sources?: SourceDefinition[]; ctx?: SourceContext; trendsPath?: string } = {},
) {
  const now = options.now ?? new Date();
  const sources = options.sources ?? SOURCES;
  const ctx: SourceContext = { now, ...(options.ctx ?? {}) };
  const date = now.toISOString().slice(0, 10);
  const utcClock = `${now.toISOString().slice(11, 16)} UTC`;

  const sections: string[] = [
    `# AI Tech Radar — ${date}`,
    "",
    `> Automatically collected at ${utcClock}. These are discovery leads, not endorsements. Open the source before sharing or relying on a claim.`,
    "",
    "> **Radar signal score (0–65)** combines recent activity (25), star adoption (20), fork activity (10), and repository completeness (10), with a 25-point penalty for archived or disabled repositories and a 20-point penalty for zero-fork star anomalies. The score is a sorting heuristic—not a quality, safety, or usefulness rating.",
    "",
  ];
  const failures: string[] = [];
  const jsonSections: RadarSectionPayload[] = [];
  const uniqueItems = new Map<string, RadarCollectorItem>();

  return withRunJsonCache(async () => {
    const [collected, trendsMap] = await Promise.all([
      mapWithConcurrency(sources, 4, async (entry) => {
        try {
          const items = await entry.collect(ctx);
          return { heading: entry.heading, items, error: null as unknown };
        } catch (error) {
          return { heading: entry.heading, items: [] as RadarCollectorItem[], error };
        }
      }),
      loadTrendsMap(options.trendsPath),
    ]);

    const hnGithubUrls = new Set<string>();
    const paperGithubUrls = new Set<string>();
    for (const { items } of collected) {
      for (const item of items) {
        if (item.category === "Hacker News discussions") {
          const candidate = canonicalGithubUrl(item.external_url ?? item.url);
          if (candidate) hnGithubUrls.add(candidate);
        } else if (item.category === "Hugging Face AI papers") {
          const candidate = canonicalGithubUrl(item.discussion_url ?? item.homepage);
          if (candidate) paperGithubUrls.add(candidate);
        }
      }
    }

    for (const { heading, items, error } of collected) {
      const categoryItems = formatSectionMarkdown(heading, items, error, sections, failures, uniqueItems);
      jsonSections.push({
        name: heading,
        items: categoryItems,
        filter_summary: categoryItems[0]?.ai_relevance_filter_summary ?? null,
      });
    }

    const rawItems = [...uniqueItems.values()];
    for (const item of rawItems) {
      const canonical = canonicalGithubUrl(item.url);
      if (!canonical) continue;
      const crossSignals: string[] = [];
      if (hnGithubUrls.has(canonical)) crossSignals.push("Hacker News");
      if (paperGithubUrls.has(canonical)) crossSignals.push("Hugging Face Daily Papers");
      if (crossSignals.length > 0) {
        item.cross_source_signals = crossSignals;
      }
    }

    const duplicateGroups = findDuplicateGroups(rawItems);
    for (const item of rawItems) {
      const canonical = canonicalGithubUrl(item.url);
      const trendEntry = canonical ? trendsMap.get(canonical) ?? null : null;
      item.breakout_score =
        item.score !== null && item.score !== undefined ? breakoutRankScore(item, trendEntry) : null;
    }

    // Collapse near-identical duplicate clusters to their top-ranked representative in emitted items/sections.
    const seenDuplicateGroups = new Set<string>();
    const rankedForDedup = [...rawItems].sort((a, b) => {
      const breakoutDiff = (b.breakout_score ?? -1) - (a.breakout_score ?? -1);
      if (breakoutDiff !== 0) return breakoutDiff;
      return (b.stars ?? 0) - (a.stars ?? 0);
    });
    const keptUrls = new Set<string>();
    for (const item of rankedForDedup) {
      const group = (item as { duplicate_review?: { group?: string } }).duplicate_review?.group;
      if (group) {
        if (seenDuplicateGroups.has(group)) continue;
        seenDuplicateGroups.add(group);
      }
      keptUrls.add(item.url);
    }

    const allItems = rawItems.filter((item) => keptUrls.has(item.url));
    for (const section of jsonSections) {
      section.items = section.items.filter((item) => keptUrls.has(item.url));
    }
    const total = allItems.length;

    const enrichmentCandidates = allItems
      .filter((item) => item.score !== null && item.score !== undefined)
      .sort((a, b) => {
        const aEmerging = (a.stars ?? 0) <= 25_000 ? 1 : 0;
        const bEmerging = (b.stars ?? 0) <= 25_000 ? 1 : 0;
        if (bEmerging !== aEmerging) return bEmerging - aEmerging;
        const breakoutDiff = (b.breakout_score ?? -1) - (a.breakout_score ?? -1);
        if (breakoutDiff !== 0) return breakoutDiff;
        return (b.score ?? -1) - (a.score ?? -1);
      });

    const topRankedForEnrichment = enrichmentCandidates.slice(0, 30);
    const enrichments = await mapWithConcurrency(topRankedForEnrichment, 6, async (item) => {
      const [summary, releaseInfo] = await Promise.all([
        githubReadmeSummary(item.title, ctx),
        githubLatestRelease(item.title, ctx),
      ]);
      return { summary, releaseInfo };
    });

    topRankedForEnrichment.forEach((item, index) => {
      const { summary, releaseInfo } = enrichments[index];
      if (summary) item.readme_summary = summary;
      Object.assign(item, releaseInfo);
      const canonical = canonicalGithubUrl(item.url);
      const trendEntry = canonical ? trendsMap.get(canonical) ?? null : null;
      item.breakout_score = breakoutRankScore(item, trendEntry);
      item.audience_evidence = buildAudienceEvidence(item);
    });

    // Keep the report's collection lane (category) separate from the item's topic.
    // This prevents "New projects" or "AI agent ecosystem" from masquerading as product categories.
    for (const item of allItems) {
      const evidence = [
        item.title,
        item.description,
        item.readme_summary,
        item.language,
        ...(item.topics ?? []),
        ...(item.tags ?? []),
        item.agent_type,
        ...(item.agent_types ?? []),
        item.security_type,
        ...(item.security_types ?? []),
      ].filter((value): value is string => typeof value === "string").join(" ");

      item.technology_category = item.category === "Hugging Face AI papers"
        ? "Research & science"
        : classifyDiscoveryCategory(evidence).label;
    }

    const rankedRepos = allItems
      .filter((item) => item.score !== null && item.score !== undefined)
      .sort((a, b) => {
        const breakoutDiff = (b.breakout_score ?? -1) - (a.breakout_score ?? -1);
        if (breakoutDiff !== 0) return breakoutDiff;
        const scoreDiff = (b.score ?? -1) - (a.score ?? -1);
        if (scoreDiff !== 0) return scoreDiff;
        return String(b.updated ?? "").localeCompare(String(a.updated ?? ""));
      });

    if (rankedRepos.length > 0) {
      sections.push("## Highest-scoring repository signals", "");
      rankedRepos.slice(0, 10).forEach((item, index) => {
        sections.push(
          `${index + 1}. [${item.title}](${item.url}) — **${item.score}/65** · ${(item.stars ?? 0).toLocaleString("en-US")} stars`,
        );
      });
      sections.push("");
    }

    if (duplicateGroups.length > 0) {
      sections.push(
        "## Possible duplicate repositories — review before featuring",
        "",
        "These projects were not removed. Similar names and descriptions are a signal for human review, not proof of copying or abuse.",
        "",
      );
      for (const group of duplicateGroups) {
        const links = group.repositories
          .map((name) => {
            const match = allItems.find((entry) => entry.title === name);
            return match ? `[${name}](${match.url})` : null;
          })
          .filter((entry): entry is string => Boolean(entry));
        sections.push(`- ${links.join(" · ")}`);
      }
      sections.push("");
    }

    sections.push(
      "---",
      "",
      `**Collected:** ${total} unique items · **Sources unavailable:** ${failures.length}`,
      "",
      "## How to evaluate a discovery",
      "1. Developers: inspect the documentation, license, maintenance, and integration fit.",
      "2. Founders: investigate the underlying problem, alternatives, and evidence of demand.",
      "3. Creators: verify the original claims and test the tool before planning a tutorial or explainer.",
      "",
      "Sources: [GitHub Search API](https://docs.github.com/en/rest/search/search), [Hacker News Algolia API](https://hn.algolia.com/api), [Hugging Face Hub API](https://huggingface.co/docs/hub/api).",
      "",
    );

    const payload = {
      schema_version: 1,
      date,
      collected_at: now.toISOString(),
      total,
      sources_unavailable: failures,
      score_max: 65,
      top_discoveries: rankedRepos.slice(0, 10),
      score_note:
        "Signal score 0–65 combines activity (25), star adoption (20), fork activity (10), and repository completeness (10), less an archived/disabled penalty (25). It is a discovery sorting heuristic, not a quality, safety, or usefulness rating.",
      audience_guidance: {
        developers:
          "Check the license, maintenance dates, language, topics, open issues, documentation, dependencies, and integration fit before adopting.",
        founders:
          "Treat stars and forks as community-attention signals, not proof of customers or market demand. Validate the user problem, alternatives, and willingness to pay independently.",
        creators:
          "Open the original source, reproduce a real workflow, verify claims, and document limitations before planning a tutorial, demo, or explainer.",
      },
      sections: jsonSections,
      items: allItems,
      duplicate_groups: duplicateGroups,
    };

    return { date, markdown: sections.join("\n"), payload, failures };
  });
}

export interface DigestInput {
  date: string;
  items: RadarCollectorItem[];
}

export function buildDigestMarkdown(payload: DigestInput): string {
  const breakouts = payload.items
    .filter((item) => {
      if (item.score === null || item.score === undefined) return false;
      const isIncumbent = (item.stars ?? 0) > 25_000;
      const hasConvergence = (item.cross_source_signals?.length ?? 0) > 0;
      return !isIncumbent || hasConvergence;
    })
    .sort((a, b) => {
      const breakoutDiff = (b.breakout_score ?? b.score ?? -1) - (a.breakout_score ?? a.score ?? -1);
      if (breakoutDiff !== 0) return breakoutDiff;
      return (b.stars ?? 0) - (a.stars ?? 0);
    })
    .slice(0, 5);

  const topDemo = payload.items
    .filter((item) => item.category === "Hugging Face AI demos")
    .sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0))[0];

  const topPaper = payload.items
    .filter((item) => item.category === "Hugging Face AI papers")
    .sort((a, b) => ((b.points ?? 0) + (b.comments ?? 0)) - ((a.points ?? 0) + (a.comments ?? 0)))[0];

  const topHn = payload.items
    .filter((item) => item.category === "Hacker News discussions")
    .sort((a, b) => ((b.points ?? 0) + 2 * (b.comments ?? 0)) - ((a.points ?? 0) + 2 * (a.comments ?? 0)))[0];

  const lines: string[] = [
    `# AI Tech Radar Digest — ${payload.date}`,
    "",
    "> Zero paid placements. Verified open-source breakouts, live demos, research, and technical discussions.",
    "",
    "## Top 5 Breakout Repositories",
    "",
  ];

  if (breakouts.length === 0) {
    lines.push("_No breakout repositories matched in this run._", "");
  } else {
    breakouts.forEach((item, index) => {
      const summary = item.readme_summary || item.description || "Inspect repository for details.";
      const license = item.license || "License not listed";
      const signals = [`★ ${safeInt(item.stars).toLocaleString("en-US")}`, license];
      if (item.latest_release_tag) signals.push(`Release ${item.latest_release_tag}`);
      if (item.cross_source_signals?.length) signals.push(`Also on: ${item.cross_source_signals.join(", ")}`);
      lines.push(`${index + 1}. **[${item.title}](${item.url})** — ${summary}`);
      lines.push(`   - ${signals.join(" · ")}`);
    });
    lines.push("");
  }

  lines.push("## Interactive Demo, Research & Discussion", "");
  if (topDemo) {
    lines.push(`- **Hugging Face Demo:** [${topDemo.title}](${topDemo.url}) — ${topDemo.description || "Interactive Space"} (${safeInt(topDemo.likes)} likes)`);
  }
  if (topPaper) {
    lines.push(`- **Hugging Face Paper:** [${topPaper.title}](${topPaper.url}) — ${topPaper.description || "Daily research"} (${safeInt(topPaper.points)} upvotes)`);
  }
  if (topHn) {
    const discussionLink = topHn.discussion_url || topHn.url;
    lines.push(`- **Hacker News:** [${topHn.title}](${discussionLink}) (${safeInt(topHn.points)} points · ${safeInt(topHn.comments)} comments)`);
  }
  lines.push("");

  return lines.join("\n");
}

export async function writeRadarReports(outputDir = "reports"): Promise<{ total: number; failures: string[]; date: string }> {
  const { date, markdown, payload, failures } = await generateRadarReport();
  const root = path.resolve(outputDir);
  const snapshotsDir = path.join(root, "snapshots");
  await fs.mkdir(snapshotsDir, { recursive: true });

  const serializedJson = JSON.stringify(payload, null, 2);
  const digestMarkdown = buildDigestMarkdown(payload);
  await Promise.all([
    fs.writeFile(path.join(root, `${date}.md`), markdown, "utf8"),
    fs.writeFile(path.join(root, "latest.md"), markdown, "utf8"),
    fs.writeFile(path.join(root, "latest-digest.md"), digestMarkdown, "utf8"),
    fs.writeFile(path.join(snapshotsDir, `${date}.json`), serializedJson, "utf8"),
    fs.writeFile(path.join(root, "latest.json"), serializedJson, "utf8"),
  ]);
  return { total: payload.total, failures, date };
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Clock3,
  Github,
  Heart,
  Megaphone,
  MessageSquare,
  Palette,
  Search,
  Sparkles,
  Star,
  Video,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { TechIcon } from "@/components/ui/tech-icon";
import { TrendingCarousel } from "@/components/ui/trending-carousel";
import { formatCompactCount, formatDisplayDate, formatShortDate } from "@/lib/format";
import { mapAppsToCarouselItems, selectFrontPageHighlights } from "@/lib/front-page";
import { getCategoryTone } from "@/lib/category-theme";
import { getProjectSlug } from "@/lib/project-slug";
import {
  TOOL_WORKFLOW_DEFINITIONS,
  matchesToolWorkflow,
  type ToolWorkflowKey,
} from "@/lib/radar-categories";
import { canonicalGithubUrl, getObservedStarChange } from "@/lib/trends";
import type {
  DiscoveredTool,
  RadarTrendsReport,
  ToolDiscoveryReport,
  ToolDiscoverySourceType,
} from "@/types/radar";

type SortMode = "signal" | "rising" | "updated" | "launched" | "name";
type SourceFilter = "all" | ToolDiscoverySourceType;

const SOURCE_FILTERS: { id: SourceFilter; label: string }[] = [
  { id: "all", label: "All sources" },
  { id: "hacker_news", label: "Web Launches (Show HN)" },
  { id: "huggingface", label: "HF Spaces" },
  { id: "github", label: "Open-Source Apps" },
];

const WORKFLOW_ICONS: Record<ToolWorkflowKey, typeof Search> = {
  creators: Video,
  designers: Palette,
  marketers: Megaphone,
};

function signalScore(tool: DiscoveredTool) {
  const signals = tool.signals;
  return (
    (signals?.stars ?? 0) +
    (signals?.points ?? 0) +
    3 * (signals?.comments ?? 0) +
    2 * (signals?.likes ?? 0)
  );
}

function searchableText(tool: DiscoveredTool) {
  return [
    tool.name,
    tool.description,
    ...tool.categories,
    ...(tool.signals?.topics ?? []),
    ...tool.discovery_sources.map((source) => source.type),
  ].join(" ").toLowerCase();
}

function toolDate(tool: DiscoveredTool) {
  return (
    tool.signals?.updated_at ??
    tool.published_at ??
    tool.repository_created_at ??
    ""
  );
}

function dateRank(value?: string | null) {
  const parsed = Date.parse(value ?? "");
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sourceLabel(tool: DiscoveredTool) {
  const labels: string[] = [];
  if (tool.discovery_sources.some((source) => source.type === "github")) labels.push("GitHub");
  if (tool.discovery_sources.some((source) => source.type === "hacker_news")) labels.push("Show HN");
  if (tool.discovery_sources.some((source) => source.type === "huggingface")) {
    labels.push(labels.length > 0 ? "HF Spaces" : "Hugging Face");
  }
  return labels.join(" + ") || "Public source";
}

function verificationLabel(tool: DiscoveredTool) {
  if (tool.verification.method === "public_product_page_http") return "Public page reachable";
  if (tool.verification.method === "huggingface_space_api") return "HF Space verified";
  return "Repository verified";
}

function externalSourceUrl(tool: DiscoveredTool) {
  return (
    tool.source_urls?.find((url) => url.includes("github.com/")) ??
    tool.discovery_sources.find((source) => source.type === "hacker_news")?.url ??
    tool.discovery_sources.find((source) => source.type === "huggingface")?.url ??
    tool.url
  );
}

export function ToolsDirectory({
  report,
  trends = null,
}: {
  report: ToolDiscoveryReport | null;
  trends?: RadarTrendsReport | null;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All tools");
  const [workflow, setWorkflow] = useState<"all" | ToolWorkflowKey>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [sort, setSort] = useState<SortMode>("signal");

  const repoDeltaByUrl = useMemo(() => {
    const map = new Map<string, number>();
    for (const project of trends?.projects ?? []) {
      const key = canonicalGithubUrl(project.url);
      if (!key) continue;
      const change = getObservedStarChange(project);
      if (change && change.delta > 0) map.set(key, change.delta);
    }
    return map;
  }, [trends]);

  const categories = useMemo(
    () =>
      Array.from(new Set(report?.items.flatMap((tool) => tool.categories) ?? [])).sort(
        (a, b) => a.localeCompare(b),
      ),
    [report],
  );

  const workflowCounts = useMemo(
    () =>
      TOOL_WORKFLOW_DEFINITIONS.map((def) => ({
        ...def,
        count: (report?.items ?? []).filter((tool) => matchesToolWorkflow(tool, def.id)).length,
      })),
    [report],
  );

  const activeWorkflow = TOOL_WORKFLOW_DEFINITIONS.find((entry) => entry.id === workflow);

  function toolStarDelta(tool: DiscoveredTool): number | null {
    for (const candidate of [tool.url, ...(tool.source_urls ?? [])]) {
      const key = canonicalGithubUrl(candidate);
      if (key && repoDeltaByUrl.has(key)) return repoDeltaByUrl.get(key) ?? null;
    }
    return null;
  }

  const visibleItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = (report?.items ?? []).filter((tool) => {
      const matchesCategory = category === "All tools" || tool.categories.includes(category);
      const matchesWorkflow = workflow === "all" || matchesToolWorkflow(tool, workflow);
      const matchesSource =
        sourceFilter === "all" || tool.discovery_sources.some((src) => src.type === sourceFilter);
      const matchesQuery = !normalizedQuery || searchableText(tool).includes(normalizedQuery);
      return matchesCategory && matchesWorkflow && matchesSource && matchesQuery;
    });

    return filtered.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "updated") return dateRank(toolDate(b)) - dateRank(toolDate(a));
      if (sort === "launched") {
        return dateRank(b.published_at) - dateRank(a.published_at);
      }
      if (sort === "rising") {
        const deltaA = toolStarDelta(a) ?? -1;
        const deltaB = toolStarDelta(b) ?? -1;
        if (deltaB !== deltaA) return deltaB - deltaA;
      }
      return signalScore(b) - signalScore(a);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, query, report, repoDeltaByUrl, sort, sourceFilter, workflow]);

  const refreshed = report ? formatDisplayDate(report.generated_at) : null;
  const availableSources = report?.sources.filter((source) => source.status === "available").length ?? 0;

  return (
    <main className="dashboard-shell tools-directory-shell" id="main-content">
      <SiteHeader variant="dashboard" />
      <div className="tools-directory-main">
        <section className="tools-directory-hero" aria-labelledby="tools-title">
          <div className="tools-directory-copy">
            <div className="tools-eyebrow"><Sparkles size={16} aria-hidden="true" /> Live Apps &amp; Demos</div>
            <h1 id="tools-title">Ready-to-use AI apps, SaaS launches, and interactive demos.</h1>
            <p>
              Browse verified browser-runnable AI products, live product launches, and interactive Hugging Face Spaces. Looking for open-source code repositories or research papers? Check Open-Source Radar.
            </p>
            <div className="tools-hero-footnote">
              Every entry is verified against a live product site or interactive demo URL.
            </div>
          </div>

          <div className="tools-directory-stats" aria-label="Discovery feed statistics">
            <div className="tools-stat">
              <strong>{report?.total ?? 0}</strong>
              <span>discovered tools</span>
            </div>
            <div className="tools-stat">
              <strong>{availableSources}</strong>
              <span>active sources</span>
            </div>
            <div className="tools-stat">
              <strong>{refreshed ?? "—"}</strong>
              <span>last feed refresh</span>
            </div>
          </div>
        </section>

        <section className="tools-explorer" aria-label="Search and filter tools">
          <div className="tools-explorer-top">
            <label className="tools-search">
              <Search size={18} aria-hidden="true" />
              <span className="sr-only">Search discovered tools</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search tools, capabilities, frameworks or topics"
              />
            </label>

            <label className="tools-sort">
              <span>Sort by</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as SortMode)}>
                <option value="signal">Source signals</option>
                <option value="rising">Rising velocity (+stars)</option>
                <option value="updated">Recent activity</option>
                <option value="launched">Launch date</option>
                <option value="name">Name</option>
              </select>
            </label>
          </div>

          <div className="tools-role-filters" aria-label="Filter by source surface">
            <span className="tools-filter-group-label">App surface</span>
            {SOURCE_FILTERS.map((entry) => {
              const count =
                entry.id === "all"
                  ? report?.total ?? 0
                  : (report?.items ?? []).filter((tool) =>
                      tool.discovery_sources.some((src) => src.type === entry.id),
                    ).length;
              return (
                <button
                  key={entry.id}
                  className={sourceFilter === entry.id ? "is-active" : ""}
                  type="button"
                  onClick={() => setSourceFilter(entry.id)}
                  aria-pressed={sourceFilter === entry.id}
                >
                  {entry.label} <span>{count}</span>
                </button>
              );
            })}
          </div>

          <div className="tools-category-filters" aria-label="Filter by category">
            <button
              className={category === "All tools" ? "is-active" : ""}
              type="button"
              onClick={() => setCategory("All tools")}
              aria-pressed={category === "All tools"}
            >
              All tools <span>{report?.total ?? 0}</span>
            </button>
            {categories.map((entry) => {
              const count = report?.items.filter((tool) => tool.categories.includes(entry)).length ?? 0;
              return (
                <button
                  key={entry}
                  className={category === entry ? "is-active" : ""}
                  type="button"
                  onClick={() => setCategory(entry)}
                  aria-pressed={category === entry}
                >
                  {entry} <span>{count}</span>
                </button>
              );
            })}
          </div>

          <div className="tools-role-filters" aria-label="Filter by verified workflow">
            <span className="tools-filter-group-label">Verified apps by workflow</span>
            <button
              className={workflow === "all" ? "is-active" : ""}
              type="button"
              onClick={() => setWorkflow("all")}
              aria-pressed={workflow === "all"}
            >
              All workflows <span>{report?.total ?? 0}</span>
            </button>
            {workflowCounts.map((entry) => {
              const Icon = WORKFLOW_ICONS[entry.id];
              return (
                <button
                  key={entry.id}
                  className={workflow === entry.id ? "is-active" : ""}
                  type="button"
                  title={entry.description}
                  onClick={() => setWorkflow(entry.id)}
                  aria-pressed={workflow === entry.id}
                >
                  <Icon size={14} aria-hidden="true" />
                  {entry.shortLabel} <span>{entry.count}</span>
                </button>
              );
            })}
          </div>
        </section>

        {!report ? (
          <section className="tools-empty-state">
            <h2>Tool discovery is temporarily unavailable</h2>
            <p>The live report could not be loaded. Try again later or inspect the public source repository.</p>
            <a href="https://github.com/sunilkarki98/ai-tech-radar/tree/main/reports" target="_blank" rel="noreferrer">
              View source reports <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </section>
        ) : (
          <>
            {!query.trim() && category === "All tools" && workflow === "all" && sourceFilter === "all" && (
              <TrendingCarousel
                compact
                kicker="Trending now"
                title="Rising tools, SaaS & live demos"
                subtitle="Top browser-runnable AI products sorted by recent GitHub velocity, Space likes, and Show HN traction."
                items={mapAppsToCarouselItems(
                  selectFrontPageHighlights(
                    { date: "", collected_at: "", total: 0, score_max: 65, sources_unavailable: [], top_discoveries: [], sections: [], items: [], trends },
                    report,
                    8,
                  ).trendingApps,
                )}
              />
            )}
            <div className="tools-results-heading">
              <div>
                <strong>{visibleItems.length} {visibleItems.length === 1 ? "tool" : "tools"}</strong>
                <span>
                  {category === "All tools" ? " across all categories" : " in " + category}
                  {activeWorkflow ? " · " + activeWorkflow.label.toLowerCase() : ""}
                </span>
              </div>
              <span>Ranked by public source signals, not payments.</span>
            </div>

            {visibleItems.length > 0 ? (
              <div className="tools-discovery-grid">
                {visibleItems.map((tool) => {
                  const primaryCategory = tool.categories[0] ?? "Developer tools";
                  const stars = tool.signals?.stars;
                  const points = tool.signals?.points;
                  const comments = tool.signals?.comments;
                  const likes = tool.signals?.likes;
                  const updateDate = formatShortDate(tool.signals?.updated_at);
                  const launchDate = formatShortDate(tool.published_at);
                  const createdDate = formatShortDate(tool.repository_created_at);
                  const activityLabel = updateDate
                    ? "Updated " + updateDate
                    : launchDate
                      ? "Launched " + launchDate
                      : createdDate
                        ? "Repo created " + createdDate
                        : "Source checked";
                  const tone = getCategoryTone(primaryCategory);

                  return (
                    <article className="tool-discovery-card" key={tool.url}>
                      <div className="tool-card-topline">
                        <span className="tool-card-category" data-tone={tone}>{primaryCategory}</span>
                        <span className="tool-card-verification" title={verificationLabel(tool)}>
                          {verificationLabel(tool)}
                        </span>
                      </div>
                      <h2>
                        <Link href={"/tools/discovered/" + getProjectSlug(tool.name)} className="title-with-tech-icon">
                          <TechIcon
                            size={16}
                            toolCategory={primaryCategory}
                            sourceTypes={tool.discovery_sources.map((s) => s.type)}
                          />
                          <span>{tool.name}</span>
                        </Link>
                      </h2>
                      <p className="tool-card-description">{tool.description}</p>
                      <div className="tool-card-signals">
                        {typeof toolStarDelta(tool) === "number" && (
                          <span className="trend-delta-pill" title="Observed GitHub star gain across snapshots">
                            +{formatCompactCount(toolStarDelta(tool)!)} ★
                          </span>
                        )}
                        {typeof stars === "number" && (
                          <span title={stars.toLocaleString() + " GitHub stars"}>
                            <Star size={14} fill="currentColor" aria-hidden="true" /> {formatCompactCount(stars)} stars
                          </span>
                        )}
                        {typeof points === "number" && (
                          <span title={points.toLocaleString() + " Hacker News points"}>
                            <MessageSquare size={14} aria-hidden="true" /> {formatCompactCount(points)} points
                          </span>
                        )}
                        {typeof comments === "number" && (
                          <span title={comments.toLocaleString() + " comments"}>
                            <MessageSquare size={14} aria-hidden="true" /> {formatCompactCount(comments)} comments
                          </span>
                        )}
                        {typeof likes === "number" && (
                          <span title={likes.toLocaleString() + " Hugging Face likes"}>
                            <Heart size={14} aria-hidden="true" /> {formatCompactCount(likes)} likes
                          </span>
                        )}
                        <span><Clock3 size={14} aria-hidden="true" /> {activityLabel}</span>
                      </div>
                      <div className="tool-card-footer">
                        <span className="tool-card-source">
                          {tool.discovery_sources.some((source) => source.type === "github") && (
                            <span><Github size={13} aria-hidden="true" /> GitHub</span>
                          )}
                          {tool.discovery_sources.some((source) => source.type === "hacker_news") && (
                            <span><MessageSquare size={13} aria-hidden="true" /> Show HN</span>
                          )}
                          {tool.discovery_sources.some((source) => source.type === "huggingface") && (
                            <span><Sparkles size={13} aria-hidden="true" /> HF Spaces</span>
                          )}
                          <span className="tool-source-label">{sourceLabel(tool)}</span>
                        </span>
                        <div className="tool-card-actions">
                          <Link href={"/tools/discovered/" + getProjectSlug(tool.name)}>Details</Link>
                          <a href={externalSourceUrl(tool)} target="_blank" rel="noreferrer" aria-label={"Open source for " + tool.name}>
                            <ArrowUpRight size={14} aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <section className="tools-empty-state">
                <h2>No tools match this search</h2>
                <p>Try another capability, topic or category.</p>
                <button type="button" onClick={() => { setQuery(""); setCategory("All tools"); setWorkflow("all"); }}>
                  Clear filters
                </button>
              </section>
            )}
          </>
        )}

        <p className="tools-discovery-disclaimer">
          A reachable page or public repository confirms a source exists; it is not a product endorsement,
          security review or quality certification. Check permissions, pricing and documentation before adopting a tool.
        </p>
      </div>
    </main>
  );
}

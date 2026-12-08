"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bookmark,
  Clock3,
  Github,
  Heart,
  Mail,
  MessageSquare,
  Rocket,
  Search,
  Sparkles,
  Star,
} from "lucide-react";
import { AUDIENCE_OPTIONS, isAudienceFilter } from "@/components/dashboard/dashboard-constants";
import { SiteHeader } from "@/components/layout/site-header";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { TrendingCarousel } from "@/components/ui/trending-carousel";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { formatCompactCount, formatDisplayDate, formatShortDate, stripDecorativeEmoji } from "@/lib/format";
import {
  RISING_MAX_STARS,
  mapAppsToCarouselItems,
  risingVelocityScore,
  selectFrontPageHighlights,
} from "@/lib/front-page";
import { getCategoryTone } from "@/lib/category-theme";
import { getDiscoveredToolSlugMap, getProjectSlug } from "@/lib/project-slug";
import {
  AI_SECURITY_CATEGORY,
  isAiSecurityTool,
  matchesToolAudience,
} from "@/lib/radar-categories";
import { canonicalGithubUrl, getObservedGrowthPercent, getObservedStarChange } from "@/lib/trends";
import type {
  AudienceFilter,
  DiscoveredTool,
  RadarTrendsReport,
  ToolDiscoveryReport,
  ToolDiscoverySourceType,
} from "@/types/radar";
import { getRouteSearchParam, type RouteSearchParams } from "@/lib/route-search-params";

type SortMode = "signal" | "rising" | "updated" | "launched" | "name";
type SourceFilter = "all" | ToolDiscoverySourceType;

const SOURCE_FILTERS: { id: SourceFilter; label: string }[] = [
  { id: "all", label: "All sources" },
  { id: "product_hunt", label: "Product Hunt" },
  { id: "hacker_news", label: "Web Launches (Show HN)" },
  { id: "huggingface", label: "HF Spaces" },
  { id: "github", label: "Open-Source Apps" },
];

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
  if (tool.discovery_sources.some((source) => source.type === "product_hunt")) labels.push("Product Hunt");
  if (tool.discovery_sources.some((source) => source.type === "github")) labels.push("GitHub");
  if (tool.discovery_sources.some((source) => source.type === "hacker_news")) labels.push("Show HN");
  if (tool.discovery_sources.some((source) => source.type === "huggingface")) {
    labels.push(labels.length > 0 ? "HF Spaces" : "Hugging Face");
  }
  return labels.join(" + ") || "Public source";
}

function verificationLabel(tool: DiscoveredTool) {
  if (tool.verification.method === "public_product_page_http") return "Public page reachable";
  if (tool.verification.method === "product_hunt_atom_feed") return "Product Hunt feed";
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
  initialSearchParams,
}: {
  report: ToolDiscoveryReport | null;
  trends?: RadarTrendsReport | null;
  initialSearchParams: RouteSearchParams;
}) {
  const searchParams = initialSearchParams;
  const initialAudience = getRouteSearchParam(searchParams, "audience");
  const [audience, setAudience] = useState<AudienceFilter>(
    isAudienceFilter(initialAudience) ? initialAudience : "all",
  );
  const [query, setQuery] = useState(getRouteSearchParam(searchParams, "q") ?? "");
  const [category, setCategory] = useState(getRouteSearchParam(searchParams, "category") ?? "All tools");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const [sort, setSort] = useState<SortMode>("signal");
  const { profile, isReady, toggleSavedTool } = usePersonalRadar([], report?.items ?? []);
  const discoveredToolSlugs = useMemo(
    () => getDiscoveredToolSlugMap(report?.items ?? []),
    [report],
  );

  useEffect(() => {
    const params = new URLSearchParams();
    if (audience !== "all") params.set("audience", audience);
    if (query.trim()) params.set("q", query.trim());
    if (category !== "All tools") params.set("category", category);
    if (sourceFilter !== "all") params.set("surface", sourceFilter);
    if (sort !== "signal") params.set("sort", sort);

    const qs = params.toString();
    const targetUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", targetUrl);
  }, [audience, category, query, sort, sourceFilter]);

  const repoTrendByUrl = useMemo(() => {
    const map = new Map<string, { delta: number; growthPercent: number | null }>();
    for (const project of trends?.projects ?? []) {
      const key = canonicalGithubUrl(project.url);
      if (!key) continue;
      const change = getObservedStarChange(project);
      if (change && change.delta > 0) {
        map.set(key, {
          delta: change.delta,
          growthPercent: getObservedGrowthPercent(project),
        });
      }
    }
    return map;
  }, [trends]);

  const audienceItems = useMemo(
    () => (report?.items ?? []).filter((tool) => matchesToolAudience(tool, audience)),
    [audience, report],
  );

  const categories = useMemo(() => {
    const set = new Set<string>(audienceItems.flatMap((tool) => tool.categories));
    if (audienceItems.some((tool) => isAiSecurityTool(tool))) {
      set.add(AI_SECURITY_CATEGORY);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [audienceItems]);

  function toolMatchesCategory(tool: DiscoveredTool, selectedCategory: string) {
    if (selectedCategory === "All tools") return true;
    if (selectedCategory === AI_SECURITY_CATEGORY) return isAiSecurityTool(tool);
    return tool.categories.includes(selectedCategory);
  }

  function toolStarTrend(tool: DiscoveredTool): { delta: number; growthPercent: number | null } | null {
    for (const candidate of [tool.url, ...(tool.source_urls ?? [])]) {
      const key = canonicalGithubUrl(candidate);
      if (key && repoTrendByUrl.has(key)) return repoTrendByUrl.get(key) ?? null;
    }
    return null;
  }

  function toolStarDelta(tool: DiscoveredTool): number | null {
    return toolStarTrend(tool)?.delta ?? null;
  }

  const savedUrls = useMemo(
    () => new Set(profile.savedTools.map((tool) => tool.url)),
    [profile.savedTools],
  );

  const visibleItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = audienceItems.filter((tool) => {
      if (savedOnly && !savedUrls.has(tool.url)) return false;
      const matchesCategory = toolMatchesCategory(tool, category);
      const matchesSource =
        sourceFilter === "all" || tool.discovery_sources.some((src) => src.type === sourceFilter);
      const matchesQuery = !normalizedQuery || searchableText(tool).includes(normalizedQuery);
      return matchesCategory && matchesSource && matchesQuery;
    });

    return filtered.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "updated") return dateRank(toolDate(b)) - dateRank(toolDate(a));
      if (sort === "launched") {
        return dateRank(b.published_at) - dateRank(a.published_at);
      }
      if (sort === "rising") {
        const trendA = toolStarTrend(a);
        const trendB = toolStarTrend(b);
        const scoreA = risingVelocityScore(a.signals?.stars, trendA?.delta ?? null, trendA?.growthPercent ?? null);
        const scoreB = risingVelocityScore(b.signals?.stars, trendB?.delta ?? null, trendB?.growthPercent ?? null);
        if (scoreB !== scoreA) return scoreB - scoreA;
        const isMegaA = (a.signals?.stars ?? 0) > RISING_MAX_STARS;
        const isMegaB = (b.signals?.stars ?? 0) > RISING_MAX_STARS;
        if (isMegaA !== isMegaB) return isMegaA ? 1 : -1;
      }
      return signalScore(b) - signalScore(a);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audienceItems, category, query, repoTrendByUrl, savedOnly, savedUrls, sort, sourceFilter]);

  const refreshed = report ? formatDisplayDate(report.generated_at) : null;
  const availableSources = report?.sources.filter((source) => source.status === "available").length ?? 0;
  const selectedAudience = AUDIENCE_OPTIONS.find((option) => option.id === audience) ?? AUDIENCE_OPTIONS[0];
  const hasActiveFilters =
    audience !== "all" ||
    savedOnly ||
    Boolean(query.trim()) ||
    category !== "All tools" ||
    sourceFilter !== "all" ||
    sort !== "signal";

  function clearAllFilters() {
    setAudience("all");
    setSavedOnly(false);
    setQuery("");
    setCategory("All tools");
    setSourceFilter("all");
    setSort("signal");
  }

  return (
    <main className="dashboard-shell tools-directory-shell" id="main-content">
      <SiteHeader variant="dashboard" activePage="explore" audience={audience} />
      <div className="tools-directory-main">
        <section className="tools-directory-hero" aria-labelledby="tools-title">
          <div className="tools-directory-copy">
            <div className="tools-eyebrow"><Sparkles size={16} aria-hidden="true" /> Live Apps &amp; Demos</div>
            <h1 id="tools-title">Ready-to-use AI apps, SaaS launches, and interactive demos.</h1>
            <p>
              Browse verified browser-runnable AI products, live product launches, and interactive Hugging Face Spaces. Looking for open-source code repositories or research papers? Check{" "}
              <Link href={audience !== "all" ? `/explore?type=repos&audience=${audience}` : "/explore?type=repos"}>
                Repositories
              </Link>.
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

        <div className="tools-audience-bar">
          <div className="audience-tabs" role="group" aria-label="Audience lens">
            {AUDIENCE_OPTIONS.map((option) => {
              const Icon = option.icon;
              const selected = audience === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`audience-tab ${selected ? "is-active" : ""}`}
                  aria-pressed={selected}
                  title={option.description}
                  onClick={() => {
                    setAudience(option.id);
                    const nextAudienceItems = (report?.items ?? []).filter((tool) =>
                      matchesToolAudience(tool, option.id),
                    );
                    if (
                      category !== "All tools" &&
                      !nextAudienceItems.some((tool) => toolMatchesCategory(tool, category))
                    ) {
                      setCategory("All tools");
                    }
                  }}
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{option.shortLabel}</span>
                </button>
              );
            })}
          </div>
          {audience !== "all" && (
            <span className="tools-audience-hint">
              {selectedAudience.label}: {selectedAudience.description}
            </span>
          )}
        </div>

        <section className="tools-explorer" aria-label="Search and filter tools">
          <div className="tools-command-row">
            <label className="tools-search">
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">Search discovered tools</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search tools, capabilities, frameworks or topics…"
              />
            </label>

            <div className="tools-select-group">
              <label className="tools-sort">
                <span>Category</span>
                <select
                  aria-label="Filter by category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="All tools">All categories ({audienceItems.length})</option>
                  {categories.map((entry) => {
                    const count = audienceItems.filter((tool) => toolMatchesCategory(tool, entry)).length;
                    return (
                      <option key={entry} value={entry}>
                        {entry} ({count})
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className="tools-sort">
                <span>Sort</span>
                <select
                  aria-label="Sort tools"
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortMode)}
                >
                  <option value="signal">Source signals</option>
                  <option value="rising">Rising velocity (+stars)</option>
                  <option value="updated">Recent activity</option>
                  <option value="launched">Launch date</option>
                  <option value="name">Name</option>
                </select>
              </label>
            </div>
          </div>

          <details className="tools-advanced-filters">
            <summary>More filters <span>Sources and watchlist</span></summary>
          <div className="tools-surface-row">
            <div className="tools-surface-tabs" role="group" aria-label="Filter by source surface">
              {SOURCE_FILTERS.map((entry) => {
                const count =
                  entry.id === "all"
                    ? audienceItems.length
                    : audienceItems.filter((tool) =>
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
                    <span>{entry.label}</span>
                    <span className="tools-tab-count">{count}</span>
                  </button>
                );
              })}
              {isReady && (
                <button
                  type="button"
                  className={savedOnly ? "is-active" : ""}
                  onClick={() => setSavedOnly((current) => !current)}
                  aria-pressed={savedOnly}
                >
                  <Bookmark size={13} aria-hidden="true" />
                  <span>Watchlist</span>
                  <span className="tools-tab-count">{profile.savedTools.length}</span>
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button type="button" className="tools-reset-link" onClick={clearAllFilters}>
                Clear filters
              </button>
            )}
          </div>
          </details>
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
            {audience === "all" && !savedOnly && !query.trim() && category === "All tools" && sourceFilter === "all" && (
              <TrendingCarousel
                compact
                variant="tools"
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
                        <Link href={"/tools/discovered/" + (discoveredToolSlugs.get(tool.url) ?? getProjectSlug(tool.name))} className="title-with-tech-icon">
                          <ProjectIdentityIcon
                            size={30}
                            name={tool.name}
                            url={tool.url}
                            iconUrl={tool.icon_url}
                            kind="app"
                          />
                          <span>{stripDecorativeEmoji(tool.name) || tool.name}</span>
                        </Link>
                      </h2>
                      <p className="tool-card-description">
                        {stripDecorativeEmoji(tool.description) || tool.description}
                      </p>
                      <div className="tool-card-signals">
                        {typeof toolStarDelta(tool) === "number" && (
                          <span className="trend-delta-pill" title="Observed GitHub star gain across recorded snapshots">
                            +{formatCompactCount(toolStarDelta(tool)!)} stars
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
                          {tool.discovery_sources.some((source) => source.type === "product_hunt") && (
                            <span><Rocket size={13} aria-hidden="true" /> Product Hunt</span>
                          )}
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
                          {isReady && (
                            <button
                              type="button"
                              className={`tool-save-btn ${savedUrls.has(tool.url) ? "is-saved" : ""}`}
                              aria-pressed={savedUrls.has(tool.url)}
                              onClick={() => toggleSavedTool(tool)}
                            >
                              <Bookmark
                                size={13}
                                fill={savedUrls.has(tool.url) ? "currentColor" : "none"}
                                aria-hidden="true"
                              />
                              <span>{savedUrls.has(tool.url) ? "Saved" : "Save"}</span>
                            </button>
                          )}
                          <Link href={"/tools/discovered/" + (discoveredToolSlugs.get(tool.url) ?? getProjectSlug(tool.name))}>Details</Link>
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
                <button type="button" onClick={clearAllFilters}>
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

        <footer className="dashboard-footer">
          <span>AI Tech Radar — Live Apps &amp; Demos</span>
          <div className="marketing-footer-links">
            <a href="mailto:cosmicsoul1998@gmail.com">
              <Mail size={13} aria-hidden="true" /> cosmicsoul1998@gmail.com
            </a>
            <Link href="/methodology">
              How the radar works <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}

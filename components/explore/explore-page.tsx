"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowBigUp, ArrowUpRight, BookOpen, Clock3, Code2, Heart, Search, Sparkles, Star } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { formatCompactCount, formatDisplayDate, formatShortDate } from "@/lib/format";
import { getDiscoveredToolSlugMap, getProjectSlug } from "@/lib/project-slug";
import { getEligibleToolCategories, getEligibleToolSources } from "@/lib/seo-hubs";
import { matchesExploreSearch } from "@/lib/explore-search";
import {
  matchesHeroRadarAudience,
  matchesHeroToolAudience,
  type HeroAudienceFilter,
} from "@/lib/radar-categories";
import { canonicalGithubUrl } from "@/lib/trends";
import type { DiscoveredTool, RadarItem, RadarReport, ToolDiscoveryReport } from "@/types/radar";
import { getRouteSearchParam, type RouteSearchParams } from "@/lib/route-search-params";
import styles from "./explore-page.module.css";

type ExploreType = "all" | "apps" | "repos" | "papers";

interface ExploreEntry {
  id: string;
  title: string;
  description: string;
  kinds: Exclude<ExploreType, "all">[];
  category: string;
  href: string;
  sourceHref: string;
  repoSourceHref?: string;
  updatedAt: string;
  stars?: number;
  likes?: number;
  points?: number;
  tool?: DiscoveredTool;
  radarItem?: RadarItem;
}

const EXPLORE_TYPES: { id: ExploreType; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "apps", label: "Apps" },
  { id: "repos", label: "Repositories" },
  { id: "papers", label: "Papers" },
];

const EXPLORE_AUDIENCES: { id: HeroAudienceFilter; label: string }[] = [
  { id: "all", label: "All audiences" },
  { id: "developers", label: "Developers" },
  { id: "marketers", label: "Marketing" },
  { id: "founders", label: "Founders" },
  { id: "creators", label: "Creators" },
  { id: "researchers", label: "Researchers" },
  { id: "designers", label: "Designers" },
  { id: "hackers", label: "Hackers" },
];

function isExploreAudience(value: string | null): value is HeroAudienceFilter {
  return value !== null && EXPLORE_AUDIENCES.some((entry) => entry.id === value);
}

function isPaper(item: RadarItem) {
  return item.url.includes("huggingface.co/papers/") || item.category.toLowerCase().includes("paper");
}

function compactUrl(value: string) {
  try {
    const url = new URL(value);
    return `${url.hostname.replace(/^www\./, "")}${url.pathname.replace(/\/$/, "")}`;
  } catch {
    return value;
  }
}

function appEntry(tool: DiscoveredTool, detailSlug: string): ExploreEntry {
  const sourceRepo = tool.source_urls?.find((url) => canonicalGithubUrl(url)) ?? undefined;
  const updatedAt = tool.signals?.updated_at ?? tool.published_at ?? tool.repository_created_at ?? "";
  return {
    id: `app:${tool.url}`,
    title: tool.name,
    description: tool.description,
    kinds: ["apps"],
    category: tool.categories[0] ?? "AI app",
    href: `/tools/discovered/${detailSlug}`,
    sourceHref: tool.url,
    ...(sourceRepo ? { repoSourceHref: sourceRepo } : {}),
    updatedAt,
    stars: tool.signals?.stars,
    likes: tool.signals?.likes,
    points: tool.signals?.points,
    tool,
  };
}

function projectEntry(item: RadarItem): ExploreEntry {
  const paper = isPaper(item);
  return {
    id: `${paper ? "paper" : "repo"}:${item.url}`,
    title: item.title,
    description: item.description || item.readme_summary || "Open the original source for details.",
    kinds: [paper ? "papers" : "repos"],
    category: paper ? "Research paper" : item.category,
    href: `/tools/${getProjectSlug(item.title)}`,
    sourceHref: item.url,
    updatedAt: paper
      ? item.published_at ?? item.updated ?? ""
      : item.pushed_at ?? item.latest_release_published_at ?? item.updated ?? "",
    stars: item.stars,
    likes: item.likes,
    points: item.points,
    radarItem: item,
  };
}

function mergeExploreEntries(tools: DiscoveredTool[], items: RadarItem[]): ExploreEntry[] {
  const entries = new Map<string, ExploreEntry>();
  const toolSlugs = getDiscoveredToolSlugMap(tools);

  for (const tool of tools) {
    const entry = appEntry(tool, toolSlugs.get(tool.url) ?? getProjectSlug(tool.name));
    const githubIdentity = tool.source_urls?.map(canonicalGithubUrl).find(Boolean);
    entries.set(githubIdentity ?? compactUrl(tool.url), entry);
  }

  for (const item of items) {
    if (!isPaper(item) && !canonicalGithubUrl(item.url)) continue;
    const entry = projectEntry(item);
    if (entry.kinds[0] === "repos") {
      const identity = canonicalGithubUrl(item.url);
      const existing = identity ? entries.get(identity) : undefined;
      if (existing?.kinds.includes("apps")) {
        existing.kinds = ["apps", "repos"];
        existing.repoSourceHref = entry.sourceHref;
        existing.radarItem = item;
        existing.stars ??= entry.stars;
        existing.updatedAt = [existing.updatedAt, entry.updatedAt]
          .filter(Boolean)
          .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? "";
        continue;
      }
    }
    const identity = canonicalGithubUrl(item.url) ?? compactUrl(item.url);
    entries.set(identity, entry);
  }

  return [...entries.values()].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function ExplorePageView({
  radarReport,
  toolsReport,
  initialSearchParams,
}: {
  radarReport: RadarReport | null;
  toolsReport: ToolDiscoveryReport | null;
  initialSearchParams: RouteSearchParams;
}) {
  const searchParams = initialSearchParams;
  const [type, setType] = useState<ExploreType>(() => {
    const initial = getRouteSearchParam(searchParams, "type");
    return EXPLORE_TYPES.some((entry) => entry.id === initial) ? (initial as ExploreType) : "all";
  });
  const [audience, setAudience] = useState<HeroAudienceFilter>(() => {
    const initial = getRouteSearchParam(searchParams, "audience");
    return isExploreAudience(initial) ? initial : "all";
  });
  const [query, setQuery] = useState(() => getRouteSearchParam(searchParams, "q") ?? "");
  const [visibleCount, setVisibleCount] = useState(24);
  const { profile, isReady, toggleSaved, toggleSavedTool } = usePersonalRadar(
    radarReport?.items ?? [],
    toolsReport?.items ?? [],
  );

  useEffect(() => {
    const next = new URLSearchParams();
    if (type !== "all") next.set("type", type);
    if (audience !== "all") next.set("audience", audience);
    if (query.trim()) next.set("q", query.trim());
    const search = next.toString();
    window.history.replaceState(null, "", search ? `/explore?${search}` : "/explore");
  }, [audience, query, type]);

  const allEntries = useMemo(
    () => mergeExploreEntries(toolsReport?.items ?? [], radarReport?.items ?? []),
    [radarReport, toolsReport],
  );
  const categoryHubs = useMemo(
    () => getEligibleToolCategories(toolsReport?.items ?? []),
    [toolsReport],
  );
  const sourceHubs = useMemo(
    () => getEligibleToolSources(toolsReport?.items ?? []),
    [toolsReport],
  );

  const filteredEntries = useMemo(() => {
    const term = query.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (type !== "all" && !entry.kinds.includes(type)) return false;
      if (audience !== "all") {
        const matchesTool = entry.tool ? matchesHeroToolAudience(entry.tool, audience) : false;
        const matchesRadar = entry.radarItem ? matchesHeroRadarAudience(entry.radarItem, audience) : false;
        if (!matchesTool && !matchesRadar) return false;
      }
      return matchesExploreSearch(entry, term);
    });
  }, [allEntries, audience, query, type]);

  const repoCollectionDate = formatDisplayDate(radarReport?.collected_at);
  const appCollectionDate = formatDisplayDate(toolsReport?.generated_at);
  const feedsUnavailable = !radarReport && !toolsReport;
  const unavailableSources = [
    ...(radarReport ? radarReport.sources_unavailable : ["Repositories and papers"]),
    ...(toolsReport ? toolsReport.sources_unavailable : ["Apps and demos"]),
  ];
  const sourceStatus = unavailableSources.length > 0
    ? `${unavailableSources.length} source${unavailableSources.length === 1 ? "" : "s"} unavailable`
    : "No reported source failures";

  return (
    <main className={`dashboard-shell ${styles.shell}`} id="main-content">
      <SiteHeader variant="dashboard" activePage="explore" />
      <div className={styles.main}>
        <header className={styles.header}>
          <div>
            <span className={styles.kicker}><Sparkles size={15} aria-hidden="true" /> AI discovery</span>
            <h1>Explore apps, projects, and papers.</h1>
            <p>One place to find something to try, inspect, or learn from. Every result links to its source.</p>
          </div>
          <div className={styles.feedStatus} aria-label="Collection freshness and source status">
            <span>Repositories &amp; papers <strong>{repoCollectionDate ?? "unavailable"}</strong></span>
            <span>Apps &amp; demos <strong>{appCollectionDate ?? "unavailable"}</strong></span>
            <span className={unavailableSources.length > 0 ? styles.feedWarning : undefined} title={unavailableSources.length > 0 ? unavailableSources.join(", ") : undefined}>
              {sourceStatus}
            </span>
          </div>
        </header>

        <section className={styles.explorer} aria-label="Search and filter discoveries">
          <div className={styles.toolbar}>
            <div className={styles.searchTypeRow}>
              <label className={styles.search}>
                <Search size={17} aria-hidden="true" />
                <span className="sr-only">Search apps, projects, and papers</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setVisibleCount(24);
                  }}
                  placeholder="Search by name or topic…"
                />
              </label>
              <div className={styles.typeFilters} role="group" aria-label="Filter by content type">
                {EXPLORE_TYPES.map((entry) => {
                  const count = entry.id === "all"
                    ? allEntries.length
                    : allEntries.filter((item) => item.kinds.includes(entry.id as Exclude<ExploreType, "all">)).length;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      aria-pressed={type === entry.id}
                      className={type === entry.id ? styles.activeFilter : undefined}
                      onClick={() => {
                        setType(entry.id);
                        setVisibleCount(24);
                      }}
                    >
                      {entry.label}<span>{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className={styles.audienceGroup}>
              <span className={styles.audienceLabel}>Audience</span>
              <div className={styles.audienceFilters} role="group" aria-label="Filter by audience">
                {EXPLORE_AUDIENCES.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={audience === entry.id}
                    className={audience === entry.id ? styles.activeFilter : undefined}
                    onClick={() => {
                      setAudience(entry.id);
                      setVisibleCount(24);
                    }}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {(categoryHubs.length > 0 || sourceHubs.length > 0) && (
            <nav className={styles.hubLinks} aria-label="Browse categories and discovery sources">
              {categoryHubs.length > 0 && <span>Browse categories</span>}
              {categoryHubs.map((category) => (
                <Link key={category.slug} href={`/tools/category/${category.slug}`}>
                  {category.label}<span>{category.itemCount}</span>
                </Link>
              ))}
              {sourceHubs.length > 0 && <span>Sources</span>}
              {sourceHubs.length > 0 && <Link href="/sources">All sources</Link>}
              {sourceHubs.map((source) => (
                <Link key={source.slug} href={`/sources/${source.slug}`}>
                  {source.label}<span>{source.itemCount}</span>
                </Link>
              ))}
            </nav>
          )}

          <div className={styles.resultsHeader} aria-live="polite">
            <strong>{filteredEntries.length} {filteredEntries.length === 1 ? "result" : "results"}</strong>
            <span>Apps, repositories, and papers stay labeled by type.</span>
          </div>

          {filteredEntries.length > 0 ? (
            <>
              <ul className={styles.results}>
                {filteredEntries.slice(0, visibleCount).map((entry) => (
                  <li key={entry.id} className={styles.result}>
                    <div className={styles.resultBody}>
                      <div className={styles.meta}>
                        {entry.kinds.map((kind) => (
                          <span className={styles.kind} key={kind}>
                            {kind === "apps" ? "App" : kind === "repos" ? "Repository" : "Paper"}
                          </span>
                        ))}
                        <span>{entry.category}</span>
                        <span className={styles.date}>
                          <Clock3 size={13} aria-hidden="true" /> {formatShortDate(entry.updatedAt) || "Date unavailable"}
                        </span>
                      </div>
                      <h2>
                        <Link href={entry.href} className="title-with-tech-icon">
                          {entry.kinds.includes("apps") && (
                            <ProjectIdentityIcon
                              name={entry.title}
                              url={entry.sourceHref}
                              iconUrl={entry.tool?.icon_url}
                              kind="app"
                            />
                          )}
                          {entry.kinds.includes("repos") && (
                            <ProjectIdentityIcon
                              name={entry.title}
                              url={entry.repoSourceHref ?? entry.sourceHref}
                              kind="repository"
                              category={entry.radarItem?.category ?? entry.category}
                              language={entry.radarItem?.language}
                              sdk={entry.radarItem?.sdk}
                              agentEcosystem={entry.radarItem?.agent_ecosystem}
                              agentType={entry.radarItem?.agent_type}
                            />
                          )}
                          {entry.kinds.includes("papers") && !entry.kinds.includes("apps") && !entry.kinds.includes("repos") && (
                            <ProjectIdentityIcon
                              name={entry.title}
                              kind="generic"
                              category={entry.category}
                            />
                          )}
                          <span>{entry.title}</span>
                        </Link>
                      </h2>
                      <p>{entry.description}</p>
                      <div className={styles.signals}>
                        {typeof entry.stars === "number" && <span><Star size={13} fill="currentColor" aria-hidden="true" /> {formatCompactCount(entry.stars)} stars</span>}
                        {typeof entry.likes === "number" && <span><Heart size={13} fill="currentColor" aria-hidden="true" /> {formatCompactCount(entry.likes)} likes</span>}
                        {typeof entry.points === "number" && <span><ArrowBigUp size={13} fill="currentColor" aria-hidden="true" /> {formatCompactCount(entry.points)} points</span>}
                      </div>
                    </div>
                    <div className={styles.actions}>
                      {entry.tool && (
                        <WatchlistBookmarkButton
                          itemName={entry.title}
                          itemType="app"
                          visibleLabel={entry.kinds.includes("repos") ? "App" : undefined}
                          isSaved={profile.savedTools.some((saved) => saved.url === entry.tool?.url)}
                          isReady={isReady}
                          onToggle={() => toggleSavedTool(entry.tool!)}
                        />
                      )}
                      {entry.kinds.includes("repos") && entry.radarItem && (
                        <WatchlistBookmarkButton
                          itemName={entry.title}
                          itemType="repository"
                          visibleLabel={entry.kinds.includes("apps") ? "Repo" : undefined}
                          isSaved={profile.savedItems.some((saved) => saved.url === entry.radarItem?.url)}
                          isReady={isReady}
                          onToggle={() => toggleSaved(entry.radarItem!)}
                        />
                      )}
                      {entry.kinds.includes("apps") && (
                        <a href={entry.sourceHref} target="_blank" rel="noreferrer">
                          Try app <ArrowUpRight size={14} aria-hidden="true" />
                        </a>
                      )}
                      {entry.kinds.includes("repos") && entry.repoSourceHref && (
                        <a href={entry.repoSourceHref} target="_blank" rel="noreferrer">
                          <Code2 size={14} aria-hidden="true" /> View code
                        </a>
                      )}
                      {entry.kinds.includes("repos") && !entry.kinds.includes("apps") && (
                        <a href={entry.sourceHref} target="_blank" rel="noreferrer">
                          Source <ArrowUpRight size={14} aria-hidden="true" />
                        </a>
                      )}
                      {entry.kinds.includes("papers") && (
                        <a href={entry.sourceHref} target="_blank" rel="noreferrer">
                          <BookOpen size={14} aria-hidden="true" /> Read paper
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {filteredEntries.length > visibleCount && (
                <button className={styles.moreButton} type="button" onClick={() => setVisibleCount((count) => count + 24)}>
                  Show 24 more
                </button>
              )}
            </>
          ) : (
            <div className={styles.empty}>
                <Search size={22} aria-hidden="true" />
                <h2>{feedsUnavailable ? "The discovery feeds are unavailable" : "No results found"}</h2>
                <p>
                  {feedsUnavailable
                    ? "Try again later. The existing app and open-source workspaces remain available."
                    : "Try a different search, audience, or content type."}
                </p>
            </div>
          )}
        </section>

      </div>
    </main>
  );
}

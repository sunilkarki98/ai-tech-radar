"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowBigUp, ArrowUpRight, BookOpen, Check, Clock3, Code2, GitCompareArrows, Heart, Search, SlidersHorizontal, Sparkles, Star } from "lucide-react";
import { CompareTray } from "@/components/dashboard/compare-tray";
import { MAX_COMPARE_ITEMS } from "@/components/dashboard/dashboard-constants";
import { InterestEditor } from "@/components/dashboard/interest-editor";
import { ProjectComparison } from "@/components/compare/project-comparison";
import { SiteHeader } from "@/components/layout/site-header";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { ROLE_DEFAULT_INTERESTS, matchesRadarInterests, matchesToolInterests, type RadarInterestId } from "@/lib/radar-interests";
import { formatCompactCount, formatDisplayDate, formatShortDate } from "@/lib/format";
import { getEligibleToolCategories, getEligibleToolSources } from "@/lib/seo-hubs";
import { matchesExploreSearch } from "@/lib/explore-search";
import { DISCOVERY_TASKS, matchesDiscoveryTask, type DiscoveryTaskId } from "@/lib/discovery-tasks";
import { trackRadarEvent } from "@/lib/analytics";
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
type ExploreView = "discover" | "for-you" | "new";

const EXPLORE_VIEWS: { id: ExploreView; label: string }[] = [
  { id: "discover", label: "Discover" },
  { id: "for-you", label: "For you" },
  { id: "new", label: "New" },
];

interface ExploreEntry {
  id: string;
  title: string;
  description: string;
  kinds: Exclude<ExploreType, "all">[];
  category: string;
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

function isExploreView(value: string | null): value is ExploreView {
  return value !== null && EXPLORE_VIEWS.some((entry) => entry.id === value);
}

function entryMatchesAudience(entry: ExploreEntry, audience: HeroAudienceFilter) {
  if (audience === "all") return true;
  return Boolean(
    (entry.tool && matchesHeroToolAudience(entry.tool, audience)) ||
    (entry.radarItem && matchesHeroRadarAudience(entry.radarItem, audience)),
  );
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

function appEntry(tool: DiscoveredTool): ExploreEntry {
  const sourceRepo = tool.source_urls?.find((url) => canonicalGithubUrl(url)) ?? undefined;
  const updatedAt = tool.signals?.updated_at ?? tool.published_at ?? tool.repository_created_at ?? "";
  return {
    id: `app:${tool.url}`,
    title: tool.name,
    description: tool.description,
    kinds: ["apps"],
    category: tool.categories[0] ?? "AI app",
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

  for (const tool of tools) {
    const entry = appEntry(tool);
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
  const initialTask = DISCOVERY_TASKS.find(
    (task) => task.id === getRouteSearchParam(searchParams, "task"),
  );
  const [type, setType] = useState<ExploreType>(() => {
    const initial = getRouteSearchParam(searchParams, "type");
    return EXPLORE_TYPES.some((entry) => entry.id === initial) ? (initial as ExploreType) : "all";
  });
  const [audience, setAudience] = useState<HeroAudienceFilter>(() => {
    const initial = getRouteSearchParam(searchParams, "audience");
    return isExploreAudience(initial) ? initial : "all";
  });
  const [view, setView] = useState<ExploreView>(() => {
    const initial = getRouteSearchParam(searchParams, "view");
    return isExploreView(initial) ? initial : "discover";
  });
  const [query, setQuery] = useState(() => initialTask?.query ?? getRouteSearchParam(searchParams, "q") ?? "");
  const [activeTask, setActiveTask] = useState<DiscoveryTaskId | null>(initialTask?.id ?? null);
  const [visibleCount, setVisibleCount] = useState(24);
  const [isInterestEditorOpen, setIsInterestEditorOpen] = useState(false);
  const [interestDraft, setInterestDraft] = useState<RadarInterestId[]>([]);
  const [compareUrls, setCompareUrls] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [compareStatus, setCompareStatus] = useState("");
  const {
    profile,
    isReady,
    toggleSaved,
    toggleSavedTool,
    saveInterests,
    markNewItemsReviewed,
  } = usePersonalRadar(
    radarReport?.items ?? [],
    toolsReport?.items ?? [],
  );

  useEffect(() => {
    const next = new URLSearchParams();
    if (type !== "all") next.set("type", type);
    if (view !== "discover") next.set("view", view);
    if (audience !== "all") next.set("audience", audience);
    if (activeTask) next.set("task", activeTask);
    else if (query.trim()) next.set("q", query.trim());
    const search = next.toString();
    window.history.replaceState(null, "", search ? `/explore?${search}` : "/explore");
  }, [activeTask, audience, query, type, view]);

  useEffect(() => {
    if (activeTask) {
      trackRadarEvent("select_task", { task_id: activeTask, placement: "explore" });
    }
  }, [activeTask]);

  const allEntries = useMemo(
    () => mergeExploreEntries(toolsReport?.items ?? [], radarReport?.items ?? []),
    [radarReport, toolsReport],
  );
  const effectiveInterests = useMemo<RadarInterestId[]>(() => {
    if (profile.preferencesSet) return profile.interests;
    if (audience === "hackers") return ["ai-security"];
    return ROLE_DEFAULT_INTERESTS[audience];
  }, [audience, profile.interests, profile.preferencesSet]);
  const forYouEntries = useMemo(
    () => effectiveInterests.length === 0
      ? []
      : allEntries.filter((entry) => Boolean(
          (entry.tool && matchesToolInterests(entry.tool, effectiveInterests)) ||
          (entry.radarItem && matchesRadarInterests(entry.radarItem, effectiveInterests)),
        )),
    [allEntries, effectiveInterests],
  );
  const newEntries = useMemo(() => {
    const newItemUrls = new Set(profile.newItems.map((item) => item.url));
    const newToolUrls = new Set(profile.newTools.map((tool) => tool.url));
    return allEntries.filter((entry) =>
      Boolean(
        (entry.radarItem && newItemUrls.has(entry.radarItem.url)) ||
        (entry.tool && newToolUrls.has(entry.tool.url)),
      ),
    );
  }, [allEntries, profile.newItems, profile.newTools]);
  const viewEntries = view === "for-you"
    ? forYouEntries
    : view === "new"
      ? newEntries
      : allEntries;
  const audienceCounts = useMemo(
    () => new Map(EXPLORE_AUDIENCES.map((entry) => [
      entry.id,
      entry.id === "all" ? viewEntries.length : viewEntries.filter((item) => entryMatchesAudience(item, entry.id)).length,
    ])),
    [viewEntries],
  );
  const compareItems = useMemo(() => {
    const itemsByUrl = new Map(
      allEntries.flatMap((entry) => entry.radarItem ? [[entry.radarItem.url, entry.radarItem] as const] : []),
    );
    return compareUrls
      .map((url) => itemsByUrl.get(url))
      .filter((item): item is RadarItem => Boolean(item));
  }, [allEntries, compareUrls]);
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
    return viewEntries.filter((entry) => {
      if (type !== "all" && !entry.kinds.includes(type)) return false;
      if (!entryMatchesAudience(entry, audience)) return false;
      return activeTask ? matchesDiscoveryTask(entry, activeTask) : matchesExploreSearch(entry, term);
    });
  }, [activeTask, audience, query, type, viewEntries]);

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

  function changeView(nextView: ExploreView) {
    trackRadarEvent("select_discovery_view", { view: nextView });
    setView(nextView);
    setVisibleCount(24);
    setIsInterestEditorOpen(false);
  }

  function toggleCompared(item: RadarItem) {
    const title = item.title;
    setCompareUrls((current) => {
      if (current.includes(item.url)) {
        trackRadarEvent("remove_comparison_item", { item_type: "repository" });
        const next = current.filter((url) => url !== item.url);
        if (next.length < 2) setIsCompareOpen(false);
        setCompareStatus(`Removed ${title} from comparison.`);
        return next;
      }
      if (current.length >= MAX_COMPARE_ITEMS) {
        setCompareStatus(`You can compare up to ${MAX_COMPARE_ITEMS} projects.`);
        return current;
      }
      trackRadarEvent("add_comparison_item", { item_type: "repository" });
      setCompareStatus(`Added ${title} to comparison (${current.length + 1} selected).`);
      return [...current, item.url];
    });
  }

  function removeCompared(url: string) {
    setCompareUrls((current) => {
      const next = current.filter((entry) => entry !== url);
      if (next.length < 2) setIsCompareOpen(false);
      return next;
    });
  }

  function clearComparison() {
    setCompareUrls([]);
    setIsCompareOpen(false);
    setCompareStatus("Cleared project comparison.");
  }

  function openComparison() {
    if (compareItems.length >= 2) setIsCompareOpen(true);
  }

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

        <section className={styles.viewBar} aria-label="Personal discovery views">
          <div className={styles.viewFilters} role="group" aria-label="Choose discovery view">
            {EXPLORE_VIEWS.map((entry) => {
              const count = entry.id === "discover"
                ? allEntries.length
                : entry.id === "for-you"
                  ? forYouEntries.length
                  : newEntries.length;
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={view === entry.id}
                  disabled={entry.id !== "discover" && !isReady}
                  className={view === entry.id ? styles.activeFilter : undefined}
                  onClick={() => changeView(entry.id)}
                >
                  {entry.label}<span>{isReady || entry.id === "discover" ? count : "—"}</span>
                </button>
              );
            })}
          </div>
          {view !== "new" && (
            <button
              type="button"
              className={styles.personalizeButton}
              disabled={!isReady}
              aria-expanded={isInterestEditorOpen}
              onClick={() => {
                setInterestDraft(profile.preferencesSet ? profile.interests : effectiveInterests);
                setIsInterestEditorOpen((open) => !open);
              }}
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              {profile.preferencesSet ? `Edit topics (${profile.interests.length})` : "Choose topics"}
            </button>
          )}
        </section>

        {view === "for-you" && (
          <p className={styles.viewNote}>
            Matches topic keywords against project descriptions, categories, and tags. Choose topics to personalize the list; this is not a quality rating.
          </p>
        )}

        {view === "new" && (
          <div className={styles.newItemsNote}>
            <span>New items were added after this browser first saved a catalog baseline. They stay here until reviewed.</span>
            {(profile.newItems.length > 0 || profile.newTools.length > 0) && (
              <button type="button" onClick={() => markNewItemsReviewed()}>
                Mark all reviewed <Check size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {isReady && isInterestEditorOpen && (
          <InterestEditor
            interestDraft={interestDraft}
            onToggleInterest={(id) => setInterestDraft((current) =>
              current.includes(id) ? current.filter((interest) => interest !== id) : [...current, id],
            )}
            onCancel={() => {
              setInterestDraft(profile.interests);
              setIsInterestEditorOpen(false);
            }}
            onReset={() => {
              saveInterests([]);
              setInterestDraft([]);
              setIsInterestEditorOpen(false);
              changeView("discover");
            }}
            onSave={() => {
              saveInterests(interestDraft);
              setIsInterestEditorOpen(false);
              changeView("for-you");
            }}
          />
        )}

        <div className="sr-only" aria-live="polite">{compareStatus}</div>
        {isCompareOpen && compareItems.length >= 2 && (
          <div>
            <ProjectComparison
              items={compareItems}
              scoreMax={radarReport?.score_max ?? 65}
              trends={radarReport?.trends}
              onRemove={removeCompared}
              onClear={clearComparison}
              onClose={() => setIsCompareOpen(false)}
            />
          </div>
        )}

        <section className={styles.explorer} aria-label="Search and filter discoveries" id="task-finder">
          <div className={styles.toolbar}>
            <div className={styles.taskFinder}>
              <div className={styles.taskFinderIntro}>
                <strong>What are you trying to do?</strong>
                <span>Choose a task to find relevant apps, projects, and research.</span>
              </div>
              <div className={styles.taskChoices} role="group" aria-label="Find tools by task">
                {DISCOVERY_TASKS.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    className={activeTask === task.id ? styles.activeTask : styles.taskChoice}
                    aria-pressed={activeTask === task.id}
                    onClick={() => {
                      setActiveTask(task.id);
                      setQuery(task.query);
                      setVisibleCount(24);
                    }}
                  >
                    {task.label}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.searchTypeRow}>
              <label className={styles.search}>
                <Search size={17} aria-hidden="true" />
                <span className="sr-only">Search apps, projects, and papers</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setActiveTask(null);
                    setQuery(event.target.value);
                    setVisibleCount(24);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && event.currentTarget.value.trim()) {
                      trackRadarEvent("catalog_search", {
                        query_length: event.currentTarget.value.trim().length,
                        result_count: filteredEntries.length,
                      });
                    }
                  }}
                  placeholder="Or search by tool, name, or topic…"
                />
              </label>
              <div className={styles.typeFilters} role="group" aria-label="Filter by content type">
                {EXPLORE_TYPES.map((entry) => {
                  const count = entry.id === "all"
                    ? viewEntries.length
                    : viewEntries.filter((item) => item.kinds.includes(entry.id as Exclude<ExploreType, "all">)).length;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      aria-pressed={type === entry.id}
                      className={type === entry.id ? styles.activeFilter : undefined}
                      onClick={() => {
                        trackRadarEvent("filter_content_type", { content_type: entry.id });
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
                      trackRadarEvent("filter_audience", { audience: entry.id, placement: "explore" });
                      setAudience(entry.id);
                      setVisibleCount(24);
                    }}
                  >
                    {entry.label}<span>{audienceCounts.get(entry.id) ?? 0}</span>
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
                        <a href={entry.sourceHref} target="_blank" rel="noreferrer" className="title-with-tech-icon" onClick={() => trackRadarEvent("open_discovery", { item_type: entry.kinds.includes("apps") ? "app" : entry.kinds.includes("papers") ? "paper" : "repository", placement: "explore_title" })}>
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
                        </a>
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
                      {entry.kinds.includes("repos") && entry.radarItem && (
                        <button
                          type="button"
                          className={`compare-project-button${compareUrls.includes(entry.radarItem.url) ? " is-compared" : ""}`}
                          aria-label={compareUrls.includes(entry.radarItem.url)
                            ? `Remove ${entry.title} from comparison`
                            : `Compare ${entry.title}`}
                          aria-pressed={compareUrls.includes(entry.radarItem.url)}
                          disabled={compareUrls.length >= MAX_COMPARE_ITEMS && !compareUrls.includes(entry.radarItem.url)}
                          onClick={() => toggleCompared(entry.radarItem!)}
                        >
                          <GitCompareArrows size={14} aria-hidden="true" /> Compare
                        </button>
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
                <h2>
                  {feedsUnavailable
                    ? "The discovery feeds are unavailable"
                    : view === "new"
                      ? "No new discoveries yet"
                      : view === "for-you"
                        ? "No projects match these topics"
                        : "No results found"}
                </h2>
                <p>
                  {feedsUnavailable
                    ? "Try again later; the discovery feeds are temporarily unavailable."
                    : view === "new"
                      ? "New apps and repositories will appear here after a future collection."
                      : view === "for-you"
                        ? "Try other topics or clear your search and audience filters."
                        : "Try a different search, audience, or content type."}
                </p>
                {view === "for-you" && !feedsUnavailable && (
                  <button
                    className={styles.emptyAction}
                    type="button"
                    onClick={() => {
                      setInterestDraft(profile.interests);
                      setIsInterestEditorOpen(true);
                    }}
                  >
                    Change topics
                  </button>
                )}
                {view !== "discover" && !feedsUnavailable && (
                  <button className={styles.emptyAction} type="button" onClick={() => changeView("discover")}>
                    Browse all discoveries
                  </button>
                )}
            </div>
          )}
        </section>

        {compareItems.length > 0 && !isCompareOpen && (
          <CompareTray
            items={compareItems}
            onRemove={removeCompared}
            onClear={clearComparison}
            onOpenComparison={openComparison}
          />
        )}

      </div>
    </main>
  );
}

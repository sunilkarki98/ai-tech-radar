"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Activity, ArrowDownToLine, ArrowUp, Check, Code2, GitCompareArrows, Heart, Search, SlidersHorizontal, Sparkles, Star } from "lucide-react";
import { CompareTray } from "@/components/dashboard/compare-tray";
import { MAX_COMPARE_ITEMS } from "@/components/dashboard/dashboard-constants";
import { InterestEditor } from "@/components/dashboard/interest-editor";
import { ProjectComparison } from "@/components/compare/project-comparison";
import { SiteHeader } from "@/components/layout/site-header";
import { CatalogRow, catalogRowStyles, type CatalogRowTag, type CatalogRowTile } from "@/components/ui/catalog-row";
import { GithubIcon, isGithubUrl } from "@/components/ui/github-icon";
import { HuggingFaceIcon, isHuggingFaceUrl } from "@/components/ui/hugging-face-icon";
import { SourceLinkIcon, hasBrandSourceIcon } from "@/components/ui/source-link-icon";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { RADAR_INTERESTS, ROLE_DEFAULT_INTERESTS, matchesRadarInterests, matchesToolInterests, type RadarInterestId } from "@/lib/radar-interests";
import { formatCompactCount, formatDisplayDate, formatShortDate } from "@/lib/format";
import { formatContextWindow, formatModelPricing, isFreeModelPricing } from "@/lib/model-pricing";
import { getEligibleToolCategories, getEligibleToolSources } from "@/lib/seo-hubs";
import { matchesExploreSearch } from "@/lib/explore-search";
import { normalizeWatchlistUrl } from "@/lib/personal-radar-updates";
import { buildCatalogEntities, catalogEntityToSavedModel, formatCompactTokens, type CatalogEntity } from "@/lib/entities";
import {
  rankEntitiesByPopularity,
  sortEntitiesByPopularity,
  type PopularityGroup,
} from "@/lib/popularity";
import { TASK_DEFINITIONS, type TaskCategoryId } from "@/lib/taxonomy";
import {
  matchesHeroRadarAudience,
  matchesHeroToolAudience,
  type HeroAudienceFilter,
} from "@/lib/radar-categories";
import type {
  RadarItem,
  RadarReport,
  SavedModel,
  ToolDiscoveryReport,
} from "@/types/radar";
import { getRouteSearchParam, type RouteSearchParams } from "@/lib/route-search-params";
import styles from "./explore-page.module.css";

type ExploreType = "all" | "apps" | "repos" | "models";
type ExploreView = "discover" | "for-you" | "new";
type ExploreSort = "relevance" | "popular";
type ExploreCostFilter = "all" | "free_open" | "free_tier";

const POPULARITY_GROUP_COPY: Record<PopularityGroup, { label: string; note: string }> = {
  repos: { label: "Repositories", note: "Ranked by total GitHub stars" },
  apps: { label: "Apps", note: "Ranked by total GitHub stars, then likes or points" },
  models: { label: "Models", note: "Ranked by all-time downloads" },
};

const POPULARITY_NOTE_BY_TYPE: Record<ExploreType, string> = {
  all: "Metrics differ by type, so results are grouped by type instead of merged. OpenRouter models are unranked.",
  apps: "Apps: total GitHub stars from linked repositories, then likes or points where no repository exists.",
  repos: "Repositories: total GitHub stars at the latest snapshot.",
  models: "Models: Hugging Face lifetime downloads at the latest snapshot, with 30-day downloads alongside. OpenRouter models are unranked.",
};

const EXPLORE_COST_FILTERS: { id: ExploreCostFilter; label: string }[] = [
  { id: "all", label: "All costs" },
  { id: "free_open", label: "Open-source / Free" },
  { id: "free_tier", label: "Free tier / Freemium" },
];

function isExploreCostFilter(value: string | null | undefined): value is ExploreCostFilter {
  return value === "all" || value === "free_open" || value === "free_tier";
}

function isExploreTask(value: string | null | undefined): value is TaskCategoryId {
  return Boolean(value && TASK_DEFINITIONS.some((task) => task.id === value));
}

const EXPLORE_VIEWS: { id: ExploreView; label: string }[] = [
  { id: "discover", label: "Discover" },
  { id: "for-you", label: "For you" },
  { id: "new", label: "New" },
];

type ExploreEntry = CatalogEntity;

const EXPLORE_TYPES: { id: ExploreType; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "apps", label: "Apps" },
  { id: "repos", label: "Repos" },
  { id: "models", label: "Models" },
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

function modelMatchesAudience(entry: ExploreEntry, audience: HeroAudienceFilter): boolean {
  if (audience === "developers" || audience === "researchers") return true;
  if (audience === "founders") return entry.modelSource === "openrouter" || /text-generation|multimodal|reasoning|chat/i.test(`${entry.category} ${(entry.tags ?? []).join(" ")}`);
  if (audience === "creators" || audience === "designers") {
    return /\b(image|video|audio|speech|3d|text-to-image|text-to-video|text-to-speech|multimodal|vision)\b/i.test(
      `${entry.category} ${entry.description} ${(entry.tags ?? []).join(" ")}`,
    );
  }
  if (audience === "hackers") {
    return /\b(security|guard|shield|safety|red-team)\b/i.test(
      `${entry.title} ${entry.description} ${(entry.tags ?? []).join(" ")}`,
    );
  }
  return false;
}

function entryMatchesAudience(entry: ExploreEntry, audience: HeroAudienceFilter) {
  if (audience === "all") return true;
  if (entry.kinds.includes("models")) {
    return modelMatchesAudience(entry, audience);
  }
  return Boolean(
    (entry.tool && matchesHeroToolAudience(entry.tool, audience)) ||
    (entry.radarItem && matchesHeroRadarAudience(entry.radarItem, audience)),
  );
}

function matchesModelInterests(entry: ExploreEntry, interests: RadarInterestId[]): boolean {
  if (interests.length === 0) return true;
  const searchable = [
    entry.title,
    entry.description,
    entry.category,
    entry.modelSource === "huggingface" ? "hugging face model llm" : "openrouter model llm",
    ...(entry.tags ?? []),
  ]
    .join(" ")
    .toLowerCase();
  return RADAR_INTERESTS
    .filter((interest) => interests.includes(interest.id))
    .some((interest) => interest.keywords.some((keyword) => searchable.includes(keyword)));
}

export function ExplorePageView({
  radarReport,
  toolsReport,
  initialSearchParams = {},
}: {
  radarReport: RadarReport | null;
  toolsReport: ToolDiscoveryReport | null;
  initialSearchParams?: RouteSearchParams;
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
  const [view, setView] = useState<ExploreView>(() => {
    const initial = getRouteSearchParam(searchParams, "view");
    return isExploreView(initial) ? initial : "discover";
  });
  const [sortMode, setSortMode] = useState<ExploreSort>(() => (
    getRouteSearchParam(searchParams, "sort") === "popular" ? "popular" : "relevance"
  ));
  const [taskFilter, setTaskFilter] = useState<TaskCategoryId | "all">(() => {
    const initial = getRouteSearchParam(searchParams, "task");
    return isExploreTask(initial) ? initial : "all";
  });
  const [costFilter, setCostFilter] = useState<ExploreCostFilter>(() => {
    const initial = getRouteSearchParam(searchParams, "cost");
    return isExploreCostFilter(initial) ? initial : "all";
  });
  const [query, setQuery] = useState(() => getRouteSearchParam(searchParams, "q") ?? "");
  const [visibleCount, setVisibleCount] = useState(24);
  const [isInterestEditorOpen, setIsInterestEditorOpen] = useState(false);
  const [interestDraft, setInterestDraft] = useState<RadarInterestId[]>([]);
  const [compareUrls, setCompareUrls] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [compareStatus, setCompareStatus] = useState("");
  const urlHydratedRef = useRef(false);
  const allEntries = useMemo(
    () =>
      buildCatalogEntities({
        tools: toolsReport?.items ?? [],
        items: radarReport?.items ?? [],
        modelTrends: radarReport?.trends?.model_trends?.models ?? [],
        openRouterTrends: radarReport?.trends?.openrouter_trends,
      }),
    [radarReport, toolsReport],
  );
  const catalogModels = useMemo(
    () => allEntries
      .filter((entry) => entry.kinds.includes("models"))
      .map(catalogEntityToSavedModel)
      .filter((model): model is SavedModel => Boolean(model)),
    [allEntries],
  );
  const catalogModelsByUrl = useMemo(
    () => new Map(catalogModels.map((model) => [normalizeWatchlistUrl(model.url), model])),
    [catalogModels],
  );
  const {
    profile,
    isReady,
    toggleSaved,
    toggleSavedTool,
    toggleSavedModel,
    saveInterests,
    markNewItemsReviewed,
  } = usePersonalRadar(
    radarReport?.items ?? [],
    toolsReport?.items ?? [],
    catalogModels,
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlType = params.get("type");
    const urlAudience = params.get("audience");
    const urlView = params.get("view");
    const urlTask = params.get("task");
    const urlCost = params.get("cost");
    const urlQuery = params.get("q");
    const urlSort = params.get("sort");
    const timer = window.setTimeout(() => {
      if (urlType && EXPLORE_TYPES.some((entry) => entry.id === urlType)) setType(urlType as ExploreType);
      if (isExploreAudience(urlAudience)) setAudience(urlAudience);
      if (isExploreView(urlView)) setView(urlView);
      if (urlSort === "popular") setSortMode("popular");
      if (isExploreTask(urlTask)) setTaskFilter(urlTask);
      if (isExploreCostFilter(urlCost)) setCostFilter(urlCost);
      if (urlQuery) setQuery(urlQuery);
      urlHydratedRef.current = true;
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!urlHydratedRef.current) return;
    const next = new URLSearchParams();
    if (type !== "all") next.set("type", type);
    if (view !== "discover") next.set("view", view);
    if (sortMode === "popular") next.set("sort", "popular");
    if (audience !== "all") next.set("audience", audience);
    if (taskFilter !== "all") next.set("task", taskFilter);
    if (costFilter !== "all") next.set("cost", costFilter);
    if (query.trim()) next.set("q", query.trim());
    const search = next.toString();
    window.history.replaceState(null, "", search ? `/explore?${search}` : "/explore");
  }, [audience, costFilter, query, sortMode, taskFilter, type, view]);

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
          (entry.radarItem && matchesRadarInterests(entry.radarItem, effectiveInterests)) ||
          (entry.kinds.includes("models") && matchesModelInterests(entry, effectiveInterests)),
        )),
    [allEntries, effectiveInterests],
  );
  const newEntries = useMemo(() => {
    const newItemUrls = new Set(profile.newItems.map((item) => normalizeWatchlistUrl(item.url)));
    const newToolUrls = new Set(profile.newTools.map((tool) => normalizeWatchlistUrl(tool.url)));
    const newModelUrls = new Set(profile.newModels.map((model) => normalizeWatchlistUrl(model.url)));
    return allEntries.filter((entry) =>
      Boolean(
        (entry.radarItem && newItemUrls.has(normalizeWatchlistUrl(entry.radarItem.url))) ||
        (entry.tool && newToolUrls.has(normalizeWatchlistUrl(entry.tool.url))) ||
        (entry.kinds.includes("models") && newModelUrls.has(normalizeWatchlistUrl(entry.sourceHref))),
      ),
    );
  }, [allEntries, profile.newItems, profile.newTools, profile.newModels]);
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
      if (taskFilter !== "all" && !entry.tasks.includes(taskFilter)) return false;
      if (costFilter === "free_open" && entry.costTier !== "open_source_free") return false;
      if (
        costFilter === "free_tier" &&
        entry.costTier !== "open_source_free" &&
        entry.costTier !== "free_tier" &&
        entry.costTier !== "freemium"
      ) {
        return false;
      }
      return matchesExploreSearch(entry, term);
    });
  }, [audience, costFilter, query, taskFilter, type, viewEntries]);

  const rankedEntries = useMemo(() => {
    if (sortMode !== "popular") {
      return filteredEntries.slice(0, visibleCount).map((entry) => ({
        entry,
        rank: null as number | null,
        group: null as PopularityGroup | null,
      }));
    }
    if (type === "all") {
      return rankEntitiesByPopularity(filteredEntries).slice(0, visibleCount);
    }
    return sortEntitiesByPopularity(filteredEntries)
      .slice(0, visibleCount)
      .map((item) => ({ entry: item.entry, rank: item.rank, group: type as PopularityGroup }));
  }, [filteredEntries, sortMode, type, visibleCount]);

  const hasActiveFilters =
    type !== "all" ||
    audience !== "all" ||
    taskFilter !== "all" ||
    costFilter !== "all" ||
    Boolean(query.trim());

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
    setView(nextView);
    setVisibleCount(24);
    setIsInterestEditorOpen(false);
  }

  function changeSort(nextSort: ExploreSort) {
    setSortMode(nextSort);
    setVisibleCount(24);
  }

  function toggleCompared(item: RadarItem) {
    const title = item.title;
    setCompareUrls((current) => {
      if (current.includes(item.url)) {
        const next = current.filter((url) => url !== item.url);
        if (next.length < 2) setIsCompareOpen(false);
        setCompareStatus(`Removed ${title} from comparison.`);
        return next;
      }
      if (current.length >= MAX_COMPARE_ITEMS) {
        setCompareStatus(`You can compare up to ${MAX_COMPARE_ITEMS} projects.`);
        return current;
      }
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
            <span className={styles.kicker}><Sparkles size={14} aria-hidden="true" /> Field index</span>
            <h1>Search the radar.</h1>
            <p>
              Apps, repositories, and models, collected daily and linked to their sources. Looking for research papers?{" "}
              <Link href="/news">Read the Briefing</Link>.
            </p>
          </div>
          <div className={styles.feedStatus} aria-label="Collection freshness and source status">
            <span>Repositories &amp; models <strong>{repoCollectionDate ?? "unavailable"}</strong></span>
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
              const requiresPersonalization = entry.id === "for-you" || entry.id === "new";
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={view === entry.id}
                  disabled={requiresPersonalization && !isReady}
                  className={view === entry.id ? styles.activeFilter : undefined}
                  onClick={() => changeView(entry.id)}
                >
                  {entry.label}
                  {count !== null && <span>{isReady || !requiresPersonalization ? count : "—"}</span>}
                </button>
              );
            })}
          </div>
          <div className={styles.viewActions}>
            <div className={styles.modeToggle} role="group" aria-label="Sort discoveries">
              <button
                type="button"
                aria-pressed={sortMode === "relevance"}
                className={sortMode === "relevance" ? styles.modeActive : undefined}
                onClick={() => changeSort("relevance")}
              >
                <Sparkles size={13} aria-hidden="true" /> Best match
              </button>
              <button
                type="button"
                aria-pressed={sortMode === "popular"}
                className={sortMode === "popular" ? styles.modeActive : undefined}
                onClick={() => changeSort("popular")}
              >
                <ArrowUp size={13} aria-hidden="true" /> Most popular
              </button>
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
          </div>
        </section>

        {view === "for-you" && (
          <p className={styles.viewNote}>
            Matches topic keywords against project descriptions, categories, and tags. Choose topics to personalize the list; this is not a quality rating.
          </p>
        )}

        {view === "new" && (
          <div className={styles.newItemsNote}>
            <span>New items were added after this browser first saved a catalog baseline. They stay here until reviewed.</span>{" "}
            {(profile.newItems.length > 0 ||
              profile.newTools.length > 0 ||
              profile.newModels.length > 0) && (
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

        <section className={styles.explorer} aria-label="Search and filter discoveries">
          <>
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
                    ? viewEntries.length
                    : viewEntries.filter((item) => item.kinds.includes(entry.id as Exclude<ExploreType, "all">)).length;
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
              <label className={styles.audienceSelectWrap}>
                <span className={styles.audienceLabel}>Audience</span>
                <select
                  aria-label="Filter by audience"
                  value={audience}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (isExploreAudience(next)) {
                      setAudience(next);
                      setVisibleCount(24);
                    }
                  }}
                >
                  {EXPLORE_AUDIENCES.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.id === "all" ? "All" : entry.label} ({audienceCounts.get(entry.id) ?? 0})
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className={styles.secondaryFilterRow}>
              <label className={styles.audienceSelectWrap}>
                <span className={styles.audienceLabel}>Task</span>
                <select
                  aria-label="Filter by task"
                  value={taskFilter}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (next === "all" || isExploreTask(next)) {
                      setTaskFilter(next);
                      setVisibleCount(24);
                    }
                  }}
                >
                  <option value="all">All tasks</option>
                  {TASK_DEFINITIONS.map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.audienceSelectWrap}>
                <span className={styles.audienceLabel}>Cost</span>
                <select
                  aria-label="Filter by cost"
                  value={costFilter}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (isExploreCostFilter(next)) {
                      setCostFilter(next);
                      setVisibleCount(24);
                    }
                  }}
                >
                  {EXPLORE_COST_FILTERS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {sortMode === "popular" && (
            <p className={styles.sortNote}>
              <ArrowUp size={14} aria-hidden="true" />
              <span><strong>Ranked by all-time popularity — not momentum.</strong> {POPULARITY_NOTE_BY_TYPE[type]}</span>
            </p>
          )}

          <div className={styles.resultsHeader} aria-live="polite">
            <strong>{filteredEntries.length} {filteredEntries.length === 1 ? "result" : "results"}</strong>
            {hasActiveFilters && (
              <button
                type="button"
                className={styles.resetFiltersButton}
                onClick={() => {
                  setType("all");
                  setAudience("all");
                  setTaskFilter("all");
                  setCostFilter("all");
                  setQuery("");
                  setVisibleCount(24);
                }}
              >
                Clear filters
              </button>
            )}
          </div>

          {filteredEntries.length > 0 ? (
            <>
              <ul className={catalogRowStyles.list}>
                {rankedEntries.map(({ entry, rank, group }, index) => {
                  const kindLabel = entry.kinds.includes("apps") && entry.kinds.includes("repos")
                    ? "App · Open source"
                    : entry.kinds[0] === "apps"
                      ? "App"
                      : entry.kinds[0] === "repos"
                        ? "Repository"
                        : "Model";
                  const dateLabel = formatShortDate(entry.updatedAt);
                  const contextLabel = entry.kinds.includes("models") ? formatContextWindow(entry.contextLength) : null;
                  const pricingLabel = entry.kinds.includes("models") ? formatModelPricing(entry.pricing) : null;
                  const tags: CatalogRowTag[] = [
                    { label: kindLabel },
                    { label: entry.category },
                    ...(contextLabel ? [{ label: `${contextLabel} context` }] : []),
                    ...(pricingLabel
                      ? [{ label: pricingLabel, accent: isFreeModelPricing(entry.pricing) }]
                      : entry.costTier !== "unknown"
                        ? [{ label: entry.costLabel, accent: entry.costTier === "open_source_free" }]
                        : []),
                    ...(dateLabel ? [{ label: dateLabel }] : []),
                  ];
                  if (entry.radarItem?.agent_type === "mcp") {
                    tags.push({ label: "MCP", accent: true });
                  } else if (typeof entry.growthPercent === "number" && Number.isFinite(entry.growthPercent)) {
                    tags.push({
                      label: `+${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(entry.growthPercent)}%`,
                      accent: true,
                    });
                  }

                  const tiles: CatalogRowTile[] = [];
                  const allTimeDownloads = sortMode === "popular"
                    && entry.kinds.includes("models")
                    && entry.modelSource === "huggingface"
                    && typeof entry.downloadsAllTime === "number"
                    ? entry.downloadsAllTime
                    : null;
                  if (allTimeDownloads !== null) {
                    tiles.push({
                      key: "downloads-all-time",
                      icon: <ArrowDownToLine size={14} aria-hidden="true" />,
                      label: formatCompactCount(allTimeDownloads) ?? String(allTimeDownloads),
                      title: `${allTimeDownloads.toLocaleString()} all-time downloads`,
                      tone: "accent",
                    });
                    if (typeof entry.downloads === "number") {
                      tiles.push({
                        key: "downloads-30d",
                        icon: <ArrowDownToLine size={14} aria-hidden="true" />,
                        label: `${formatCompactCount(entry.downloads) ?? String(entry.downloads)} · 30d`,
                        title: `${entry.downloads.toLocaleString()} downloads (30d)`,
                      });
                    }
                  } else if (typeof entry.stars === "number") {
                    tiles.push({
                      key: "stars",
                      icon: <Star size={14} fill="currentColor" aria-hidden="true" />,
                      label: formatCompactCount(entry.stars) ?? String(entry.stars),
                      title: `${entry.stars.toLocaleString()} GitHub stars`,
                    });
                  } else if (typeof entry.likes === "number") {
                    tiles.push({
                      key: "likes",
                      icon: <Heart size={14} fill="currentColor" aria-hidden="true" />,
                      label: formatCompactCount(entry.likes) ?? String(entry.likes),
                      title: `${entry.likes.toLocaleString()} Hugging Face likes`,
                    });
                  } else if (typeof entry.tokens === "string") {
                    const formattedTokens = formatCompactTokens(entry.tokens);
                    tiles.push({
                      key: "tokens",
                      icon: <Activity size={14} aria-hidden="true" />,
                      label: formattedTokens,
                      title: `${formattedTokens} tokens routed on OpenRouter`,
                      tone: "accent",
                    });
                  } else if (typeof entry.downloads === "number") {
                    tiles.push({
                      key: "downloads",
                      icon: <ArrowDownToLine size={14} aria-hidden="true" />,
                      label: formatCompactCount(entry.downloads) ?? String(entry.downloads),
                      title: `${entry.downloads.toLocaleString()} downloads (30d)`,
                    });
                  } else {
                    tiles.push({
                      key: "open",
                      icon: <SourceLinkIcon url={entry.sourceHref} />,
                      label: hasBrandSourceIcon(entry.sourceHref) ? "" : "Open",
                      href: entry.sourceHref,
                      external: true,
                      ariaLabel: `Open ${entry.title}`,
                    });
                  }

                  if (entry.kinds.includes("repos") && entry.repoSourceHref) {
                    tiles.push({
                      key: "code",
                      icon: isGithubUrl(entry.repoSourceHref) ? (
                        <GithubIcon size={14} />
                      ) : isHuggingFaceUrl(entry.repoSourceHref) ? (
                        <HuggingFaceIcon size={14} />
                      ) : (
                        <Code2 size={14} aria-hidden="true" />
                      ),
                      label: isGithubUrl(entry.repoSourceHref) || isHuggingFaceUrl(entry.repoSourceHref) ? "" : "Code",
                      href: entry.repoSourceHref,
                      external: true,
                      ariaLabel: `View source code for ${entry.title}`,
                      title: "View source repository",
                    });
                  }

                  if (entry.kinds.includes("repos") && entry.radarItem) {
                    const isCompared = compareUrls.includes(entry.radarItem.url);
                    tiles.push({
                      key: "compare",
                      icon: <GitCompareArrows size={14} aria-hidden="true" />,
                      label: isCompared ? "Added" : "Compare",
                      active: isCompared,
                      disabled: compareUrls.length >= MAX_COMPARE_ITEMS && !isCompared,
                      onClick: () => toggleCompared(entry.radarItem!),
                      ariaLabel: isCompared
                        ? `Remove ${entry.title} from comparison`
                        : `Compare ${entry.title}`,
                      ariaPressed: isCompared,
                      title: isCompared ? "Remove from comparison" : "Add to comparison",
                    });
                  }

                  const icon = entry.kinds.includes("apps") && (entry.tool?.icon_url || !entry.kinds.includes("repos")) ? (
                    <ProjectIdentityIcon
                      size={48}
                      name={entry.title}
                      url={entry.sourceHref}
                      iconUrl={entry.iconUrl ?? entry.tool?.icon_url}
                      kind="app"
                    />
                  ) : entry.kinds.includes("repos") ? (
                    <ProjectIdentityIcon
                      size={48}
                      name={entry.title}
                      url={entry.repoSourceHref ?? entry.sourceHref}
                      kind="repository"
                      category={entry.radarItem?.category ?? entry.category}
                      language={entry.radarItem?.language}
                      sdk={entry.radarItem?.sdk}
                      agentEcosystem={entry.radarItem?.agent_ecosystem}
                      agentType={entry.radarItem?.agent_type}
                    />
                  ) : entry.kinds.includes("models") ? (
                    <ProjectIdentityIcon
                      size={48}
                      name={entry.title}
                      url={entry.sourceHref}
                      iconUrl={entry.iconUrl}
                      kind="generic"
                      category={entry.modelSource === "huggingface" ? "Hugging Face model" : entry.category}
                    />
                  ) : (
                    <ProjectIdentityIcon
                      size={48}
                      name={entry.title}
                      url={entry.sourceHref}
                      kind="generic"
                      category={entry.category}
                    />
                  );

                  const bookmarkAction = entry.tool && entry.kinds.includes("repos") && entry.radarItem ? (() => {
                    const toolSaved = profile.savedTools.some((saved) => normalizeWatchlistUrl(saved.url) === normalizeWatchlistUrl(entry.tool?.url ?? ""));
                    const repoSaved = profile.savedItems.some((saved) => normalizeWatchlistUrl(saved.url) === normalizeWatchlistUrl(entry.radarItem?.url ?? ""));
                    const mergedSaved = toolSaved || repoSaved;
                    return (
                      <WatchlistBookmarkButton
                        variant="tile"
                        className={catalogRowStyles.tileButton}
                        itemName={entry.title}
                        isSaved={mergedSaved}
                        isReady={isReady}
                        onToggle={() => {
                          if (mergedSaved) {
                            if (toolSaved) toggleSavedTool(entry.tool!);
                            if (repoSaved) toggleSaved(entry.radarItem!);
                          } else {
                            toggleSavedTool(entry.tool!);
                            toggleSaved(entry.radarItem!);
                          }
                        }}
                      />
                    );
                  })() : entry.tool ? (
                    <WatchlistBookmarkButton
                      variant="tile"
                      className={catalogRowStyles.tileButton}
                      itemName={entry.title}
                      itemType="app"
                      isSaved={profile.savedTools.some((saved) => normalizeWatchlistUrl(saved.url) === normalizeWatchlistUrl(entry.tool?.url ?? ""))}
                      isReady={isReady}
                      onToggle={() => toggleSavedTool(entry.tool!)}
                    />
                  ) : entry.kinds.includes("repos") && entry.radarItem ? (
                    <WatchlistBookmarkButton
                      variant="tile"
                      className={catalogRowStyles.tileButton}
                      itemName={entry.title}
                      itemType="repository"
                      isSaved={profile.savedItems.some((saved) => normalizeWatchlistUrl(saved.url) === normalizeWatchlistUrl(entry.radarItem?.url ?? ""))}
                      isReady={isReady}
                      onToggle={() => toggleSaved(entry.radarItem!)}
                    />
                  ) : entry.kinds.includes("models") && catalogModelsByUrl.has(normalizeWatchlistUrl(entry.sourceHref)) ? (
                    <WatchlistBookmarkButton
                      variant="tile"
                      className={catalogRowStyles.tileButton}
                      itemName={entry.title}
                      itemType="model"
                      isSaved={profile.savedModels.some((saved) => normalizeWatchlistUrl(saved.url) === normalizeWatchlistUrl(catalogModelsByUrl.get(normalizeWatchlistUrl(entry.sourceHref))?.url ?? ""))}
                      isReady={isReady}
                      onToggle={() => toggleSavedModel(catalogModelsByUrl.get(normalizeWatchlistUrl(entry.sourceHref))!)}
                    />
                  ) : null;

                  if (!tiles.some((tile) => tile.href)) {
                    tiles.push({
                      key: "open-external",
                      icon: <SourceLinkIcon url={entry.sourceHref} />,
                      label: hasBrandSourceIcon(entry.sourceHref) ? "" : "Open",
                      href: entry.sourceHref,
                      external: true,
                      ariaLabel: `Open ${entry.title} externally`,
                    });
                  }

                  const showGroupHeader = group !== null && rankedEntries[index - 1]?.group !== group;

                  return (
                    <Fragment key={entry.id}>
                      {showGroupHeader && group && (
                        <li className={styles.rankingHeader}>
                          <h2>{POPULARITY_GROUP_COPY[group].label} · all time</h2>
                          <span>{POPULARITY_GROUP_COPY[group].note}</span>
                        </li>
                      )}
                      <CatalogRow
                        icon={icon}
                        title={entry.title}
                        href={`/tools/${entry.slug}`}
                        rank={rank ?? undefined}
                        rankVariant={rank !== null ? "badge" : undefined}
                        headingLevel={2}
                        description={entry.description}
                        tags={tags}
                        tiles={tiles}
                        actionSlot={bookmarkAction}
                      />
                    </Fragment>
                  );
                })}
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
                        : "Nothing on the radar matches those filters."}
                </h2>
                <p>
                  {feedsUnavailable
                    ? "Try again later; the discovery feeds are temporarily unavailable."
                    : view === "new"
                      ? "New apps and repositories will appear here after a future collection."
                      : view === "for-you"
                        ? "Try other topics or clear your search and audience filters."
                        : "Try a different search, audience, or content type — or reset the filters below."}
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
          </>
        </section>

        {(categoryHubs.length > 0 || sourceHubs.length > 0) && (
          <nav className={styles.hubDirectory} aria-label="Browse categories and discovery sources">
            {categoryHubs.length > 0 && (
              <div className={styles.hubLinks}>
                <span>Browse categories</span>
                {categoryHubs.map((category) => (
                  <Link key={category.slug} href={`/tools/category/${category.slug}`}>
                    {category.label}<span>{category.itemCount}</span>
                  </Link>
                ))}
              </div>
            )}
            {sourceHubs.length > 0 && (
              <div className={styles.hubLinks}>
                <span>Sources</span>
                <Link href="/sources">All sources</Link>
                {sourceHubs.map((source) => (
                  <Link key={source.slug} href={`/sources/${source.slug}`}>
                    {source.label}<span>{source.itemCount}</span>
                  </Link>
                ))}
              </div>
            )}
          </nav>
        )}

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

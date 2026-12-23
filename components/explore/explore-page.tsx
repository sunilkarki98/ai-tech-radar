"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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
import { ShareButton } from "@/components/ui/share-actions";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import {
  DEFAULT_FOR_YOU_INTERESTS,
  RADAR_INTERESTS,
  getMatchingInterestLabels,
  matchesRadarInterests,
  matchesToolInterests,
  resolveEffectiveInterests,
  type RadarInterestId,
} from "@/lib/radar-interests";
import { formatCompactCount, formatDisplayDate, formatShortDate } from "@/lib/format";
import { formatContextWindow, formatModelPricing, isFreeModelPricing } from "@/lib/model-pricing";
import { getEligibleToolCategories, getEligibleToolSources } from "@/lib/seo-hubs";
import { matchesExploreSearch, sortExploreEntriesByRelevance } from "@/lib/explore-search";
import {
  EXPLORE_COST_FILTERS,
  isExploreCostFilter,
  matchesExploreCostFilter,
  type ExploreCostFilter,
} from "@/lib/explore-filters";
import { trackEvent } from "@/lib/analytics";
import { getProjectSlug } from "@/lib/project-slug";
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
    .filter(Boolean)
    .join(" ");
  return getMatchingInterestLabels(searchable, interests).length > 0;
}

type ExploreFilterState = {
  type: ExploreType;
  audience: HeroAudienceFilter;
  taskFilter: TaskCategoryId | "all";
  costFilter: ExploreCostFilter;
  query: string;
};

type ExploreFacetKey = "type" | "audience" | "taskFilter" | "costFilter";

function entryMatchesExploreFilters(
  entry: ExploreEntry,
  filters: ExploreFilterState,
  omit?: ExploreFacetKey,
): boolean {
  if (
    omit !== "type" &&
    filters.type !== "all" &&
    !entry.kinds.includes(filters.type as ExploreEntry["kinds"][number])
  ) {
    return false;
  }
  if (omit !== "audience" && !entryMatchesAudience(entry, filters.audience)) return false;
  if (omit !== "taskFilter" && filters.taskFilter !== "all" && !entry.tasks.includes(filters.taskFilter)) {
    return false;
  }
  if (omit !== "costFilter" && !matchesExploreCostFilter(entry, filters.costFilter)) return false;
  if (!matchesExploreSearch(entry, filters.query)) return false;
  return true;
}

type ExploreUrlState = {
  type: ExploreType;
  audience: HeroAudienceFilter;
  view: ExploreView;
  sortMode: ExploreSort;
  taskFilter: TaskCategoryId | "all";
  costFilter: ExploreCostFilter;
  query: string;
};

function parseExploreParams(getParam: (key: string) => string | null): ExploreUrlState {
  const rawType = getParam("type");
  const rawAudience = getParam("audience");
  const rawView = getParam("view");
  const rawSort = getParam("sort");
  const rawTask = getParam("task");
  const rawCost = getParam("cost");
  const rawQuery = getParam("q") ?? "";

  return {
    type: (EXPLORE_TYPES.some((entry) => entry.id === rawType) ? rawType : "all") as ExploreType,
    audience: (isExploreAudience(rawAudience) ? rawAudience : "all") as HeroAudienceFilter,
    view: (isExploreView(rawView) ? rawView : "discover") as ExploreView,
    sortMode: (rawSort === "popular" ? "popular" : "relevance") as ExploreSort,
    taskFilter: (isExploreTask(rawTask) ? rawTask : "all") as TaskCategoryId | "all",
    costFilter: (isExploreCostFilter(rawCost) ? rawCost : "all") as ExploreCostFilter,
    query: rawQuery.trim(),
  };
}

function buildExploreSearchString(state: ExploreUrlState): string {
  const next = new URLSearchParams();
  if (state.type !== "all") next.set("type", state.type);
  if (state.view !== "discover") next.set("view", state.view);
  if (state.sortMode === "popular") next.set("sort", "popular");
  if (state.audience !== "all") next.set("audience", state.audience);
  if (state.taskFilter !== "all") next.set("task", state.taskFilter);
  if (state.costFilter !== "all") next.set("cost", state.costFilter);
  const trimmedQuery = state.query.trim();
  if (trimmedQuery) next.set("q", trimmedQuery);
  return next.toString();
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
  const routeSearchKey = useSearchParams().toString();
  const initialUrlState = parseExploreParams((key) => getRouteSearchParam(initialSearchParams, key));
  const [type, setType] = useState<ExploreType>(initialUrlState.type);
  const [audience, setAudience] = useState<HeroAudienceFilter>(initialUrlState.audience);
  const [view, setView] = useState<ExploreView>(initialUrlState.view);
  const [sortMode, setSortMode] = useState<ExploreSort>(initialUrlState.sortMode);
  const [taskFilter, setTaskFilter] = useState<TaskCategoryId | "all">(initialUrlState.taskFilter);
  const [costFilter, setCostFilter] = useState<ExploreCostFilter>(initialUrlState.costFilter);
  const [query, setQuery] = useState(initialUrlState.query);
  const [visibleCount, setVisibleCount] = useState(24);
  const [isInterestEditorOpen, setIsInterestEditorOpen] = useState(false);
  const [interestDraft, setInterestDraft] = useState<RadarInterestId[]>([]);
  const [compareUrls, setCompareUrls] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [compareStatus, setCompareStatus] = useState("");
  const [syncedRouteKey, setSyncedRouteKey] = useState(routeSearchKey);
  const searchInputRef = useRef<HTMLInputElement>(null);

  if (syncedRouteKey !== routeSearchKey) {
    setSyncedRouteKey(routeSearchKey);
    const routeParams = new URLSearchParams(routeSearchKey);
    const next = parseExploreParams((key) => routeParams.get(key));
    const isSelfWrite = routeSearchKey === buildExploreSearchString({
      type, audience, view, sortMode, taskFilter, costFilter, query,
    });
    setType((prev) => (prev === next.type ? prev : next.type));
    setAudience((prev) => (prev === next.audience ? prev : next.audience));
    setView((prev) => (prev === next.view ? prev : next.view));
    setSortMode((prev) => (prev === next.sortMode ? prev : next.sortMode));
    setTaskFilter((prev) => (prev === next.taskFilter ? prev : next.taskFilter));
    setCostFilter((prev) => (prev === next.costFilter ? prev : next.costFilter));
    // Preserve trailing whitespace while a user is typing a multi-word query;
    // own URL writes trim the query without replacing the input value.
    if (!isSelfWrite) setQuery((prev) => (prev === next.query ? prev : next.query));
  }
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
    resetInterests,
    markNewItemsReviewed,
  } = usePersonalRadar(
    radarReport?.items ?? [],
    toolsReport?.items ?? [],
    catalogModels,
  );

  useEffect(() => {
    const search = buildExploreSearchString({ type, audience, view, sortMode, taskFilter, costFilter, query });
    const target = `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (target === current) return;
    window.history.replaceState(null, "", target);
  }, [audience, costFilter, query, sortMode, taskFilter, type, view]);


  const effectiveInterests = useMemo<RadarInterestId[]>(
    () => resolveEffectiveInterests({
      preferencesSet: profile.preferencesSet,
      savedInterests: profile.interests,
    }),
    [profile.interests, profile.preferencesSet],
  );
  const activeInterestLabels = useMemo(
    () => effectiveInterests.map((id) =>
      RADAR_INTERESTS.find((interest) => interest.id === id)?.label ?? id
    ),
    [effectiveInterests],
  );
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
  const exploreFilters = useMemo<ExploreFilterState>(
    () => ({ type, audience, taskFilter, costFilter, query }),
    [audience, costFilter, query, taskFilter, type],
  );
  const typeFacetEntries = useMemo(
    () => viewEntries.filter((entry) => entryMatchesExploreFilters(entry, exploreFilters, "type")),
    [exploreFilters, viewEntries],
  );
  const audienceFacetEntries = useMemo(
    () => viewEntries.filter((entry) => entryMatchesExploreFilters(entry, exploreFilters, "audience")),
    [exploreFilters, viewEntries],
  );
  const taskFacetEntries = useMemo(
    () => viewEntries.filter((entry) => entryMatchesExploreFilters(entry, exploreFilters, "taskFilter")),
    [exploreFilters, viewEntries],
  );
  const costFacetEntries = useMemo(
    () => viewEntries.filter((entry) => entryMatchesExploreFilters(entry, exploreFilters, "costFilter")),
    [exploreFilters, viewEntries],
  );
  const typeCounts = useMemo(
    () => new Map<ExploreType, number>(EXPLORE_TYPES.map((entry) => [
      entry.id,
      entry.id === "all"
        ? typeFacetEntries.length
        : typeFacetEntries.filter((item) => item.kinds.includes(entry.id as Exclude<ExploreType, "all">)).length,
    ])),
    [typeFacetEntries],
  );
  const audienceCounts = useMemo(
    () => new Map<HeroAudienceFilter, number>(EXPLORE_AUDIENCES.map((entry) => [
      entry.id,
      entry.id === "all"
        ? audienceFacetEntries.length
        : audienceFacetEntries.filter((item) => entryMatchesAudience(item, entry.id)).length,
    ])),
    [audienceFacetEntries],
  );
  const globalAudienceCounts = useMemo(
    () => new Map<HeroAudienceFilter, number>(EXPLORE_AUDIENCES.map((entry) => [
      entry.id,
      entry.id === "all"
        ? allEntries.length
        : allEntries.filter((item) => entryMatchesAudience(item, entry.id)).length,
    ])),
    [allEntries],
  );
  const audienceOptions = useMemo(
    () => EXPLORE_AUDIENCES.filter((entry) =>
      entry.id === "all" ||
      entry.id === audience ||
      (globalAudienceCounts.get(entry.id) ?? 0) > 0,
    ),
    [audience, globalAudienceCounts],
  );
  const taskCounts = useMemo(() => {
    const counts = new Map<TaskCategoryId | "all", number>([["all", taskFacetEntries.length]]);
    for (const task of TASK_DEFINITIONS) {
      counts.set(task.id, taskFacetEntries.filter((entry) => entry.tasks.includes(task.id)).length);
    }
    return counts;
  }, [taskFacetEntries]);
  const costCounts = useMemo(
    () => new Map<ExploreCostFilter, number>(EXPLORE_COST_FILTERS.map((option) => [
      option.id,
      option.id === "all"
        ? costFacetEntries.length
        : costFacetEntries.filter((entry) => matchesExploreCostFilter(entry, option.id)).length,
    ])),
    [costFacetEntries],
  );
  const viewCounts = useMemo<Record<ExploreView, number>>(
    () => ({
      discover: allEntries.filter((entry) => entryMatchesExploreFilters(entry, exploreFilters)).length,
      "for-you": forYouEntries.filter((entry) => entryMatchesExploreFilters(entry, exploreFilters)).length,
      new: newEntries.filter((entry) => entryMatchesExploreFilters(entry, exploreFilters)).length,
    }),
    [allEntries, exploreFilters, forYouEntries, newEntries],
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

  const filteredEntries = useMemo(
    () => viewEntries.filter((entry) => entryMatchesExploreFilters(entry, exploreFilters)),
    [exploreFilters, viewEntries],
  );

  const rankedEntries = useMemo(() => {
    if (sortMode !== "popular") {
      const ordered = query.trim()
        ? sortExploreEntriesByRelevance(filteredEntries, query)
        : filteredEntries;
      return ordered.slice(0, visibleCount).map((entry) => ({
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
  }, [filteredEntries, query, sortMode, type, visibleCount]);

  // Debounced search event: one per settled query, with its result count.
  const lastTrackedSearchRef = useRef<string | null>(null);
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2 || lastTrackedSearchRef.current === term) return;
    const timer = window.setTimeout(() => {
      lastTrackedSearchRef.current = term;
      trackEvent("search", { search_term: term, result_count: filteredEntries.length });
    }, 800);
    return () => window.clearTimeout(timer);
    // filteredEntries read at fire time via closure of the settled render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);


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
    trackEvent("filter_applied", { facet: "view", value: nextView });
    setView(nextView);
    setVisibleCount(24);
    setIsInterestEditorOpen(false);
  }

  function changeSort(nextSort: ExploreSort) {
    trackEvent("filter_applied", { facet: "sort", value: nextSort });
    setSortMode(nextSort);
    setVisibleCount(24);
  }

  function toggleCompared(item: RadarItem) {
    const title = item.title;
    const isCompared = compareUrls.includes(item.url);
    if (isCompared || compareUrls.length < MAX_COMPARE_ITEMS) {
      trackEvent(isCompared ? "compare_remove" : "compare_add", {
        slug: getProjectSlug(item.title),
        compare_count: compareUrls.length + (isCompared ? -1 : 1),
      });
    }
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
            <span className={styles.kicker}><Sparkles size={14} aria-hidden="true" /> Discovery index</span>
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
            <ShareButton
              title="Search the Radar — AI Apps, Repos & Models — AI Tech Radar"
              text="Search source-checked AI apps, open-source repositories, and models on AI Tech Radar."
            />
          </div>
        </header>

        <section className={styles.viewBar} aria-label="Personal discovery views">
          <div className={styles.viewFilters} role="group" aria-label="Choose discovery view">
            {EXPLORE_VIEWS.map((entry) => {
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
                  <span>{isReady || !requiresPersonalization ? viewCounts[entry.id] : "—"}</span>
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
          </div>
        </section>

        {view === "for-you" && (
          <div className={styles.forYouBar}>
            <div className={styles.forYouSummary}>
              <p className={styles.topicSummary}>
                <span className={styles.topicSummaryLabel}>
                  {profile.preferencesSet ? "Your topics:" : "Starter topics:"}
                </span>
                <span>{activeInterestLabels.join(" · ")}</span>
              </p>
              <p className={styles.viewNote}>
                Matches topic keywords against project descriptions, categories, and tags. This is not a quality rating.
              </p>
            </div>
            <button
              type="button"
              className={styles.personalizeButton}
              disabled={!isReady}
              aria-expanded={isInterestEditorOpen}
              onClick={() => {
                setInterestDraft(effectiveInterests);
                setIsInterestEditorOpen((open) => !open);
              }}
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              {profile.preferencesSet ? `Edit topics (${profile.interests.length})` : "Choose topics"}
            </button>
          </div>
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
              setInterestDraft(effectiveInterests);
              setIsInterestEditorOpen(false);
            }}
            onReset={() => {
              resetInterests();
              setInterestDraft([...DEFAULT_FOR_YOU_INTERESTS]);
              changeView("for-you");
            }}
            onSave={() => {
              saveInterests(interestDraft);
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
                <span className="sr-only">Search apps, repositories, and models</span>
                <input
                  ref={searchInputRef}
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
                {EXPLORE_TYPES.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={type === entry.id}
                    className={type === entry.id ? styles.activeFilter : undefined}
                    onClick={() => {
                      trackEvent("filter_applied", { facet: "type", value: entry.id });
                      setType(entry.id);
                      setVisibleCount(24);
                    }}
                  >
                    {entry.label}<span>{typeCounts.get(entry.id) ?? 0}</span>
                  </button>
                ))}
              </div>
              <label className={styles.audienceSelectWrap}>
                <span className={styles.audienceLabel}>Audience</span>
                <select
                  aria-label="Filter by audience"
                  value={audience}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (isExploreAudience(next)) {
                      trackEvent("filter_applied", { facet: "audience", value: next });
                      setAudience(next);
                      setVisibleCount(24);
                    }
                  }}
                >
                  {audienceOptions.map((entry) => (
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
                      trackEvent("filter_applied", { facet: "task", value: next });
                      setTaskFilter(next);
                      setVisibleCount(24);
                    }
                  }}
                >
                  <option value="all">All tasks ({taskCounts.get("all") ?? 0})</option>
                  {TASK_DEFINITIONS.map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.label} ({taskCounts.get(task.id) ?? 0})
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
                      trackEvent("filter_applied", { facet: "cost", value: next });
                      setCostFilter(next);
                      setVisibleCount(24);
                    }
                  }}
                >
                  {EXPLORE_COST_FILTERS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label} ({costCounts.get(option.id) ?? 0})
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
                  searchInputRef.current?.focus();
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
                      label: `+${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(entry.growthPercent)}% usage`,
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
                        headingLevel={2}
                        stackAtTablet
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
                  Show {Math.min(24, filteredEntries.length - visibleCount)} more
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
                        : "Try a different search, audience, or content type — or use Clear filters above."}
                </p>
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

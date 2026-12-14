"use client";

import {
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ProjectComparison } from "@/components/compare/project-comparison";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { SiteHeader } from "@/components/layout/site-header";
import {
  ROLE_DEFAULT_INTERESTS,
  matchesRadarInterests,
  resolveEffectiveInterests,
  usePersonalRadar,
  type RadarInterestId,
} from "@/hooks/use-personal-radar";
import { getCategoryTone } from "@/lib/category-theme";
import { isGeneralHnDiscussion } from "@/lib/community-pulse";
import { collapsePossibleDuplicates } from "@/lib/duplicate-review";
import { formatDisplayDate, stripDecorativeEmoji } from "@/lib/format";
import { RISING_MAX_STARS, risingVelocityScore } from "@/lib/front-page";
import { canonicalGithubUrl, getObservedGrowthPercent, getObservedStarChange } from "@/lib/trends";
import { isSafeWebUrl } from "@/lib/personal-radar-updates";
import { buildCatalogEntities, catalogEntityToSavedModel } from "@/lib/entities";
import { parseWatchlistTarget } from "@/lib/watchlist-checker";
import {
  AGENT_CATEGORY,
  AGENT_SUBCATEGORIES,
  AI_SECURITY_CATEGORY,
  CORE_CATEGORIES,
  SECURITY_CATEGORY,
  getItemCategories,
  isAiSecurityItem,
  matchesAgentSubcategory,
  matchesAudience,
  matchesCategory,
} from "@/lib/radar-categories";
import type {
  AudienceFilter,
  DiscoveredTool,
  RadarItem,
  RadarReport,
  SavedModel,
  ToolDiscoveryReport,
} from "@/types/radar";
import { CompareTray } from "./compare-tray";
import {
  AUDIENCE_OPTIONS,
  MAX_COMPARE_ITEMS,
  PAGE_SIZE,
  PERSONAL_VIEWS,
  SHORT_CATEGORY_NAMES,
  getDashboardEmptyState,
  isAudienceFilter,
  isPersonalView,
  isSortOption,
  searchableText,
  sortValue,
  type LayoutMode,
  type PersonalView,
  type SortOption,
  type WatchlistCategory,
} from "./dashboard-constants";
import { DashboardControls } from "./dashboard-controls";
import { DashboardWorkspaceNav } from "./dashboard-workspace-nav";
import { InterestEditor } from "./interest-editor";
import { SavedUpdatesPanel } from "./saved-updates-panel";
import { getRouteSearchParam, type RouteSearchParams } from "@/lib/route-search-params";
import { useDashboardState } from "./use-dashboard-state";
import { useDashboardUrlSync } from "./use-dashboard-url-sync";
import { DiscoverView, ForYouView, NewItemsView, SavedView } from "./views";

interface RadarDashboardProps {
  initialReport: RadarReport | null;
  initialToolsReport?: ToolDiscoveryReport | null;
  initialSearchParams?: RouteSearchParams;
  isWatchlistRoute: boolean;
}

export function RadarDashboard({
  initialReport,
  initialToolsReport = null,
  initialSearchParams = {},
  isWatchlistRoute,
}: RadarDashboardProps) {
  const searchParams = initialSearchParams;
  const initialAudience = getRouteSearchParam(searchParams, "audience");
  const initialView = getRouteSearchParam(searchParams, "view");
  const initialSort = getRouteSearchParam(searchParams, "sort");
  const initialLayout = getRouteSearchParam(searchParams, "layout");
  const initialAgent = getRouteSearchParam(searchParams, "agent") ?? "all";
  const initialSource = getRouteSearchParam(searchParams, "source");

  const resolvedInitialCategory =
    initialSource && initialSource !== "all" && initialSource !== SECURITY_CATEGORY
      ? initialSource
      : initialAgent !== "all"
        ? AGENT_CATEGORY
        : "all";

  const initialSetup = getRouteSearchParam(searchParams, "setup") === "1";
  const resolvedAudience = isAudienceFilter(initialAudience) ? initialAudience : "all";
  const initialWatchlistCategory = getRouteSearchParam(searchParams, "watchlist");
  const resolvedWatchlistCategory: WatchlistCategory =
    isWatchlistRoute && (initialWatchlistCategory === "repositories" || initialWatchlistCategory === "apps" || initialWatchlistCategory === "models")
      ? initialWatchlistCategory
      : "all";
  const resolvedInitialView: PersonalView =
    isWatchlistRoute
      ? "saved"
      : initialView === "updates"
        ? "saved"
        : isPersonalView(initialView)
          ? initialView
          : initialSetup
            ? "for-you"
            : "discover";

  const [audience, setAudience] = useState<AudienceFilter>(resolvedAudience);
  const [personalView, setPersonalView] = useState<PersonalView>(resolvedInitialView);
  const [layout, setLayout] = useState<LayoutMode>(initialLayout === "list" ? "list" : "card");
  const [query, setQuery] = useState(getRouteSearchParam(searchParams, "q") ?? "");
  const [watchlistQuery, setWatchlistQuery] = useState("");
  const [watchlistCategory, setWatchlistCategory] = useState<WatchlistCategory>(resolvedWatchlistCategory);
  const [watchlistError, setWatchlistError] = useState<string | null>(null);
  const [isAddingCustomTarget, setIsAddingCustomTarget] = useState(false);
  const [isCheckingWatchlist, setIsCheckingWatchlist] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [category, setCategory] = useState(resolvedInitialCategory);
  const [agentType, setAgentType] = useState(initialAgent);
  const [sort, setSort] = useState<SortOption>(
    isSortOption(initialSort) ? initialSort : "signal",
  );
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [isInterestEditorOpen, setIsInterestEditorOpen] = useState(initialSetup);
  const [interestDraft, setInterestDraft] = useState<RadarInterestId[]>(
    initialSetup ? ROLE_DEFAULT_INTERESTS[resolvedAudience] : [],
  );
  const [confirmClearNew, setConfirmClearNew] = useState(false);
  const [confirmClearUpdates, setConfirmClearUpdates] = useState(false);
  const [compareUrls, setCompareUrls] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");
  const compareSectionRef = useRef<HTMLDivElement | null>(null);

  const catalogModels = useMemo(
    () => buildCatalogEntities({
      modelTrends: initialReport?.trends?.model_trends?.models ?? [],
      openRouterTrends: initialReport?.trends?.openrouter_trends,
    })
      .filter((entry) => entry.kinds.includes("models"))
      .map(catalogEntityToSavedModel)
      .filter((model): model is SavedModel => Boolean(model)),
    [initialReport],
  );

  const {
    profile,
    isReady,
    previousVisitAt,
    saveInterests,
    toggleSaved,
    toggleSavedTool,
    toggleSavedModel,
    updateSavedItemDetails,
    updateSavedToolDetails,
    updateModelDetails,
    applyLiveCheckResults,
    importWatchlistSnapshot,
    markNewItemsReviewed,
    markSavedUpdateReviewed,
  } = usePersonalRadar(
    initialReport?.items ?? [],
    initialToolsReport?.items ?? [],
    catalogModels,
  );

  // Use the new state management hook
  const {
    items,
    tools,
    toolsByUrl,
    viewItems,
    filteredItems,
    visibleItems,
    groupedItems,
    filteredSavedTools,
    compareItems,
    forYouItems,
    visibleSavedUpdates,
    quickTrackSuggestions,
    alreadyTrackedMatch,
    customWatchTarget,
    hasActiveFilters,
    activeCategoryLabel,
    trendByUrl,
  } = useDashboardState({
    initialReport,
    initialToolsReport,
    isWatchlistRoute,
    profile,
    models: catalogModels,
    audience,
    personalView,
    category,
    agentType,
    sort,
    query,
    watchlistCategory,
    visibleLimit,
    effectiveInterests: useMemo(
      () =>
        resolveEffectiveInterests({
          preferencesSet: profile.preferencesSet,
          savedInterests: profile.interests,
          audience,
        }),
      [audience, profile.interests, profile.preferencesSet]
    ),
  });

  // Use the URL sync hook
  useDashboardUrlSync({
    initialSearchParams,
    isWatchlistRoute,
    audience,
    setAudience,
    personalView,
    setPersonalView,
    category,
    setCategory,
    agentType,
    setAgentType,
    sort,
    setSort,
    layout,
    setLayout,
    query,
    setQuery,
    watchlistCategory,
    setWatchlistCategory,
    visibleLimit,
    setVisibleLimit,
    PAGE_SIZE,
  });

  // Derived values
  const projectItems = filteredItems;
  const selectedAudience = AUDIENCE_OPTIONS.find((option) => option.id === audience) ?? AUDIENCE_OPTIONS[0];
  const coreCategoriesWithCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (!item.agent_ecosystem) {
        const cat = item.category ?? "Other discoveries";
        counts.set(cat, (counts.get(cat) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .filter(([_, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, label: name, count }));
  }, [items]);

  const agentCount = useMemo(
    () => items.filter((item) => item.agent_ecosystem).length,
    [items]
  );
  const agentSubcategoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (item.agent_ecosystem && item.agent_type) {
        counts.set(item.agent_type, (counts.get(item.agent_type) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, label: name, count }));
  }, [items]);

  const isAgentExpanded = useMemo(
    () => category === AGENT_CATEGORY || agentType !== "all",
    [category, agentType]
  );

  // Watchlist handlers
  async function handleTrackCustomTarget() {
    const raw = watchlistQuery.trim();
    if (!raw || isAddingCustomTarget) return;
    setWatchlistError(null);
    setIsAddingCustomTarget(true);
    try {
      const response = await fetch("/api/watchlist/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: raw }),
      });
      const payload = (await response.json()) as {
        error?: string;
        results?: Array<{
          ok: boolean;
          item?: RadarItem;
          tool?: DiscoveredTool;
          error?: string;
        }>;
      };
      if (!response.ok || !payload.results?.[0]) {
        setWatchlistError(payload.error ?? "Unable to check this target right now.");
        return;
      }
      const entry = payload.results[0];
      if (!entry.ok || (!entry.item && !entry.tool)) {
        setWatchlistError(entry.error ?? "Could not resolve this repository or app URL.");
        return;
      }
      applyLiveCheckResults([entry], { addNew: true });
      setWatchlistQuery("");
      setLiveStatus(
        `Added ${entry.item ? stripDecorativeEmoji(entry.item.title) || entry.item.title : entry.tool?.name} to your watchlist.`
      );
    } catch {
      setWatchlistError("Network error. Please try again.");
    } finally {
      setIsAddingCustomTarget(false);
    }
  }

  async function handleRefreshWatchlist() {
    setIsCheckingWatchlist(true);
    try {
      const targets: Array<{ type: "repo"; url: string } | { type: "tool"; url: string }> = [];
      for (const item of profile.savedItems) targets.push({ type: "repo", url: item.url });
      for (const tool of profile.savedTools) targets.push({ type: "tool", url: tool.url });
      if (targets.length === 0) return;

      const results: Array<{ ok: boolean; item?: RadarItem; tool?: DiscoveredTool; error?: string }> = [];
      const concurrency = 4;
      for (let i = 0; i < targets.length; i += concurrency) {
        const batch = targets.slice(i, i + concurrency);
        const batchResults = await Promise.all(
          batch.map(async (target) => {
            const response = await fetch("/api/watchlist/check", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ target: target.url }),
            });
            const payload = (await response.json()) as {
              error?: string;
              results?: Array<{
                ok: boolean;
                item?: RadarItem;
                tool?: DiscoveredTool;
                error?: string;
              }>;
            };
            return payload.results?.[0] ?? { ok: false, error: payload.error ?? "Unknown error" };
          })
        );
        results.push(...batchResults);
      }
      applyLiveCheckResults(results, { addNew: false });
      setLiveStatus(`Refreshed ${results.filter((r) => r.ok).length} of ${results.length} tracked items.`);
    } catch {
      setLiveStatus("Failed to refresh watchlist. Please try again.");
    } finally {
      setIsCheckingWatchlist(false);
    }
  }

  function handleExportWatchlist() {
    const snapshot = {
      savedItems: profile.savedItems,
      savedTools: profile.savedTools,
      savedModels: profile.savedModels,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ai-tech-radar-watchlist-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportWatchlistFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const rawJson = e.target?.result;
        if (typeof rawJson !== "string") throw new Error("Invalid JSON file.");
        importWatchlistSnapshot(rawJson);
        setLiveStatus("Watchlist imported successfully.");
      } catch {
        setLiveStatus("Invalid JSON file.");
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  // View actions
  function selectAudience(nextAudience: AudienceFilter) {
    setAudience(nextAudience);
    setVisibleLimit(PAGE_SIZE);
    const nextAudienceItems = viewItems.filter((item) => matchesAudience(item, nextAudience));
    if (category !== "all" && !nextAudienceItems.some((item) => matchesCategory(item, category))) {
      setCategory("all");
      setAgentType("all");
    } else if (agentType !== "all" && !nextAudienceItems.some((item) => matchesAgentSubcategory(item, agentType))) {
      setAgentType("all");
    }
  }

  function resetFilters() {
    setQuery("");
    setCategory("all");
    setAgentType("all");
    setSort("signal");
    setVisibleLimit(PAGE_SIZE);
  }

  function changePersonalView(view: PersonalView) {
    setPersonalView(view);
    setConfirmClearNew(false);
    setConfirmClearUpdates(false);
    resetFilters();
  }

  function toggleCompare(item: RadarItem) {
    const title = stripDecorativeEmoji(item.title) || item.title;
    setCompareUrls((current) => {
      if (current.includes(item.url)) {
        const next = current.filter((url) => url !== item.url);
        if (next.length < 2) setIsCompareOpen(false);
        setLiveStatus(`Removed ${title} from comparison.`);
        return next;
      }
      if (current.length >= MAX_COMPARE_ITEMS) {
        setLiveStatus(`Maximum ${MAX_COMPARE_ITEMS} projects can be compared at once.`);
        return current;
      }
      setLiveStatus(`Added ${title} to comparison (${current.length + 1} selected).`);
      return [...current, item.url];
    });
  }

  function removeComparedUrl(url: string) {
    setCompareUrls((current) => {
      const next = current.filter((entry) => entry !== url);
      if (next.length < 2) setIsCompareOpen(false);
      return next;
    });
  }

  function clearCompared() {
    setCompareUrls([]);
    setIsCompareOpen(false);
    setLiveStatus("Cleared comparison selection.");
  }

  function openComparison() {
    if (compareItems.length < 2) return;
    setIsCompareOpen(true);
    window.setTimeout(() => {
      compareSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 30);
  }

  // Empty state
  const emptyState = useMemo(
    () => getDashboardEmptyState(personalView, personalView === "for-you" && profile.interests.length > 0),
    [personalView, profile.interests]
  );

  // Show/hide logic
  const showSavedRepositories =
    personalView !== "saved" || (watchlistCategory !== "apps" && watchlistCategory !== "models");
  const remainingCount = projectItems.length - visibleItems.length;

  return (
    <main className="dashboard-root" role="main">
      <SiteHeader
        variant="dashboard"
        activePage={isWatchlistRoute ? "watchlist" : "explore"}
      />

      <DashboardWorkspaceNav
        watchlistOnly={isWatchlistRoute}
        personalView={personalView}
        watchlistCategory={watchlistCategory}
        watchlistCounts={{
          all: profile.savedItems.length + profile.savedTools.length + profile.savedModels.length,
          repositories: profile.savedItems.length,
          apps: profile.savedTools.length,
          models: profile.savedModels.length,
        }}
        onChangeWatchlistCategory={setWatchlistCategory}
        viewCounts={{
          discover: items.length,
          "for-you": forYouItems.length,
          new: profile.newItems.length,
          saved: profile.savedItems.length + profile.savedTools.length + profile.savedModels.length,
        }}
        updatesCount={visibleSavedUpdates.length}
        isReady={isReady}
        tabRefs={useRef<(HTMLButtonElement | null)[]>([])}
        onChangePersonalView={changePersonalView}
        onTabKeyDown={() => {}}
        totalCategoryCount={coreCategoriesWithCounts.reduce((sum, c) => sum + c.count, 0) + agentCount}
        category={category}
        agentType={agentType}
        coreCategoriesWithCounts={coreCategoriesWithCounts}
        agentCount={agentCount}
        agentSubcategoryCounts={agentSubcategoryCounts}
        isAgentExpanded={isAgentExpanded}
        onSelectCategory={(nextCategory) => {
          setCategory(nextCategory);
          setAgentType("all");
          setVisibleLimit(PAGE_SIZE);
        }}
        onSelectAgentSubcategory={(sub) => {
          setCategory(AGENT_CATEGORY);
          setAgentType(sub);
          setVisibleLimit(PAGE_SIZE);
        }}
        preferencesSet={profile.preferencesSet}
        interestsCount={profile.interests.length}
        isInterestEditorOpen={isInterestEditorOpen}
        onToggleInterestEditor={() => {
          setInterestDraft(
            profile.preferencesSet
              ? profile.interests
              : ROLE_DEFAULT_INTERESTS[audience],
          );
          setIsInterestEditorOpen((open) => !open);
        }}
      />

      {isReady && isInterestEditorOpen && (
        <InterestEditor
          interestDraft={interestDraft}
          onToggleInterest={(id) =>
            setInterestDraft((current) =>
              current.includes(id) ? current.filter((interest) => interest !== id) : [...current, id],
            )
          }
          onCancel={() => {
            setInterestDraft(profile.interests);
            setIsInterestEditorOpen(false);
          }}
          onReset={() => {
            setInterestDraft([]);
            saveInterests([]);
            setPersonalView("for-you");
            setIsInterestEditorOpen(false);
            setLiveStatus("Cleared personal interest filter.");
          }}
          onSave={() => {
            saveInterests(interestDraft);
            setPersonalView("for-you");
            setIsInterestEditorOpen(false);
            resetFilters();
            setLiveStatus(`Saved ${interestDraft.length} radar interests.`);
          }}
        />
      )}

      <div className="sr-only" aria-live="polite">
        {liveStatus}
      </div>

      {isCompareOpen && compareItems.length >= 2 && (
        <div ref={compareSectionRef}>
          <ProjectComparison
            items={compareItems}
            scoreMax={initialReport?.score_max ?? 65}
            trends={initialReport?.trends}
            onRemove={removeComparedUrl}
            onClear={clearCompared}
            onClose={() => setIsCompareOpen(false)}
          />
        </div>
      )}

      <section
        className="workspace-section"
        id="discoveries"
        role={isWatchlistRoute ? undefined : "tabpanel"}
        aria-labelledby={isWatchlistRoute ? undefined : `tab-${personalView}`}
      >
        {personalView === "discover" && (
          <DiscoverView
            groupedItems={groupedItems}
            visibleItems={visibleItems}
            visibleLimit={visibleLimit}
            setVisibleLimit={setVisibleLimit}
            filteredItemsCount={filteredItems.length}
            projectItemsCount={projectItems.length}
            trendByUrl={trendByUrl}
            initialReport={initialReport}
            onOpenComparison={openComparison}
            isCompareOpen={isCompareOpen}
            compareItems={compareItems}
            compareUrls={compareUrls}
            layout={layout}
            audience={audience}
            sort={sort}
            hasActiveFilters={hasActiveFilters}
            activeCategoryLabel={activeCategoryLabel}
            toolsByUrl={toolsByUrl}
            profile={profile}
            onToggleSaved={toggleSaved}
            onToggleCompare={toggleCompare}
          />
        )}

        {personalView === "for-you" && (
          <ForYouView
            forYouItems={forYouItems}
            visibleLimit={visibleLimit}
            setVisibleLimit={setVisibleLimit}
            trendByUrl={trendByUrl}
            initialReport={initialReport}
            onOpenComparison={openComparison}
            isCompareOpen={isCompareOpen}
            compareItems={compareItems}
            compareUrls={compareUrls}
            layout={layout}
            audience={audience}
            sort={sort}
            toolsByUrl={toolsByUrl}
            profile={profile}
            onToggleSaved={toggleSaved}
            onToggleCompare={toggleCompare}
          />
        )}

        {personalView === "new" && (
          <NewItemsView
            newItems={profile.newItems}
            visibleLimit={visibleLimit}
            setVisibleLimit={setVisibleLimit}
            trendByUrl={trendByUrl}
            initialReport={initialReport}
            onOpenComparison={openComparison}
            isCompareOpen={isCompareOpen}
            compareItems={compareItems}
            compareUrls={compareUrls}
            layout={layout}
            audience={audience}
            sort={sort}
            confirmClearNew={confirmClearNew}
            setConfirmClearNew={setConfirmClearNew}
            onMarkNewItemsReviewed={markNewItemsReviewed}
            liveStatus={liveStatus}
            setLiveStatus={setLiveStatus}
            toolsByUrl={toolsByUrl}
            profile={profile}
            onToggleSaved={toggleSaved}
            onToggleCompare={toggleCompare}
          />
        )}

        {personalView === "saved" && (
          <SavedView
            savedItems={profile.savedItems}
            savedTools={profile.savedTools}
            filteredSavedTools={filteredSavedTools}
            visibleSavedUpdates={visibleSavedUpdates}
            watchlistCategory={watchlistCategory}
            setWatchlistCategory={setWatchlistCategory}
            watchlistQuery={watchlistQuery}
            setWatchlistQuery={setWatchlistQuery}
            quickTrackSuggestions={quickTrackSuggestions}
            alreadyTrackedMatch={alreadyTrackedMatch}
            customWatchTarget={customWatchTarget}
            isAddingCustomTarget={isAddingCustomTarget}
            setIsAddingCustomTarget={setIsAddingCustomTarget}
            watchlistError={watchlistError}
            setWatchlistError={setWatchlistError}
            onTrackCustomTarget={handleTrackCustomTarget}
            trendByUrl={trendByUrl}
            initialReport={initialReport}
            onOpenComparison={openComparison}
            isCompareOpen={isCompareOpen}
            compareItems={compareItems}
            compareUrls={compareUrls}
            layout={layout}
            audience={audience}
            sort={sort}
            hasActiveFilters={hasActiveFilters}
            onToggleSaved={toggleSaved}
            onToggleSavedTool={toggleSavedTool}
            savedModels={profile.savedModels}
            onToggleSavedModel={toggleSavedModel}
            onUpdateSavedItemDetails={updateSavedItemDetails}
            onUpdateSavedToolDetails={updateSavedToolDetails}
            onUpdateSavedModelDetails={updateModelDetails}
            profile={profile}
            applyLiveCheckResults={applyLiveCheckResults}
            isReady={isReady}
            isCheckingWatchlist={isCheckingWatchlist}
            setIsCheckingWatchlist={setIsCheckingWatchlist}
            handleRefreshWatchlist={handleRefreshWatchlist}
            handleExportWatchlist={handleExportWatchlist}
            handleImportWatchlistFile={handleImportWatchlistFile}
            importInputRef={importInputRef}
            onToggleCompare={toggleCompare}
            liveStatus={liveStatus}
            setLiveStatus={setLiveStatus}
            markSavedUpdateReviewed={markSavedUpdateReviewed}
          />
        )}

        {personalView === "for-you" && forYouItems.length === 0 && !profile.preferencesSet && (
          <div className="personal-empty-prompt">
            <Sparkles size={18} aria-hidden="true" />
            <div>
              <strong>Tell us what you want to follow.</strong>
              <p>Pick a role above or choose topics (including AI agents, Marketing, Design, Papers, or AI Security) to build your custom feed.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setInterestDraft(ROLE_DEFAULT_INTERESTS[audience]);
                setIsInterestEditorOpen(true);
              }}
            >
              Choose topics
            </button>
          </div>
        )}

        {personalView === "for-you" && !profile.preferencesSet && forYouItems.length > 0 && (
          <div className="new-items-review-bar">
            <span>
              <Sparkles size={15} aria-hidden="true" /> Suggested feed for <strong>{selectedAudience.shortLabel}</strong> ({forYouItems.length} default topics).
            </span>
            <button
              type="button"
              onClick={() => {
                setInterestDraft(resolveEffectiveInterests({
                  preferencesSet: false,
                  savedInterests: profile.interests,
                  audience,
                }));
                setIsInterestEditorOpen(true);
              }}
            >
              Customize topics
            </button>
          </div>
        )}

        {!showSavedRepositories ? null : personalView === "for-you" && forYouItems.length === 0 ? null : !initialReport &&
          personalView !== "saved" ? (
          <div className="dashboard-empty">
            <Search size={22} aria-hidden="true" />
            <h3>The latest collection is unavailable.</h3>
            <p>Please try again later, or view the public source repository.</p>
            <a href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">
              Open source repository <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        ) : filteredItems.length === 0 &&
          ((personalView === "new" && profile.newItems.length === 0) ||
            (personalView === "saved" && profile.savedItems.length === 0 && profile.savedTools.length === 0)) ? null : filteredItems.length === 0 ? (
          <div className="dashboard-empty">
            <Search size={22} aria-hidden="true" />
            <h3>{emptyState.title}</h3>
            <p>{emptyState.description}</p>
            <button
              type="button"
              onClick={() => {
                if (personalView === "for-you") setIsInterestEditorOpen(true);
                else if (hasActiveFilters) resetFilters();
                else changePersonalView("discover");
              }}
            >
              {hasActiveFilters && personalView === "discover"
                ? "Clear active filters"
                : emptyState.action}
            </button>
          </div>
        ) : null}

        {personalView !== "saved" && (
          <section className="score-explanation" aria-label="About radar signal scoring">
            <div>
              <h2>Radar signal: a sorting hint, not a quality rating.</h2>
              <p>
                GitHub scores combine recent activity, stars, forks, and repository metadata to order the feed. They do not measure safety or production readiness.
              </p>
            </div>
            <div className="score-breakdown">
              <span><b>25</b> Activity</span>
              <span><b>20</b> Stars</span>
              <span><b>10</b> Forks</span>
              <span><b>10</b> Details</span>
              <small>Max {initialReport?.score_max ?? 65} before penalties</small>
            </div>
          </section>
        )}
      </section>

      {compareItems.length > 0 && !isCompareOpen && (
        <CompareTray
          items={compareItems}
          onRemove={removeComparedUrl}
          onClear={clearCompared}
          onOpenComparison={openComparison}
        />
      )}

      <footer className="dashboard-footer">
        <span>AI Tech Radar — {personalView === "saved" ? "Watchlist" : "Open-Source Radar"}</span>
        <div className="marketing-footer-links">
          <a href="mailto:cosmicsoul1998@gmail.com">
            <Mail size={13} aria-hidden="true" /> cosmicsoul1998@gmail.com
          </a>
          <Link href="/methodology">
            How the radar works <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </footer>
    </main>
  );
}

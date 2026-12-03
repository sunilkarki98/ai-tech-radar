"use client";

import {
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  Search,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ProjectComparison } from "@/components/compare/project-comparison";
import { CommunityPulse } from "@/components/dashboard/community-pulse";
import { DiscoveryCard } from "@/components/discoveries/discovery-card";
import { SiteHeader } from "@/components/layout/site-header";
import { TrendingCarousel } from "@/components/ui/trending-carousel";
import {
  matchesRadarInterests,
  usePersonalRadar,
  type RadarInterestId,
} from "@/hooks/use-personal-radar";
import { getCategoryTone } from "@/lib/category-theme";
import { isGeneralHnDiscussion, splitRadarFeed } from "@/lib/community-pulse";
import { collapsePossibleDuplicates } from "@/lib/duplicate-review";
import { formatDisplayDate, stripDecorativeEmoji } from "@/lib/format";
import { mapReposToCarouselItems, selectFrontPageHighlights } from "@/lib/front-page";
import { canonicalGithubUrl, getObservedStarChange } from "@/lib/trends";
import {
  AGENT_CATEGORY,
  AGENT_SUBCATEGORIES,
  CORE_CATEGORIES,
  SECURITY_CATEGORY,
  getItemCategories,
  matchesAgentSubcategory,
  matchesAudience,
  matchesCategory,
} from "@/lib/radar-categories";
import type { AudienceFilter, RadarItem, RadarReport } from "@/types/radar";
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
} from "./dashboard-constants";
import { DashboardControls } from "./dashboard-controls";
import { DashboardSidebar } from "./dashboard-sidebar";
import { InterestEditor } from "./interest-editor";
import { SavedUpdatesPanel } from "./saved-updates-panel";

interface RadarDashboardProps {
  initialReport: RadarReport | null;
}

export function RadarDashboard({ initialReport }: RadarDashboardProps) {
  const searchParams = useSearchParams();
  const initialAudience = searchParams.get("audience");
  const initialView = searchParams.get("view");
  const initialSort = searchParams.get("sort");
  const initialLayout = searchParams.get("layout");
  const initialAgent = searchParams.get("agent") ?? "all";
  const initialSource = searchParams.get("source");

  const resolvedInitialCategory =
    initialSource && initialSource !== "all" && initialSource !== SECURITY_CATEGORY
      ? initialSource
      : initialAgent !== "all"
        ? AGENT_CATEGORY
        : "all";

  const [audience, setAudience] = useState<AudienceFilter>(
    isAudienceFilter(initialAudience) ? initialAudience : "all",
  );
  const [personalView, setPersonalView] = useState<PersonalView>(
    isPersonalView(initialView) ? initialView : "discover",
  );
  const [layout, setLayout] = useState<LayoutMode>(initialLayout === "list" ? "list" : "card");
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [category, setCategory] = useState(resolvedInitialCategory);
  const [agentType, setAgentType] = useState(initialAgent);
  const [sort, setSort] = useState<SortOption>(
    isSortOption(initialSort) ? initialSort : "signal",
  );
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [isInterestEditorOpen, setIsInterestEditorOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [interestDraft, setInterestDraft] = useState<RadarInterestId[]>([]);
  const [confirmClearNew, setConfirmClearNew] = useState(false);
  const [confirmClearUpdates, setConfirmClearUpdates] = useState(false);
  const [compareUrls, setCompareUrls] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const compareSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (audience !== "all") params.set("audience", audience);
    if (personalView !== "discover") params.set("view", personalView);
    if (layout !== "card") params.set("layout", layout);
    if (query.trim()) params.set("q", query.trim());
    if (category !== "all") params.set("source", category);
    if (agentType !== "all") params.set("agent", agentType);
    if (sort !== "signal") params.set("sort", sort);

    const qs = params.toString();
    const targetUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", targetUrl);
  }, [audience, personalView, layout, query, category, agentType, sort]);

  const items = useMemo(() => initialReport?.items ?? [], [initialReport]);
  const {
    profile,
    isReady,
    previousVisitAt,
    saveInterests,
    toggleSaved,
    markNewItemsReviewed,
    markSavedUpdateReviewed,
    markSavedUpdatesReviewed,
  } = usePersonalRadar(items);

  const itemsByUrl = useMemo(() => {
    const map = new Map<string, RadarItem>();
    for (const item of profile.savedItems) map.set(item.url, item);
    for (const item of items) map.set(item.url, item);
    return map;
  }, [items, profile.savedItems]);

  const compareItems = useMemo(
    () =>
      compareUrls
        .map((url) => itemsByUrl.get(url))
        .filter((item): item is RadarItem => Boolean(item)),
    [compareUrls, itemsByUrl],
  );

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

  const forYouItems = useMemo(() => {
    if (profile.interests.length === 0) return [];
    return items.filter((item) => matchesRadarInterests(item, profile.interests));
  }, [items, profile.interests]);

  const viewItems = useMemo(() => {
    if (personalView === "for-you") return forYouItems;
    if (personalView === "new") return profile.newItems;
    if (personalView === "updates") return [];
    if (personalView === "saved") return profile.savedItems;
    return items;
  }, [forYouItems, items, personalView, profile.newItems, profile.savedItems]);

  const audienceItems = useMemo(
    () => viewItems.filter((item) => matchesAudience(item, audience)),
    [viewItems, audience],
  );

  const coreCategoriesWithCounts = useMemo(() => {
    const extraCategories = new Set<string>();
    for (const item of audienceItems) {
      for (const cat of getItemCategories(item)) {
        if (
          cat !== AGENT_CATEGORY &&
          cat !== SECURITY_CATEGORY &&
          cat !== "Recently active watchlist" &&
          !(CORE_CATEGORIES as readonly string[]).includes(cat)
        ) {
          extraCategories.add(cat);
        }
      }
    }
    return [...CORE_CATEGORIES, ...[...extraCategories].sort()]
      .map((name) => ({
        name,
        label: SHORT_CATEGORY_NAMES[name] ?? name,
        count: audienceItems.filter((item) => matchesCategory(item, name)).length,
      }))
      .filter((entry) => entry.count > 0);
  }, [audienceItems]);

  const agentCount = useMemo(
    () => audienceItems.filter((item) => matchesCategory(item, AGENT_CATEGORY)).length,
    [audienceItems],
  );

  const agentSubcategoryCounts = useMemo(
    () =>
      AGENT_SUBCATEGORIES.map((sub) => ({
        name: sub,
        label: sub.replace("Agent ", "").replace(" & integrations", ""),
        count: audienceItems.filter((item) => matchesAgentSubcategory(item, sub)).length,
      })).filter((entry) => entry.count > 0),
    [audienceItems],
  );

  const trendDeltaByUrl = useMemo(() => {
    const map = new Map<string, number>();
    for (const project of initialReport?.trends?.projects ?? []) {
      const key = canonicalGithubUrl(project.url);
      if (!key) continue;
      const change = getObservedStarChange(project);
      if (change && change.delta > 0) map.set(key, change.delta);
    }
    return map;
  }, [initialReport]);

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const sortedItems = audienceItems
      .filter((item) => {
        const matchesCat = matchesCategory(item, category);
        const matchesAgent = agentType === "all" || matchesAgentSubcategory(item, agentType);
        const matchesQ = !normalizedQuery || searchableText(item).includes(normalizedQuery);
        return matchesCat && matchesAgent && matchesQ;
      })
      .sort((a, b) => {
        if (sort === "name") return a.title.localeCompare(b.title);
        if (sort === "rising") {
          const deltaA = trendDeltaByUrl.get(canonicalGithubUrl(a.url) ?? "") ?? -1;
          const deltaB = trendDeltaByUrl.get(canonicalGithubUrl(b.url) ?? "") ?? -1;
          if (deltaB !== deltaA) return deltaB - deltaA;
        }
        return sortValue(b, sort, audience) - sortValue(a, sort, audience);
      });
    return normalizedQuery ? sortedItems : collapsePossibleDuplicates(sortedItems);
  }, [audienceItems, audience, category, agentType, query, sort, trendDeltaByUrl]);

  const { projectItems, discussionPulse } = useMemo(() => {
    if (personalView !== "discover") {
      return { projectItems: filteredItems, discussionPulse: [] as RadarItem[] };
    }
    const split = splitRadarFeed(filteredItems);
    return {
      projectItems: split.projectItems,
      discussionPulse: category === "Hacker News discussions" ? split.discussionPulse : [],
    };
  }, [category, filteredItems, personalView]);

  const visibleItems = useMemo(
    () => projectItems.slice(0, visibleLimit),
    [projectItems, visibleLimit],
  );

  const groupedItems = useMemo(() => {
    if (agentType !== "all") return visibleItems.length > 0 ? [[agentType, visibleItems] as [string, RadarItem[]]] : [];
    if (category !== "all" && category !== AGENT_CATEGORY) {
      return visibleItems.length > 0 ? [[category, visibleItems] as [string, RadarItem[]]] : [];
    }

    const groups = new Map<string, RadarItem[]>();
    for (const item of visibleItems) {
      const key =
        category === AGENT_CATEGORY || item.agent_ecosystem
          ? item.agent_type || "Agent ecosystem"
          : item.category || "Other discoveries";
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    return [...groups.entries()];
  }, [visibleItems, category, agentType]);

  const selectedAudience = AUDIENCE_OPTIONS.find((option) => option.id === audience) ?? AUDIENCE_OPTIONS[0];
  const hasActiveFilters =
    Boolean(query.trim()) ||
    category !== "all" ||
    agentType !== "all" ||
    sort !== "signal";

  const activeCategoryLabel =
    agentType !== "all"
      ? agentType
      : category === "all"
        ? "All categories"
        : SHORT_CATEGORY_NAMES[category] ?? category;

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

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % PERSONAL_VIEWS.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + PERSONAL_VIEWS.length) % PERSONAL_VIEWS.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = PERSONAL_VIEWS.length - 1;
    const nextView = PERSONAL_VIEWS[nextIndex];
    if (nextView) {
      changePersonalView(nextView.id);
      tabRefs.current[nextIndex]?.focus();
    }
  }

  const emptyState = getDashboardEmptyState(personalView, profile.interests.length > 0);
  const formattedCollectionDate = formatDisplayDate(initialReport?.date) ?? "Unavailable";
  const remainingCount = Math.max(0, projectItems.length - visibleItems.length);
  const formattedLastVisit = formatDisplayDate(previousVisitAt);
  const isAgentExpanded = category === AGENT_CATEGORY || agentType !== "all";

  return (
    <main className="dashboard-shell" id="main-content">
      <SiteHeader variant="dashboard" />

      <div className="workspace-layout">
        <DashboardSidebar
          activeCategoryLabel={activeCategoryLabel}
          isMobileSidebarOpen={isMobileSidebarOpen}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen((open) => !open)}
          personalView={personalView}
          viewCounts={{
            discover: items.length,
            "for-you": forYouItems.length,
            new: profile.newItems.length,
            updates: profile.savedProjectUpdates.length,
            saved: profile.savedItems.length,
          }}
          isReady={isReady}
          tabRefs={tabRefs}
          onChangePersonalView={changePersonalView}
          onTabKeyDown={handleTabKeyDown}
          totalCategoryCount={audienceItems.length}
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
            setInterestDraft(profile.interests);
            setIsInterestEditorOpen((open) => !open);
          }}
        />

        <div className="workspace-main">
          <section className="workspace-topbar">
            <div className="workspace-topbar-title">
              <h1>Open-Source Radar</h1>
              <p className="workspace-freshness" aria-live="polite">
                <CheckCircle2 size={14} aria-hidden="true" />
                <span>
                  Collected {formattedCollectionDate}
                  {initialReport
                    ? initialReport.sources_unavailable.length === 0
                      ? " — All sources responded"
                      : ` — ${initialReport.sources_unavailable.length} source(s) unavailable`
                    : " — Report could not be loaded"}
                  {formattedLastVisit ? ` · Last visit ${formattedLastVisit}` : ""}
                </span>
              </p>
            </div>

            {personalView !== "updates" && (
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
                      onClick={() => selectAudience(option.id)}
                    >
                      <Icon size={14} aria-hidden="true" />
                      <span>{option.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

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
                setPersonalView("discover");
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
            role="tabpanel"
            aria-labelledby={`tab-${personalView}`}
          >
            {personalView === "new" && profile.newItems.length > 0 && (
              <div className="new-items-review-bar">
                <span>
                  <Sparkles size={15} aria-hidden="true" /> {profile.newItems.length} discoveries added since your previous visit.
                </span>
                {confirmClearNew ? (
                  <div className="confirm-inline-actions">
                    <button
                      type="button"
                      onClick={() => {
                        const count = profile.newItems.length;
                        markNewItemsReviewed();
                        setConfirmClearNew(false);
                        setLiveStatus(`Marked ${count} new items as reviewed.`);
                      }}
                    >
                      Confirm mark all reviewed
                    </button>
                    <button type="button" onClick={() => setConfirmClearNew(false)}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmClearNew(true)}>
                    Mark all reviewed <Check size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {personalView === "updates" && (
              <SavedUpdatesPanel
                updates={profile.savedProjectUpdates}
                confirmClearUpdates={confirmClearUpdates}
                onConfirmClearChange={setConfirmClearUpdates}
                onMarkAllReviewed={() => {
                  const count = profile.savedProjectUpdates.length;
                  markSavedUpdatesReviewed();
                  setConfirmClearUpdates(false);
                  setLiveStatus(`Cleared ${count} saved project updates.`);
                }}
                onDismissUpdate={markSavedUpdateReviewed}
                onViewWatchlist={() => changePersonalView("saved")}
              />
            )}

            {personalView === "for-you" && profile.interests.length === 0 && (
              <div className="personal-empty-prompt">
                <Sparkles size={18} aria-hidden="true" />
                <div>
                  <strong>Choose topics for your For you feed.</strong>
                  <p>Pick interests like AI agents, local LLMs, or RAG &amp; search to populate this view.</p>
                </div>
                <button type="button" onClick={() => setIsInterestEditorOpen(true)}>
                  Choose interests
                </button>
              </div>
            )}

            {personalView === "saved" && profile.savedItems.length === 0 && (
              <div className="personal-empty-prompt">
                <Bookmark size={18} aria-hidden="true" />
                <div>
                  <strong>Your shortlist is empty.</strong>
                  <p>Click Save on any project to keep a shortlist in this browser.</p>
                </div>
                <button type="button" onClick={() => changePersonalView("discover")}>
                  Open-Source Radar
                </button>
              </div>
            )}

            {personalView === "new" && profile.newItems.length === 0 && (
              <div className="personal-empty-prompt">
                <CheckCircle2 size={18} aria-hidden="true" />
                <div>
                  <strong>All caught up.</strong>
                  <p>Newly discovered projects will appear here after the next collection.</p>
                </div>
                <button type="button" onClick={() => changePersonalView("discover")}>
                  Browse all discoveries
                </button>
              </div>
            )}

            {personalView !== "updates" && !(personalView === "for-you" && profile.interests.length === 0) && (
              <DashboardControls
                query={query}
                onQueryChange={(value) => {
                  setQuery(value);
                  setVisibleLimit(PAGE_SIZE);
                }}
                sort={sort}
                onSortChange={(value) => {
                  setSort(value);
                  setVisibleLimit(PAGE_SIZE);
                }}
                layout={layout}
                onLayoutChange={setLayout}
                audience={audience}
                audienceLabel={selectedAudience.label}
                audienceDescription={selectedAudience.description}
                visibleCount={visibleItems.length}
                filteredCount={projectItems.length}
                category={category}
                activeCategoryLabel={activeCategoryLabel}
                hasActiveFilters={hasActiveFilters}
                onResetFilters={resetFilters}
              />
            )}

            {personalView === "updates" ||
            (personalView === "for-you" && profile.interests.length === 0) ? null : !initialReport &&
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
                (personalView === "saved" && profile.savedItems.length === 0)) ? null : filteredItems.length === 0 ? (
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
            ) : (
              <>
                {personalView === "discover" &&
                  audience === "all" &&
                  category === "all" &&
                  agentType === "all" &&
                  !query.trim() &&
                  initialReport && (
                    <TrendingCarousel
                      compact
                      kicker="New & trending"
                      title="Rising open-source AI projects"
                      subtitle="New, emerging, and breakout GitHub repositories showing active momentum."
                      items={mapReposToCarouselItems(
                        selectFrontPageHighlights(initialReport, null, 8).trendingRepos,
                      )}
                    />
                  )}
                {discussionPulse.length > 0 && <CommunityPulse items={discussionPulse} />}
                <div className="discovery-groups">
                  {groupedItems.map(([groupName, groupItems]) => (
                    <section className="discovery-group" key={groupName} data-tone={getCategoryTone(groupName)}>
                      <div className="discovery-group-heading">
                        <span className="group-dot" aria-hidden="true" />
                        <h3>{groupName}</h3>
                        <span className="group-count">
                          {groupItems.length} {groupItems.length === 1 ? "item" : "items"}
                        </span>
                      </div>
                      <div className={layout === "list" ? "discovery-list" : "discovery-grid"}>
                        {groupItems.map((item) => {
                          const isCompared = compareUrls.includes(item.url);
                          const isGeneralDiscussion = isGeneralHnDiscussion(item);
                          const ghKey = canonicalGithubUrl(item.url);
                          const trendDelta = ghKey ? (trendDeltaByUrl.get(ghKey) ?? null) : null;
                          return (
                            <DiscoveryCard
                              audience={audience}
                              item={item}
                              key={item.url}
                              layout={layout}
                              scoreMax={initialReport?.score_max ?? 65}
                              trendDelta={trendDelta}
                              isSaved={profile.savedItems.some((saved) => saved.url === item.url)}
                              onToggleSaved={() => toggleSaved(item)}
                              isCompared={isCompared}
                              onToggleCompare={isGeneralDiscussion ? undefined : () => toggleCompare(item)}
                              compareDisabled={compareUrls.length >= MAX_COMPARE_ITEMS && !isCompared}
                            />
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>

                {remainingCount > 0 && (
                  <div className="discovery-pagination">
                    <span>
                      Showing {visibleItems.length} of {projectItems.length} discoveries
                    </span>
                    <div className="discovery-pagination-actions">
                      <button
                        type="button"
                        className="button-secondary"
                        onClick={() => setVisibleLimit((current) => current + PAGE_SIZE)}
                      >
                        Show {Math.min(PAGE_SIZE, remainingCount)} more
                      </button>
                      <button
                        type="button"
                        className="pagination-show-all"
                        onClick={() => setVisibleLimit(projectItems.length)}
                      >
                        Show all ({projectItems.length})
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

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
        </div>
      </div>

      {compareItems.length > 0 && !isCompareOpen && (
        <CompareTray
          items={compareItems}
          onRemove={removeComparedUrl}
          onClear={clearCompared}
          onOpenComparison={openComparison}
        />
      )}

      <footer className="dashboard-footer">
        <span>AI Tech Radar — Open-Source Radar</span>
        <Link href="/">
          About AI Tech Radar <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
      </footer>
    </main>
  );
}

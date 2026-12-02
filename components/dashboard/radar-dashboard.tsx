"use client";

import {
  ArrowDownUp,
  ArrowUpRight,
  BellRing,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  Code2,
  Compass,
  Filter,
  LayoutGrid,
  Lightbulb,
  List,
  Search,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { DiscoveryCard } from "@/components/discoveries/discovery-card";
import { SiteHeader } from "@/components/layout/site-header";
import {
  matchesRadarInterests,
  RADAR_INTERESTS,
  usePersonalRadar,
  type RadarInterestId,
} from "@/hooks/use-personal-radar";
import { getCategoryTone } from "@/lib/category-theme";
import { collapsePossibleDuplicates } from "@/lib/duplicate-review";
import { formatDisplayDate, stripDecorativeEmoji } from "@/lib/format";
import {
  AGENT_CATEGORY,
  AGENT_SUBCATEGORIES,
  CORE_CATEGORIES,
  SECURITY_CATEGORY,
  SECURITY_SUBCATEGORIES,
  audienceSignalValue,
  getItemCategories,
  matchesAgentSubcategory,
  matchesAudience,
  matchesCategory,
  matchesSecuritySubcategory,
} from "@/lib/radar-categories";
import type { AudienceFilter, RadarItem, RadarReport } from "@/types/radar";

interface RadarDashboardProps {
  initialReport: RadarReport | null;
}

const PAGE_SIZE = 24;

const audienceOptions: {
  id: AudienceFilter;
  label: string;
  shortLabel: string;
  description: string;
  icon: typeof Code2;
}[] = [
  {
    id: "all",
    label: "All discoveries",
    shortLabel: "All",
    description: "Unfiltered view across every source.",
    icon: Compass,
  },
  {
    id: "developers",
    label: "For developers",
    shortLabel: "Developers",
    description: "Language, license, and release readiness.",
    icon: Code2,
  },
  {
    id: "founders",
    label: "For startup founders",
    shortLabel: "Founders",
    description: "Capabilities and problem spaces to validate.",
    icon: Lightbulb,
  },
  {
    id: "creators",
    label: "For technology creators",
    shortLabel: "Creators",
    description: "Research angles, threads, and live demos.",
    icon: Video,
  },
];

type SortOption = "signal" | "recent" | "engagement" | "name";
type PersonalView = "discover" | "for-you" | "new" | "updates" | "saved";
type LayoutMode = "card" | "list";
type MaintenanceFilter = "all" | "Recently active" | "Low recent activity" | "Stale (1y+)" | "Unknown" | "Archived";

const MAINTENANCE_FILTERS: Exclude<MaintenanceFilter, "all">[] = [
  "Recently active",
  "Low recent activity",
  "Stale (1y+)",
  "Archived",
  "Unknown",
];

const personalViews: {
  id: PersonalView;
  label: string;
  icon: typeof Compass;
}[] = [
  { id: "discover", label: "Discover", icon: Compass },
  { id: "for-you", label: "For you", icon: Sparkles },
  { id: "new", label: "New", icon: Clock3 },
  { id: "updates", label: "Updates", icon: BellRing },
  { id: "saved", label: "Saved", icon: Bookmark },
];

const SHORT_CATEGORY_NAMES: Record<string, string> = {
  "Emerging AI projects (1–500 stars)": "Emerging (1–500 stars)",
  "Established AI projects": "Established",
  "Recently active projects": "Recently active",
  "Hacker News discussions": "HN discussions",
  "Hugging Face AI demos": "HF AI demos",
};

function isAudienceFilter(value: string | null): value is AudienceFilter {
  return value === "all" || value === "developers" || value === "founders" || value === "creators";
}

function isPersonalView(value: string | null): value is PersonalView {
  return (
    value === "discover" ||
    value === "for-you" ||
    value === "new" ||
    value === "updates" ||
    value === "saved"
  );
}

function isMaintenanceFilter(value: string | null): value is MaintenanceFilter {
  return value === "all" || MAINTENANCE_FILTERS.includes(value as Exclude<MaintenanceFilter, "all">);
}

function isSortOption(value: string | null): value is SortOption {
  return value === "signal" || value === "recent" || value === "engagement" || value === "name";
}

function sortValue(item: RadarItem, sort: SortOption, audience: AudienceFilter) {
  if (sort === "recent") {
    return Date.parse(item.updated ?? item.pushed_at ?? item.published_at ?? "") || 0;
  }
  if (sort === "engagement") return item.stars ?? item.points ?? item.likes ?? 0;
  return audienceSignalValue(item, audience);
}

function searchableText(item: RadarItem) {
  return [
    item.title,
    item.description,
    item.readme_summary,
    item.category,
    ...(item.categories ?? []),
    item.agent_type,
    ...(item.agent_types ?? []),
    item.security_type,
    ...(item.security_types ?? []),
    item.language,
    item.license,
    ...(item.topics ?? []),
    ...(item.tags ?? []),
    ...(item.audience_evidence?.developers ?? []),
    ...(item.audience_evidence?.founders ?? []),
    ...(item.audience_evidence?.creators ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function RadarDashboard({ initialReport }: RadarDashboardProps) {
  const searchParams = useSearchParams();
  const initialAudience = searchParams.get("audience");
  const initialView = searchParams.get("view");
  const initialSort = searchParams.get("sort");
  const initialLayout = searchParams.get("layout");
  const initialAgent = searchParams.get("agent") ?? "all";
  const initialSecurity = searchParams.get("security") ?? "all";
  const initialMaintenance = searchParams.get("maintenance");
  const initialSource = searchParams.get("source");

  const resolvedInitialCategory =
    initialSource && initialSource !== "all"
      ? initialSource
      : initialAgent !== "all"
        ? AGENT_CATEGORY
        : initialSecurity !== "all" || (initialMaintenance && initialMaintenance !== "all")
          ? SECURITY_CATEGORY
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
  const [securityType, setSecurityType] = useState(initialSecurity);
  const [maintenanceStatus, setMaintenanceStatus] = useState<MaintenanceFilter>(
    isMaintenanceFilter(initialMaintenance) ? initialMaintenance : "all",
  );
  const [sort, setSort] = useState<SortOption>(
    isSortOption(initialSort) ? initialSort : "signal",
  );
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [isInterestEditorOpen, setIsInterestEditorOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [interestDraft, setInterestDraft] = useState<RadarInterestId[]>([]);
  const [confirmClearNew, setConfirmClearNew] = useState(false);
  const [confirmClearUpdates, setConfirmClearUpdates] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (audience !== "all") params.set("audience", audience);
    if (personalView !== "discover") params.set("view", personalView);
    if (layout !== "card") params.set("layout", layout);
    if (query.trim()) params.set("q", query.trim());
    if (category !== "all") params.set("source", category);
    if (agentType !== "all") params.set("agent", agentType);
    if (securityType !== "all") params.set("security", securityType);
    if (maintenanceStatus !== "all") params.set("maintenance", maintenanceStatus);
    if (sort !== "signal") params.set("sort", sort);

    const qs = params.toString();
    const targetUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", targetUrl);
  }, [audience, personalView, layout, query, category, agentType, securityType, maintenanceStatus, sort]);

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

  // Only populate "For you" once the user has chosen at least one interest.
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
    const ordered = [...CORE_CATEGORIES, ...[...extraCategories].sort()];
    return ordered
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
  const securityCount = useMemo(
    () => audienceItems.filter((item) => matchesCategory(item, SECURITY_CATEGORY)).length,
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

  const securitySubcategoryCounts = useMemo(
    () =>
      SECURITY_SUBCATEGORIES.map((sub) => ({
        name: sub,
        label: sub,
        count: audienceItems.filter((item) => matchesSecuritySubcategory(item, sub)).length,
      })).filter((entry) => entry.count > 0),
    [audienceItems],
  );

  const maintenanceFilterCounts = useMemo(() => {
    const securityItems = audienceItems.filter(
      (item) => item.security_ecosystem || matchesCategory(item, SECURITY_CATEGORY),
    );
    return MAINTENANCE_FILTERS.map((status) => ({
      status,
      count: securityItems.filter((item) => (item.maintenance_status ?? "Unknown") === status).length,
    })).filter((entry) => entry.count > 0);
  }, [audienceItems]);

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const sortedItems = audienceItems
      .filter((item) => {
        const matchesCat = matchesCategory(item, category);
        const matchesAgent =
          agentType === "all" || matchesAgentSubcategory(item, agentType);
        const matchesSec =
          securityType === "all" || matchesSecuritySubcategory(item, securityType);
        const matchesMaintenance =
          maintenanceStatus === "all" ||
          (item.maintenance_status ?? "Unknown") === maintenanceStatus;
        const matchesQ = !normalizedQuery || searchableText(item).includes(normalizedQuery);
        return matchesCat && matchesAgent && matchesSec && matchesMaintenance && matchesQ;
      })
      .sort((a, b) => {
        if (sort === "name") return a.title.localeCompare(b.title);
        return sortValue(b, sort, audience) - sortValue(a, sort, audience);
      });
    return normalizedQuery ? sortedItems : collapsePossibleDuplicates(sortedItems);
  }, [audienceItems, audience, category, agentType, securityType, maintenanceStatus, query, sort]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleLimit),
    [filteredItems, visibleLimit],
  );

  const groupedItems = useMemo(() => {
    // When filtering by a specific subcategory or non-ecosystem category, keep results under that chosen heading.
    if (agentType !== "all") {
      return visibleItems.length > 0 ? [[agentType, visibleItems] as [string, RadarItem[]]] : [];
    }
    if (securityType !== "all") {
      return visibleItems.length > 0 ? [[securityType, visibleItems] as [string, RadarItem[]]] : [];
    }
    if (category !== "all" && category !== AGENT_CATEGORY && category !== SECURITY_CATEGORY) {
      return visibleItems.length > 0 ? [[category, visibleItems] as [string, RadarItem[]]] : [];
    }

    const groups = new Map<string, RadarItem[]>();
    for (const item of visibleItems) {
      const key =
        category === SECURITY_CATEGORY || item.security_ecosystem
          ? item.security_type || "Security tools"
          : category === AGENT_CATEGORY || item.agent_ecosystem
            ? item.agent_type || "Agent ecosystem"
            : item.category || "Other discoveries";
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    return [...groups.entries()];
  }, [visibleItems, category, agentType, securityType]);

  const selectedAudience =
    audienceOptions.find((option) => option.id === audience) ?? audienceOptions[0];

  const hasActiveFilters =
    Boolean(query.trim()) ||
    category !== "all" ||
    agentType !== "all" ||
    securityType !== "all" ||
    maintenanceStatus !== "all" ||
    sort !== "signal";

  const activeCategoryLabel =
    agentType !== "all"
      ? agentType
      : securityType !== "all"
        ? securityType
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
      setSecurityType("all");
      setMaintenanceStatus("all");
    } else if (
      agentType !== "all" &&
      !nextAudienceItems.some((item) => matchesAgentSubcategory(item, agentType))
    ) {
      setAgentType("all");
    } else if (
      securityType !== "all" &&
      !nextAudienceItems.some((item) => matchesSecuritySubcategory(item, securityType))
    ) {
      setSecurityType("all");
    }
  }

  function resetFilters() {
    setQuery("");
    setCategory("all");
    setAgentType("all");
    setSecurityType("all");
    setMaintenanceStatus("all");
    setSort("signal");
    setVisibleLimit(PAGE_SIZE);
  }

  function changePersonalView(view: PersonalView) {
    setPersonalView(view);
    setConfirmClearNew(false);
    setConfirmClearUpdates(false);
    resetFilters();
  }

  function selectCategory(nextCategory: string) {
    setCategory(nextCategory);
    setAgentType("all");
    setSecurityType("all");
    setMaintenanceStatus("all");
    setVisibleLimit(PAGE_SIZE);
  }

  function selectAgentSubcategory(sub: string) {
    setCategory(AGENT_CATEGORY);
    setAgentType(sub);
    setSecurityType("all");
    setMaintenanceStatus("all");
    setVisibleLimit(PAGE_SIZE);
  }

  function selectSecuritySubcategory(sub: string) {
    setCategory(SECURITY_CATEGORY);
    setSecurityType(sub);
    setAgentType("all");
    setMaintenanceStatus("all");
    setVisibleLimit(PAGE_SIZE);
  }

  function selectMaintenanceStatus(status: MaintenanceFilter) {
    setCategory(SECURITY_CATEGORY);
    setSecurityType("all");
    setAgentType("all");
    setMaintenanceStatus(status);
    setVisibleLimit(PAGE_SIZE);
  }

  function toggleInterest(id: RadarInterestId) {
    setInterestDraft((current) =>
      current.includes(id) ? current.filter((interest) => interest !== id) : [...current, id],
    );
  }

  function applyInterests() {
    saveInterests(interestDraft);
    setPersonalView("for-you");
    setIsInterestEditorOpen(false);
    resetFilters();
    setLiveStatus(`Saved ${interestDraft.length} radar interests.`);
  }

  function useAllDiscoveries() {
    setInterestDraft([]);
    saveInterests([]);
    setPersonalView("discover");
    setIsInterestEditorOpen(false);
    setLiveStatus("Cleared personal interest filter.");
  }

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % personalViews.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + personalViews.length) % personalViews.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = personalViews.length - 1;

    const nextView = personalViews[nextIndex];
    if (nextView) {
      changePersonalView(nextView.id);
      tabRefs.current[nextIndex]?.focus();
    }
  }

  const emptyState =
    personalView === "new"
      ? {
          title: "No new projects to review.",
          description: "Newly discovered projects will appear here after a future collection.",
          action: "Browse discoveries",
        }
      : personalView === "updates"
        ? {
            title: "No saved-project changes yet.",
            description:
              "When a watched project publishes a new release or has new push activity, it appears here.",
            action: "View saved projects",
          }
        : personalView === "saved"
          ? {
              title: "Your watchlist is empty.",
              description: "Click Save on any project to keep a shortlist in this browser.",
              action: "Explore discoveries",
            }
          : personalView === "for-you" && profile.interests.length > 0
            ? {
                title: "No matches for these interests yet.",
                description: "Try adding another topic or explore the full feed.",
                action: "Edit interests",
              }
            : {
                title: "No matching discoveries.",
                description: "Try another search or clear the active filters.",
                action: "Show all discoveries",
              };

  const formattedCollectionDate = formatDisplayDate(initialReport?.date) ?? "Unavailable";
  const remainingCount = Math.max(0, filteredItems.length - visibleItems.length);
  const formattedLastVisit = formatDisplayDate(previousVisitAt);
  const isAgentExpanded = category === AGENT_CATEGORY || agentType !== "all";
  const isSecurityExpanded = category === SECURITY_CATEGORY || securityType !== "all";

  return (
    <main className="dashboard-shell" id="main-content">
      <SiteHeader variant="dashboard" />

      <div className="workspace-layout">
        <aside className="workspace-sidebar" aria-label="Views and categories">
          <div className="sidebar-mobile-header">
            <button
              type="button"
              className="sidebar-mobile-toggle"
              aria-expanded={isMobileSidebarOpen}
              onClick={() => setIsMobileSidebarOpen((open) => !open)}
            >
              <Filter size={15} aria-hidden="true" />
              <span>Categories: {activeCategoryLabel}</span>
              {isMobileSidebarOpen ? (
                <ChevronDown size={15} aria-hidden="true" />
              ) : (
                <ChevronRight size={15} aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="sidebar-section">
            <span className="sidebar-section-label">Explore</span>
            <nav className="sidebar-nav-list" aria-label="More discovery">
              <Link className="sidebar-item" href="/tools">
                <span className="sidebar-item-label">
                  <Sparkles size={15} aria-hidden="true" />
                  <span>Developer tools</span>
                </span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </nav>
          </div>

          <div className="sidebar-section">
            <span className="sidebar-section-label">Views</span>
            <div className="sidebar-nav-list" role="tablist" aria-label="Personal radar views">
              {personalViews.map((view, index) => {
                const Icon = view.icon;
                const count =
                  view.id === "discover"
                    ? items.length
                    : view.id === "for-you"
                      ? forYouItems.length
                      : view.id === "new"
                        ? profile.newItems.length
                        : view.id === "updates"
                          ? profile.savedProjectUpdates.length
                          : profile.savedItems.length;
                return (
                  <button
                    key={view.id}
                    ref={(el) => {
                      tabRefs.current[index] = el;
                    }}
                    id={`tab-${view.id}`}
                    type="button"
                    role="tab"
                    aria-selected={personalView === view.id}
                    aria-controls="discoveries"
                    tabIndex={personalView === view.id ? 0 : -1}
                    className={`sidebar-item ${personalView === view.id ? "is-active" : ""}`}
                    onClick={() => changePersonalView(view.id)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                    disabled={!isReady}
                  >
                    <span className="sidebar-item-label">
                      <Icon size={15} aria-hidden="true" />
                      <span>{view.label}</span>
                    </span>
                    <span className="sidebar-item-count">{isReady ? count : "—"}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {personalView !== "updates" && (
            <div
              className={`sidebar-section sidebar-categories ${isMobileSidebarOpen ? "is-mobile-open" : ""}`}
            >
              <span className="sidebar-section-label">Categories</span>
              <nav className="sidebar-nav-list" aria-label="Filter by category">
                <button
                  type="button"
                  className={`sidebar-item ${category === "all" && agentType === "all" && securityType === "all" ? "is-active" : ""}`}
                  aria-pressed={category === "all" && agentType === "all" && securityType === "all"}
                  onClick={() => selectCategory("all")}
                >
                  <span className="sidebar-item-label">All categories</span>
                  <span className="sidebar-item-count">{audienceItems.length}</span>
                </button>

                {coreCategoriesWithCounts.map((entry) => {
                  const active = category === entry.name;
                  return (
                    <button
                      key={entry.name}
                      type="button"
                      className={`sidebar-item ${active ? "is-active" : ""}`}
                      aria-pressed={active}
                      onClick={() => selectCategory(active ? "all" : entry.name)}
                    >
                      <span className="sidebar-item-label">
                        <span
                          className="sidebar-tone-dot"
                          data-tone={getCategoryTone(entry.name)}
                          aria-hidden="true"
                        />
                        <span>{entry.label}</span>
                      </span>
                      <span className="sidebar-item-count">{entry.count}</span>
                    </button>
                  );
                })}

                {agentCount > 0 && (
                  <div className="sidebar-tree-group">
                    <button
                      type="button"
                      className={`sidebar-item ${isAgentExpanded && agentType === "all" ? "is-active" : ""}`}
                      aria-expanded={isAgentExpanded}
                      onClick={() => selectCategory(isAgentExpanded ? "all" : AGENT_CATEGORY)}
                    >
                      <span className="sidebar-item-label">
                        <span className="sidebar-tone-dot" data-tone="agent" aria-hidden="true" />
                        <span>AI agent ecosystem</span>
                      </span>
                      <span className="sidebar-item-count">{agentCount}</span>
                    </button>

                    {isAgentExpanded && (
                      <div className="sidebar-sublist" role="group" aria-label="Agent subcategories">
                        {agentSubcategoryCounts.map((sub) => (
                          <button
                            key={sub.name}
                            type="button"
                            className={`sidebar-subitem ${agentType === sub.name ? "is-active" : ""}`}
                            aria-pressed={agentType === sub.name}
                            onClick={() =>
                              selectAgentSubcategory(agentType === sub.name ? "all" : sub.name)
                            }
                          >
                            <span>{sub.label}</span>
                            <span className="sidebar-item-count">{sub.count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {securityCount > 0 && (
                  <div className="sidebar-tree-group">
                    <button
                      type="button"
                      className={`sidebar-item ${isSecurityExpanded && securityType === "all" ? "is-active" : ""}`}
                      aria-expanded={isSecurityExpanded}
                      onClick={() => selectCategory(isSecurityExpanded ? "all" : SECURITY_CATEGORY)}
                    >
                      <span className="sidebar-item-label">
                        <span className="sidebar-tone-dot" data-tone="security" aria-hidden="true" />
                        <span>Security &amp; hacking</span>
                      </span>
                      <span className="sidebar-item-count">{securityCount}</span>
                    </button>

                    {isSecurityExpanded && (
                      <div className="sidebar-sublist" role="group" aria-label="Security subcategories">
                        {securitySubcategoryCounts.map((sub) => (
                          <button
                            key={sub.name}
                            type="button"
                            className={`sidebar-subitem ${securityType === sub.name ? "is-active" : ""}`}
                            aria-pressed={securityType === sub.name}
                            onClick={() =>
                              selectSecuritySubcategory(securityType === sub.name ? "all" : sub.name)
                            }
                          >
                            <span>{sub.label}</span>
                            <span className="sidebar-item-count">{sub.count}</span>
                          </button>
                        ))}
                        <div className="sidebar-section-label">Maintenance</div>
                        <button
                          type="button"
                          className={`sidebar-subitem ${maintenanceStatus === "all" ? "is-active" : ""}`}
                          aria-pressed={maintenanceStatus === "all"}
                          onClick={() => selectMaintenanceStatus("all")}
                        >
                          <span>All maintenance statuses</span>
                          <span className="sidebar-item-count">{securityCount}</span>
                        </button>
                        {maintenanceFilterCounts.map(({ status, count }) => (
                          <button
                            key={status}
                            type="button"
                            className={`sidebar-subitem ${maintenanceStatus === status ? "is-active" : ""}`}
                            aria-pressed={maintenanceStatus === status}
                            onClick={() => selectMaintenanceStatus(maintenanceStatus === status ? "all" : status)}
                          >
                            <span>{status === "Stale (1y+)" ? "Stale" : status}</span>
                            <span className="sidebar-item-count">{count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </nav>
            </div>
          )}

          {isReady && (
            <div className="sidebar-footer">
              <button
                type="button"
                className="edit-interests-button"
                onClick={() => {
                  setInterestDraft(profile.interests);
                  setIsInterestEditorOpen((open) => !open);
                }}
                aria-expanded={isInterestEditorOpen}
              >
                {profile.preferencesSet
                  ? `Personalize (${profile.interests.length})`
                  : "Personalize For you"}
              </button>
            </div>
          )}
        </aside>

        <div className="workspace-main">
          <section className="workspace-topbar">
            <div className="workspace-topbar-title">
              <h1>Discovery workspace</h1>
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
                {audienceOptions.map((option) => {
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
            <fieldset className="interest-editor">
              <legend className="sr-only">Select radar interests</legend>
              <div className="interest-editor-heading">
                <div>
                  <strong>What do you want to keep up with?</strong>
                  <p>Select topics to populate your For you view. Saved locally in this browser.</p>
                </div>
                <span>{interestDraft.length} selected</span>
              </div>
              <div className="interest-options">
                {RADAR_INTERESTS.map((interest) => {
                  const selected = interestDraft.includes(interest.id);
                  return (
                    <label
                      key={interest.id}
                      className={`interest-option ${selected ? "is-selected" : ""}`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={selected}
                        onChange={() => toggleInterest(interest.id)}
                      />
                      <span className="interest-option-check" aria-hidden="true">
                        {selected && <Check size={13} />}
                      </span>
                      <span className="interest-option-copy">
                        <strong>{interest.label}</strong>
                        <small>{interest.description}</small>
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="interest-editor-footer">
                <span>No account required.</span>
                <div>
                  <button
                    type="button"
                    className="interest-skip-button"
                    onClick={() => {
                      setInterestDraft(profile.interests);
                      setIsInterestEditorOpen(false);
                    }}
                  >
                    Cancel
                  </button>
                  <button type="button" className="interest-skip-button" onClick={useAllDiscoveries}>
                    Reset
                  </button>
                  <button
                    type="button"
                    className="interest-save-button"
                    onClick={applyInterests}
                    disabled={interestDraft.length === 0}
                  >
                    Save interests <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </fieldset>
          )}

          <div className="sr-only" aria-live="polite">
            {liveStatus}
          </div>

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
              <section className="saved-updates-panel" aria-label="Saved project updates">
                {profile.savedProjectUpdates.length > 0 ? (
                  <>
                    <div className="saved-updates-toolbar">
                      <span>
                        <BellRing size={15} aria-hidden="true" />
                        {profile.savedProjectUpdates.length} update
                        {profile.savedProjectUpdates.length === 1 ? "" : "s"} in your watchlist
                      </span>
                      {confirmClearUpdates ? (
                        <div className="confirm-inline-actions">
                          <button
                            type="button"
                            onClick={() => {
                              const count = profile.savedProjectUpdates.length;
                              markSavedUpdatesReviewed();
                              setConfirmClearUpdates(false);
                              setLiveStatus(`Cleared ${count} saved project updates.`);
                            }}
                          >
                            Confirm clear updates
                          </button>
                          <button type="button" onClick={() => setConfirmClearUpdates(false)}>
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setConfirmClearUpdates(true)}>
                          Mark all reviewed <Check size={14} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <div className="saved-updates-list">
                      {profile.savedProjectUpdates.map((update) => (
                        <article
                          className="saved-update-card"
                          data-kind={update.kind}
                          key={update.id}
                        >
                          <div className="saved-update-topline">
                            <span className={`saved-update-kind is-${update.kind}`}>
                              {update.kind === "release" ? "New release" : "Push activity"}
                            </span>
                            <time dateTime={update.occurredAt}>
                              {formatDisplayDate(update.occurredAt) ?? update.occurredAt}
                            </time>
                          </div>
                          <h3>
                            <a href={update.item.url} target="_blank" rel="noreferrer">
                              {stripDecorativeEmoji(update.item.title)}{" "}
                              <ArrowUpRight size={14} aria-hidden="true" />
                            </a>
                          </h3>
                          <p>{stripDecorativeEmoji(update.message)}</p>
                          <div className="saved-update-footer">
                            <span>{update.item.category}</span>
                            <div>
                              <a href={update.linkUrl} target="_blank" rel="noreferrer">
                                {update.kind === "release" ? "View release" : "View repository"}
                                <ArrowUpRight size={13} aria-hidden="true" />
                              </a>
                              <button type="button" onClick={() => markSavedUpdateReviewed(update.id)}>
                                Dismiss
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="personal-empty-prompt saved-updates-empty">
                    <CheckCircle2 size={18} aria-hidden="true" />
                    <div>
                      <strong>No changes to your saved projects yet.</strong>
                      <p>Published releases and newer GitHub pushes for saved repositories appear here.</p>
                    </div>
                    <button type="button" onClick={() => changePersonalView("saved")}>
                      View watchlist
                    </button>
                  </div>
                )}
              </section>
            )}

            {personalView === "for-you" && profile.interests.length === 0 && (
              <div className="personal-empty-prompt">
                <Sparkles size={18} aria-hidden="true" />
                <div>
                  <strong>Choose topics for your For you feed.</strong>
                  <p>Pick interests like AI agents, local LLMs, or cybersecurity to populate this view.</p>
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
                  Explore projects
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
              <div className="dashboard-controls-stack">
                <div className="filter-bar">
                  <label className="dashboard-search">
                    <Search size={16} aria-hidden="true" />
                    <input
                      name="q"
                      type="search"
                      autoComplete="off"
                      spellCheck={false}
                      value={query}
                      onChange={(event) => {
                        setQuery(event.target.value);
                        setVisibleLimit(PAGE_SIZE);
                      }}
                      placeholder="Search tools, projects, or topics…"
                      aria-label="Search discoveries"
                    />
                    {query && (
                      <button
                        type="button"
                        aria-label="Clear search"
                        onClick={() => {
                          setQuery("");
                          setVisibleLimit(PAGE_SIZE);
                        }}
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    )}
                  </label>

                  <label className="dashboard-select">
                    <ArrowDownUp size={15} aria-hidden="true" />
                    <select
                      name="sort"
                      aria-label="Sort discoveries"
                      value={sort}
                      onChange={(event) => {
                        setSort(event.target.value as SortOption);
                        setVisibleLimit(PAGE_SIZE);
                      }}
                    >
                      <option value="signal">Sort: Radar signal</option>
                      <option value="recent">Sort: Recently updated</option>
                      <option value="engagement">Sort: Community activity</option>
                      <option value="name">Sort: Name A–Z</option>
                    </select>
                  </label>

                  <div className="layout-toggle" role="group" aria-label="View layout">
                    <button
                      type="button"
                      aria-pressed={layout === "card"}
                      onClick={() => setLayout("card")}
                      title="Card grid"
                    >
                      <LayoutGrid size={15} aria-hidden="true" />
                      <span>Cards</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={layout === "list"}
                      onClick={() => setLayout("list")}
                      title="Compact catch-up list"
                    >
                      <List size={15} aria-hidden="true" />
                      <span>Compact</span>
                    </button>
                  </div>
                </div>

                {isSecurityExpanded && (
                  <p className="security-notice-line">
                    Security &amp; ethical hacking tools are for authorized testing, defense, and research only.
                  </p>
                )}

                <div className="feed-status-bar">
                  <span>
                    {audience !== "all" ? `${selectedAudience.label}: ${selectedAudience.description} ` : ""}
                    Showing <strong>{visibleItems.length}</strong> of{" "}
                    <strong>{filteredItems.length}</strong>{" "}
                    {filteredItems.length === 1 ? "discovery" : "discoveries"}
                    {category !== "all" ? ` in ${activeCategoryLabel}` : ""}.
                  </span>
                  {hasActiveFilters && (
                    <button type="button" onClick={resetFilters}>
                      Clear filters <X size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {personalView === "updates" ||
            (personalView === "for-you" && profile.interests.length === 0) ? null : !initialReport &&
              personalView !== "saved" ? (
              <div className="dashboard-empty">
                <Search size={22} aria-hidden="true" />
                <h3>The latest collection is unavailable.</h3>
                <p>Please try again later, or view the public source repository.</p>
                <a
                  href="https://github.com/sunilkarki98/ai-tech-radar"
                  target="_blank"
                  rel="noreferrer"
                >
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
                <div className="discovery-groups">
                  {groupedItems.map(([groupName, groupItems]) => (
                    <section
                      className="discovery-group"
                      key={groupName}
                      data-tone={getCategoryTone(groupName)}
                    >
                      <div className="discovery-group-heading">
                        <span className="group-dot" aria-hidden="true" />
                        <h3>{groupName}</h3>
                        <span className="group-count">
                          {groupItems.length} {groupItems.length === 1 ? "item" : "items"}
                        </span>
                      </div>
                      <div className={layout === "list" ? "discovery-list" : "discovery-grid"}>
                        {groupItems.map((item) => (
                          <DiscoveryCard
                            audience={audience}
                            item={item}
                            key={item.url}
                            layout={layout}
                            scoreMax={initialReport?.score_max ?? 65}
                            isSaved={profile.savedItems.some((saved) => saved.url === item.url)}
                            onToggleSaved={() => toggleSaved(item)}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>

                {remainingCount > 0 && (
                  <div className="discovery-pagination">
                    <span>
                      Showing {visibleItems.length} of {filteredItems.length} discoveries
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
                        onClick={() => setVisibleLimit(filteredItems.length)}
                      >
                        Show all ({filteredItems.length})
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
              <span>
                <b>25</b> Activity
              </span>
              <span>
                <b>20</b> Stars
              </span>
              <span>
                <b>10</b> Forks
              </span>
              <span>
                <b>10</b> Details
              </span>
              <small>Max {initialReport?.score_max ?? 65} before penalties</small>
            </div>
          </section>
        </div>
      </div>

      <footer className="dashboard-footer">
        <span>AI Tech Radar — Discovery workspace</span>
        <Link href="/">
          About AI Tech Radar <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
      </footer>
    </main>
  );
}

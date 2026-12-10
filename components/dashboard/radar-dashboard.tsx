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
import { DiscoveryCard } from "@/components/discoveries/discovery-card";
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

interface RadarDashboardProps {
  initialReport: RadarReport | null;
  initialToolsReport?: ToolDiscoveryReport | null;
  initialSearchParams?: RouteSearchParams;
  isWatchlistRoute: boolean;
}

function appUrlKey(value: string): string {
  try {
    const url = new URL(value);
    url.hash = "";
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    url.pathname = url.pathname.replace(/\/+$/, "") || "/";
    return url.toString().replace(/\/$/, "");
  } catch {
    return value;
  }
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
    isWatchlistRoute && (initialWatchlistCategory === "repositories" || initialWatchlistCategory === "apps")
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
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const compareSectionRef = useRef<HTMLDivElement | null>(null);
  const urlHydratedRef = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlWatchlist = params.get("watchlist");
    const urlQuery = params.get("q");
    const urlSort = params.get("sort");
    const urlLayout = params.get("layout");
    const timer = window.setTimeout(() => {
      if (isWatchlistRoute && (urlWatchlist === "repositories" || urlWatchlist === "apps")) {
        setWatchlistCategory(urlWatchlist);
      }
      if (urlQuery) setQuery(urlQuery);
      if (isSortOption(urlSort)) setSort(urlSort);
      if (urlLayout === "list" || urlLayout === "card") setLayout(urlLayout);
      urlHydratedRef.current = true;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isWatchlistRoute]);

  useEffect(() => {
    if (!urlHydratedRef.current) return;
    const params = new URLSearchParams();
    if (audience !== "all") params.set("audience", audience);
    if (!isWatchlistRoute && personalView !== "discover") params.set("view", personalView);
    if (layout !== "card") params.set("layout", layout);
    if (query.trim()) params.set("q", query.trim());
    if (category !== "all") params.set("source", category);
    if (agentType !== "all") params.set("agent", agentType);
    if (sort !== "signal") params.set("sort", sort);
    if (isWatchlistRoute && watchlistCategory !== "all") params.set("watchlist", watchlistCategory);

    const qs = params.toString();
    const targetUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", targetUrl);
  }, [audience, personalView, layout, query, category, agentType, sort, isWatchlistRoute, watchlistCategory]);

  const items = useMemo(() => initialReport?.items ?? [], [initialReport]);
  const tools = useMemo(() => initialToolsReport?.items ?? [], [initialToolsReport]);
  const toolsByUrl = useMemo(() => {
    const map = new Map<string, DiscoveredTool>();
    for (const tool of tools) {
      for (const url of [tool.url, ...(tool.source_urls ?? [])]) map.set(appUrlKey(url), tool);
    }
    return map;
  }, [tools]);
  const {
    profile,
    isReady,
    previousVisitAt,
    saveInterests,
    toggleSaved,
    toggleSavedTool,
    applyLiveCheckResults,
    importWatchlistSnapshot,
    markNewItemsReviewed,
    markSavedUpdateReviewed,
  } = usePersonalRadar(items, tools);

  const visibleSavedUpdates = useMemo(
    () =>
      profile.savedProjectUpdates.filter((update) =>
        watchlistCategory === "all" ||
        (watchlistCategory === "apps" ? update.kind === "app_update" : update.kind !== "app_update"),
      ),
    [profile.savedProjectUpdates, watchlistCategory],
  );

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

  const effectiveInterests = useMemo(
    () =>
      resolveEffectiveInterests({
        preferencesSet: profile.preferencesSet,
        savedInterests: profile.interests,
        audience,
      }),
    [audience, profile.interests, profile.preferencesSet],
  );

  const forYouItems = useMemo(() => {
    if (effectiveInterests.length === 0) return [];
    return items.filter((item) => matchesRadarInterests(item, effectiveInterests));
  }, [effectiveInterests, items]);

  const viewItems = useMemo(() => {
    if (personalView === "for-you") return forYouItems;
    if (personalView === "new") return profile.newItems;
    if (personalView === "saved") {
      return watchlistCategory === "apps" ? [] : profile.savedItems;
    }
    return items;
  }, [forYouItems, items, personalView, profile.newItems, profile.savedItems, watchlistCategory]);

  const customWatchTarget = useMemo(
    () => parseWatchlistTarget(watchlistQuery),
    [watchlistQuery],
  );

  const quickTrackSuggestions = useMemo(() => {
    const term = watchlistQuery.trim().toLowerCase();
    if (term.length < 2) return [];
    const savedRepoUrls = new Set(profile.savedItems.map((saved) => saved.url));
    const savedToolUrls = new Set(profile.savedTools.map((saved) => saved.url));
    const matchingRepos = items
      .filter((item) => !savedRepoUrls.has(item.url) && searchableText(item).includes(term))
      .slice(0, 4)
      .map((item) => ({ kind: "repo" as const, item }));
    const matchingTools = tools
      .filter((tool) => {
        if (savedToolUrls.has(tool.url)) return false;
        const text = `${tool.name} ${tool.description} ${tool.categories.join(" ")} ${(tool.signals?.topics ?? []).join(" ")}`.toLowerCase();
        return text.includes(term);
      })
      .slice(0, 4)
      .map((tool) => ({ kind: "tool" as const, tool }));
    return [...matchingRepos, ...matchingTools].slice(0, 6);
  }, [items, profile.savedItems, profile.savedTools, tools, watchlistQuery]);

  const alreadyTrackedMatch = useMemo(() => {
    const term = watchlistQuery.trim().toLowerCase();
    if (term.length < 2) return false;
    return (
      profile.savedItems.some((item) => searchableText(item).includes(term)) ||
      profile.savedTools.some((tool) =>
        `${tool.name} ${tool.description} ${tool.categories.join(" ")}`.toLowerCase().includes(term),
      )
    );
  }, [profile.savedItems, profile.savedTools, watchlistQuery]);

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
      const label = entry.item?.title ?? entry.tool?.name ?? raw;
      setWatchlistQuery("");
      setLiveStatus(`Checked and added ${label} to your watchlist.`);
    } catch {
      setWatchlistError("Network error while checking this target.");
    } finally {
      setIsAddingCustomTarget(false);
    }
  }

  async function handleRefreshWatchlist() {
    if (isCheckingWatchlist) return;
    const targetUrls = [
      ...profile.savedItems.map((item) => item.url),
      ...profile.savedTools.map((tool) => tool.url),
    ];
    if (targetUrls.length === 0) return;

    setWatchlistError(null);
    setIsCheckingWatchlist(true);
    try {
      const validResults: Array<{
        requested?: string;
        canonicalUrl?: string;
        ok: boolean;
        item?: RadarItem;
        tool?: DiscoveredTool;
        error?: string;
      }> = [];
      const failedTargets: string[] = [];

      for (let index = 0; index < targetUrls.length; index += 20) {
        const chunk = targetUrls.slice(index, index + 20);
        const response = await fetch("/api/watchlist/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targets: chunk }),
        });
        const payload = (await response.json()) as {
          error?: string;
          results?: Array<{
            requested?: string;
            canonicalUrl?: string;
            ok: boolean;
            item?: RadarItem;
            tool?: DiscoveredTool;
            error?: string;
          }>;
        };
        if (!response.ok || !Array.isArray(payload.results)) {
          setWatchlistError(payload.error ?? "Live update check failed.");
          return;
        }
        for (const entry of payload.results) {
          if (entry.ok && (entry.item || entry.tool)) {
            validResults.push(entry);
          } else {
            failedTargets.push(
              entry.requested
                ? `${entry.requested}${entry.error ? ` (${entry.error})` : ""}`
                : entry.error ?? "Unknown error",
            );
          }
        }
      }

      const summary = applyLiveCheckResults(validResults);
      if (failedTargets.length > 0) {
        const preview = failedTargets.slice(0, 2).join("; ");
        const suffix = failedTargets.length > 2 ? `; +${failedTargets.length - 2} more` : "";
        setWatchlistError(
          `${failedTargets.length} watched item${failedTargets.length === 1 ? "" : "s"} failed to refresh: ${preview}${suffix}.`,
        );
      }
      setLiveStatus(
        summary.alertsAdded > 0
          ? `Checked ${summary.checked} watched items — ${summary.alertsAdded} new update${summary.alertsAdded === 1 ? "" : "s"} found.`
          : `Checked ${summary.checked} watched item${summary.checked === 1 ? "" : "s"}${failedTargets.length > 0 ? ` (${failedTargets.length} failed)` : " — everything is up to date"}.`,
      );
    } catch {
      setWatchlistError("Network error while checking watched items.");
    } finally {
      setIsCheckingWatchlist(false);
    }
  }

  function handleExportWatchlist() {
    const payload = {
      exportedAt: new Date().toISOString(),
      interests: profile.interests,
      savedItems: profile.savedItems,
      savedTools: profile.savedTools,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = "ai-tech-radar-watchlist.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(href);
    setLiveStatus("Exported watchlist JSON backup.");
  }

  async function handleImportWatchlistFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setWatchlistError(null);
    try {
      const text = await file.text();
      const result = importWatchlistSnapshot(text);
      setLiveStatus(
        `Imported ${result.addedRepos} repo${result.addedRepos === 1 ? "" : "s"} and ${result.addedTools} app${result.addedTools === 1 ? "" : "s"}.`,
      );
    } catch (error) {
      setWatchlistError(
        error instanceof Error ? error.message : "Could not read watchlist JSON file.",
      );
    }
  }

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
          cat !== AI_SECURITY_CATEGORY &&
          cat !== "Recently active watchlist" &&
          !(CORE_CATEGORIES as readonly string[]).includes(cat)
        ) {
          extraCategories.add(cat);
        }
      }
    }
    const base = [...CORE_CATEGORIES, ...[...extraCategories].sort()]
      .map((name) => ({
        name,
        label: SHORT_CATEGORY_NAMES[name] ?? name,
        count: audienceItems.filter((item) => matchesCategory(item, name)).length,
      }))
      .filter((entry) => entry.count > 0);

    const aiSecurityCount = audienceItems.filter((item) => isAiSecurityItem(item)).length;
    if (aiSecurityCount > 0) {
      base.push({
        name: AI_SECURITY_CATEGORY,
        label: SHORT_CATEGORY_NAMES[AI_SECURITY_CATEGORY] ?? AI_SECURITY_CATEGORY,
        count: aiSecurityCount,
      });
    }
    return base;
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

  const trendByUrl = useMemo(() => {
    const map = new Map<string, { delta: number; growthPercent: number | null }>();
    for (const project of initialReport?.trends?.projects ?? []) {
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
  }, [initialReport]);

  const trendDeltaByUrl = useMemo(() => {
    const map = new Map<string, number>();
    for (const [key, value] of trendByUrl.entries()) {
      map.set(key, value.delta);
    }
    return map;
  }, [trendByUrl]);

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
          const trendA = trendByUrl.get(canonicalGithubUrl(a.url) ?? "");
          const trendB = trendByUrl.get(canonicalGithubUrl(b.url) ?? "");
          const risingA = risingVelocityScore(a.stars, trendA?.delta ?? null, trendA?.growthPercent ?? null);
          const risingB = risingVelocityScore(b.stars, trendB?.delta ?? null, trendB?.growthPercent ?? null);
          if (risingB !== risingA) return risingB - risingA;
          const isMegaA = (a.stars ?? 0) > RISING_MAX_STARS || a.category.toLowerCase().includes("established");
          const isMegaB = (b.stars ?? 0) > RISING_MAX_STARS || b.category.toLowerCase().includes("established");
          if (isMegaA !== isMegaB) return isMegaA ? 1 : -1;
        }
        return sortValue(b, sort, audience) - sortValue(a, sort, audience);
      });
    return normalizedQuery || personalView === "saved"
      ? sortedItems
      : collapsePossibleDuplicates(sortedItems);
  }, [audienceItems, audience, category, agentType, query, sort, trendByUrl, personalView]);

  const filteredSavedTools = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const list = normalizedQuery
      ? profile.savedTools.filter((tool) => {
          const text = [
            tool.name,
            tool.description,
            tool.url,
            ...tool.categories,
            tool.signals?.latest_update,
            ...(tool.signals?.topics ?? []),
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return text.includes(normalizedQuery);
        })
      : profile.savedTools;
    return sort === "name"
      ? [...list].sort((a, b) => a.name.localeCompare(b.name))
      : list;
  }, [profile.savedTools, query, sort]);

  const projectItems = filteredItems;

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
    const visibleTabs = PERSONAL_VIEWS.filter(
      (view) => view.id !== "new" || profile.newItems.length > 0 || personalView === "new",
    );
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % visibleTabs.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + visibleTabs.length) % visibleTabs.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = visibleTabs.length - 1;
    const nextView = visibleTabs[nextIndex];
    if (nextView) {
      changePersonalView(nextView.id);
      tabRefs.current[nextIndex]?.focus();
    }
  }

  const emptyState = getDashboardEmptyState(personalView, effectiveInterests.length > 0);
  const formattedCollectionDate = formatDisplayDate(initialReport?.date) ?? "Unavailable";
  const remainingCount = Math.max(0, projectItems.length - visibleItems.length);
  const formattedLastVisit = formatDisplayDate(previousVisitAt);
  const isAgentExpanded = category === AGENT_CATEGORY || agentType !== "all";
  const showSavedRepositories = personalView !== "saved" || watchlistCategory !== "apps";

  return (
    <main className="dashboard-shell" id="main-content">
      <SiteHeader
        variant="dashboard"
        activePage={isWatchlistRoute ? "watchlist" : "explore"}
        audience={audience}
      />

      <div className="workspace-layout">
        <div className="workspace-main">
          <section className="workspace-topbar">
            <div className="workspace-topbar-title">
              <h1>{personalView === "saved" ? "Watchlist" : "Open-Source Radar"}</h1>
              {personalView !== "saved" && (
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
              )}
            </div>

            {personalView !== "saved" && (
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

          <DashboardWorkspaceNav
            watchlistOnly={isWatchlistRoute}
            personalView={personalView}
            watchlistCategory={watchlistCategory}
            watchlistCounts={{
              all: profile.savedItems.length + profile.savedTools.length,
              repositories: profile.savedItems.length,
              apps: profile.savedTools.length,
            }}
            onChangeWatchlistCategory={(nextCategory) => {
              setWatchlistCategory(nextCategory);
              setVisibleLimit(PAGE_SIZE);
            }}
            viewCounts={{
              discover: items.length,
              "for-you": forYouItems.length,
              new: profile.newItems.length,
              saved: profile.savedItems.length + profile.savedTools.length,
            }}
            updatesCount={profile.savedProjectUpdates.length}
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
            role={isWatchlistRoute ? undefined : "tabpanel"}
            aria-labelledby={isWatchlistRoute ? undefined : `tab-${personalView}`}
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

            {personalView === "for-you" && effectiveInterests.length === 0 && (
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

            {personalView === "for-you" && !profile.preferencesSet && effectiveInterests.length > 0 && (
              <div className="new-items-review-bar">
                <span>
                  <Sparkles size={15} aria-hidden="true" /> Suggested feed for <strong>{selectedAudience.shortLabel}</strong> ({effectiveInterests.length} default topics).
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setInterestDraft(effectiveInterests);
                    setIsInterestEditorOpen(true);
                  }}
                >
                  Customize topics
                </button>
              </div>
            )}

            {personalView === "saved" && (
              <div className="watchlist-workspace-top">
                <div className="watchlist-controls-bar">
                  <div className="watchlist-controls-meta">
                    <strong>
                      {isReady ? `${profile.savedItems.length + profile.savedTools.length} tracked` : "Loading watchlist…"}
                    </strong>
                    <span>
                      {isReady && profile.lastLiveCheckAt
                        ? `Last checked ${formatDisplayDate(profile.lastLiveCheckAt) ?? profile.lastLiveCheckAt}${visibleSavedUpdates.length === 0 ? " · no new updates" : ""}`
                        : "Live checks run on demand."}
                    </span>
                  </div>
                  <div className="watchlist-controls-actions">
                    {(profile.savedItems.length > 0 || profile.savedTools.length > 0) && (
                      <button
                        type="button"
                        className="watchlist-check-btn"
                        disabled={isCheckingWatchlist}
                        onClick={handleRefreshWatchlist}
                      >
                        <RefreshCw
                          size={14}
                          className={isCheckingWatchlist ? "spin-icon" : undefined}
                          aria-hidden="true"
                        />
                        {isCheckingWatchlist ? "Checking live..." : "Check updates now"}
                      </button>
                    )}
                    <details className="watchlist-backup">
                      <summary>Backup</summary>
                      <div className="watchlist-backup-menu">
                        <button type="button" className="watchlist-io-btn" onClick={handleExportWatchlist} disabled={!isReady}>
                          <Download size={14} aria-hidden="true" /> Export JSON
                        </button>
                        <button
                          type="button"
                          className="watchlist-io-btn"
                          onClick={() => importInputRef.current?.click()}
                          disabled={!isReady}
                        >
                          <Upload size={14} aria-hidden="true" /> Restore JSON
                        </button>
                      </div>
                    </details>
                    <input
                      ref={importInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="sr-only"
                      onChange={handleImportWatchlistFile}
                    />
                  </div>
                </div>

                {visibleSavedUpdates.length > 0 ? (
                  <SavedUpdatesPanel
                    updates={visibleSavedUpdates}
                    confirmClearUpdates={confirmClearUpdates}
                    onConfirmClearChange={setConfirmClearUpdates}
                    onMarkAllReviewed={() => {
                      const count = visibleSavedUpdates.length;
                      visibleSavedUpdates.forEach((update) => markSavedUpdateReviewed(update.id));
                      setConfirmClearUpdates(false);
                      setLiveStatus(`Cleared ${count} saved project updates.`);
                    }}
                    onDismissUpdate={markSavedUpdateReviewed}
                    onViewWatchlist={() => changePersonalView("saved")}
                  />
                ) : null}

                <div className="watchlist-quick-add">
                  <div className="watchlist-quick-add-header">
                    <strong>Track any project or app you use</strong>
                    <span>
                      Search radar repos &amp; apps, or paste any GitHub <code>owner/repo</code>, Hugging Face Space, or app changelog/RSS URL.
                    </span>
                  </div>
                  <div className="watchlist-quick-search">
                    <Search size={15} aria-hidden="true" />
                    <input
                      type="search"
                      value={watchlistQuery}
                      disabled={!isReady}
                      onChange={(event) => {
                        setWatchlistQuery(event.target.value);
                        if (watchlistError) setWatchlistError(null);
                      }}
                      placeholder="Search n8n, mcp — or paste vercel/ai or https://cursor.com/changelog..."
                      aria-label="Search projects or paste a repository or app URL to track"
                    />
                    {watchlistQuery && (
                      <button
                        type="button"
                        aria-label="Clear quick add search"
                        onClick={() => {
                          setWatchlistQuery("");
                          setWatchlistError(null);
                        }}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  {watchlistError && <p className="watchlist-inline-error" role="alert">{watchlistError}</p>}
                  {(customWatchTarget || quickTrackSuggestions.length > 0) && (
                    <div className="watchlist-suggestions">
                      {customWatchTarget && (
                        <div className="watchlist-suggestion-row is-custom-target">
                          <div className="watchlist-suggestion-identity">
                            <ProjectIdentityIcon
                              size={28}
                              name={customWatchTarget.kind === "github"
                                ? `${customWatchTarget.owner}/${customWatchTarget.repo}`
                                : customWatchTarget.canonicalUrl}
                              url={customWatchTarget.canonicalUrl}
                              kind={customWatchTarget.kind === "github"
                                ? "repository"
                                : customWatchTarget.kind === "huggingface_space" ? "generic" : "app"}
                              category={customWatchTarget.kind === "huggingface_space" ? "Hugging Face Space" : undefined}
                            />
                            <div className="watchlist-suggestion-copy">
                              <strong>
                                Check &amp; track {customWatchTarget.kind === "github"
                                  ? `${customWatchTarget.owner}/${customWatchTarget.repo}`
                                  : customWatchTarget.canonicalUrl}
                              </strong>
                              <span>
                                {customWatchTarget.kind === "github"
                                  ? "Fetch live releases & commits directly from GitHub"
                                  : customWatchTarget.kind === "huggingface_space"
                                    ? "Monitor Hugging Face Space updates live"
                                    : "Check public app changelog / RSS / feed updates live"}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="watchlist-add-btn"
                            disabled={isAddingCustomTarget}
                            onClick={handleTrackCustomTarget}
                          >
                            <Plus size={14} aria-hidden="true" />{" "}
                            {isAddingCustomTarget ? "Checking..." : "Track URL"}
                          </button>
                        </div>
                      )}
                      {quickTrackSuggestions.map((candidate) =>
                        candidate.kind === "repo" ? (
                          <div className="watchlist-suggestion-row" key={candidate.item.url}>
                            <div className="watchlist-suggestion-identity">
                              <ProjectIdentityIcon
                                size={28}
                                name={candidate.item.title}
                                url={candidate.item.url}
                                kind="repository"
                                category={candidate.item.category}
                                language={candidate.item.language}
                              />
                              <div className="watchlist-suggestion-copy">
                                <strong>{stripDecorativeEmoji(candidate.item.title) || candidate.item.title}</strong>
                                <span>
                                  Repo · {stripDecorativeEmoji(candidate.item.description || candidate.item.category)}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              className="watchlist-add-btn"
                              onClick={() => {
                                toggleSaved(candidate.item);
                                setWatchlistQuery("");
                                setLiveStatus(`Added ${candidate.item.title} to your watchlist.`);
                              }}
                            >
                              <Plus size={14} aria-hidden="true" /> Track
                            </button>
                          </div>
                        ) : (
                          <div className="watchlist-suggestion-row" key={candidate.tool.url}>
                            <div className="watchlist-suggestion-identity">
                              <ProjectIdentityIcon
                                size={28}
                                name={candidate.tool.name}
                                url={candidate.tool.url}
                                iconUrl={candidate.tool.icon_url}
                                kind="app"
                              />
                              <div className="watchlist-suggestion-copy">
                                <strong>{stripDecorativeEmoji(candidate.tool.name) || candidate.tool.name}</strong>
                                <span>
                                  Live app · {stripDecorativeEmoji(candidate.tool.description || candidate.tool.categories[0] || "App")}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              className="watchlist-add-btn"
                              onClick={() => {
                                toggleSavedTool(candidate.tool);
                                setWatchlistQuery("");
                                setLiveStatus(`Added ${candidate.tool.name} to your watchlist.`);
                              }}
                            >
                              <Plus size={14} aria-hidden="true" /> Track
                            </button>
                          </div>
                        ),
                      )}
                    </div>
                  )}
                  {watchlistQuery.trim() && !customWatchTarget && quickTrackSuggestions.length === 0 && (
                    <p className="watchlist-no-results" role="status">
                      {alreadyTrackedMatch
                        ? "Already tracking a matching project or app."
                        : "No matching projects or apps. Try a project name or paste a supported URL."}
                    </p>
                  )}
                </div>

                {watchlistCategory !== "repositories" && filteredSavedTools.length > 0 && (
                  <div className="watchlist-saved-tools">
                    <div className="discovery-group-heading">
                      <span className="group-dot" aria-hidden="true" />
                      <h3>Watched Live Apps &amp; Changelogs</h3>
                      <span className="group-count">
                        {filteredSavedTools.length} {filteredSavedTools.length === 1 ? "app" : "apps"}
                      </span>
                    </div>
                    <div className="watchlist-tools-strip">
                      {filteredSavedTools.map((tool) => {
                        const isCustomTracked =
                          tool.verification?.method === "watchlist_live_check";
                        return (
                          <article className="watchlist-tool-chip" key={tool.url}>
                            <div className="watchlist-tool-identity">
                              <ProjectIdentityIcon
                                size={28}
                                name={tool.name}
                                url={tool.url}
                                iconUrl={tool.icon_url}
                                kind="app"
                              />
                              <div className="watchlist-tool-copy">
                                <strong>{stripDecorativeEmoji(tool.name) || tool.name}</strong>
                                <span className={tool.signals?.latest_update ? "watchlist-tool-update" : undefined}>
                                  {tool.signals?.latest_update
                                    ? tool.signals.latest_update
                                    : tool.categories[0] ?? "Live app"}
                                </span>
                              </div>
                            </div>
                            <div className="watchlist-tool-actions">
                              <a
                                href={
                                  isSafeWebUrl(tool.signals?.latest_update_url)
                                    ? tool.signals.latest_update_url
                                    : tool.url
                                }
                                target="_blank"
                                rel="noreferrer"
                              >
                                {isCustomTracked ? "Open" : "Try live"} <ExternalLink size={12} aria-hidden="true" />
                              </a>
                              <button
                                type="button"
                                onClick={() => toggleSavedTool(tool)}
                                aria-label={`Remove ${tool.name} from watchlist`}
                              >
                                Remove
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                )}

                {isReady && watchlistCategory !== "repositories" && profile.savedTools.length > 0 && filteredSavedTools.length === 0 && query.trim() && (
                  <p className="watchlist-category-empty">No watched apps match &ldquo;{query.trim()}&rdquo;.</p>
                )}
                {isReady && watchlistCategory === "repositories" && profile.savedItems.length === 0 && profile.savedTools.length > 0 && (
                  <p className="watchlist-category-empty">No repositories tracked yet. Search above to add one.</p>
                )}
                {isReady && watchlistCategory === "apps" && profile.savedTools.length === 0 && profile.savedItems.length > 0 && (
                  <p className="watchlist-category-empty">No apps tracked yet. Search above to add one.</p>
                )}
              </div>
            )}

            {personalView === "saved" &&
              isReady &&
              profile.savedItems.length === 0 &&
              profile.savedTools.length === 0 && (
                <div className="personal-empty-prompt">
                  <Bookmark size={18} aria-hidden="true" />
                  <div>
                    <strong>Your watchlist is empty.</strong>
                    <p>Search above or save a project or app from Explore.</p>
                  </div>
                  {isWatchlistRoute ? (
                    <Link href="/explore">Browse Explore</Link>
                  ) : (
                    <button type="button" onClick={() => changePersonalView("discover")}>
                      Browse Discover
                    </button>
                  )}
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

            {!(personalView === "for-you" && effectiveInterests.length === 0) &&
              !(personalView === "saved" && profile.savedItems.length === 0 && profile.savedTools.length === 0) && (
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
                  visibleCount={
                    personalView === "saved" && watchlistCategory !== "repositories"
                      ? visibleItems.length + filteredSavedTools.length
                      : visibleItems.length
                  }
                  filteredCount={
                    personalView === "saved" && watchlistCategory !== "repositories"
                      ? projectItems.length + filteredSavedTools.length
                      : projectItems.length
                  }
                  category={category}
                  activeCategoryLabel={activeCategoryLabel}
                  hasActiveFilters={hasActiveFilters}
                  onResetFilters={resetFilters}
                />
              )}

            {!showSavedRepositories ? null : personalView === "for-you" && effectiveInterests.length === 0 ? null : !initialReport &&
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
                          const matchedTool = item.external_url ? toolsByUrl.get(appUrlKey(item.external_url)) : undefined;
                          return (
                            <DiscoveryCard
                              audience={audience}
                              item={item}
                              iconUrl={matchedTool?.icon_url}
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

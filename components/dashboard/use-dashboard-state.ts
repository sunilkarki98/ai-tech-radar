"use client";

import { useMemo, useState, useCallback, useRef, useEffect, useLayoutEffect } from "react";
import { parseWatchlistTarget } from "@/lib/watchlist-checker";
import { collapsePossibleDuplicates } from "@/lib/duplicate-review";
import {
  matchesAudience,
  matchesCategory,
  matchesAgentSubcategory,
  AGENT_CATEGORY,
} from "@/lib/radar-categories";
import { sortValue, searchableText } from "./dashboard-constants";
import type { RadarItem, DiscoveredTool, SavedDiscoveredTool, SavedModel, RadarReport, ToolDiscoveryReport, AudienceFilter } from "@/types/radar";
import { appUrlKey } from "./utils";
import { getObservedGrowthPercent, getObservedStarChange, canonicalGithubUrl, type ObservedStarChange } from "@/lib/trends";
import type { RadarProjectTrend } from "@/types/radar";
import { RISING_MAX_STARS, risingVelocityScore } from "@/lib/front-page";
import type { SavedProjectUpdate } from "@/lib/personal-radar-updates";
import type { RadarInterestId } from "@/hooks/use-personal-radar";
import { matchesRadarInterests, resolveEffectiveInterests } from "@/hooks/use-personal-radar";

interface UseDashboardStateOptions {
  initialReport: RadarReport | null;
  initialToolsReport: ToolDiscoveryReport | null;
  isWatchlistRoute: boolean;
  models: SavedModel[];
  profile: {
    savedItems: RadarItem[];
    savedTools: SavedDiscoveredTool[];
    savedModels: SavedModel[];
    newItems: RadarItem[];
    interests: RadarInterestId[];
    preferencesSet: boolean;
    savedProjectUpdates: SavedProjectUpdate[];
  };
  audience: AudienceFilter;
  personalView: "discover" | "for-you" | "new" | "saved";
  category: string;
  agentType: string;
  sort: "signal" | "rising" | "recent" | "engagement" | "name";
  query: string;
  watchlistCategory: "all" | "repositories" | "apps" | "models";
  visibleLimit: number;
  effectiveInterests: RadarInterestId[];
}

interface UseDashboardStateReturn {
  items: RadarItem[];
  tools: DiscoveredTool[];
  toolsByUrl: Map<string, DiscoveredTool>;
  viewItems: RadarItem[];
  filteredItems: RadarItem[];
  visibleItems: RadarItem[];
  groupedItems: [string, RadarItem[]][];
  filteredSavedTools: SavedDiscoveredTool[];
  compareItems: RadarItem[];
  forYouItems: RadarItem[];
  visibleSavedUpdates: SavedProjectUpdate[];
  quickTrackSuggestions: Array<{ kind: "repo"; item: RadarItem } | { kind: "tool"; tool: DiscoveredTool } | { kind: "model"; model: SavedModel }>;
  alreadyTrackedMatch: boolean;
  customWatchTarget: ReturnType<typeof parseWatchlistTarget>;
  hasActiveFilters: boolean;
  activeCategoryLabel: string;
  trendByUrl: Map<string, RadarProjectTrend>;
  setCompareUrls: React.Dispatch<React.SetStateAction<string[]>>;
  compareUrls: string[];
  setIsCompareOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isCompareOpen: boolean;
  toggleCompare: (item: RadarItem) => void;
  removeComparedUrl: (url: string) => void;
  clearCompared: () => void;
  openComparison: () => void;
  selectAudience: (nextAudience: AudienceFilter) => void;
  resetFilters: () => void;
  changePersonalView: (view: "discover" | "for-you" | "new" | "saved") => void;
}

export function useDashboardState({
  initialReport,
  initialToolsReport,
  isWatchlistRoute,
  models,
  profile,
  audience,
  personalView,
  category,
  agentType,
  sort,
  query,
  watchlistCategory,
  visibleLimit,
  effectiveInterests,
}: UseDashboardStateOptions): UseDashboardStateReturn {
  const [compareUrls, setCompareUrls] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [watchlistQuery, setWatchlistQuery] = useState("");
  const itemsByUrlRef = useRef<Map<string, RadarItem>>(new Map());

  const items = useMemo(() => initialReport?.items ?? [], [initialReport]);
  const tools = useMemo(() => initialToolsReport?.items ?? [], [initialToolsReport]);
  
  const toolsByUrl = useMemo(() => {
    const map = new Map<string, DiscoveredTool>();
    for (const tool of tools) {
      for (const url of [tool.url, ...(tool.source_urls ?? [])]) map.set(appUrlKey(url), tool);
    }
    return map;
  }, [tools]);

  const trendByUrl = useMemo(() => {
    const map = new Map<string, RadarProjectTrend>();
    if (initialReport?.trends?.projects) {
      for (const trend of initialReport.trends.projects) {
        if (trend.url) {
          const key = canonicalGithubUrl(trend.url);
          if (key) map.set(key, trend);
        }
      }
    }
    return map;
  }, [initialReport]);

  const itemsByUrl = useMemo(() => {
    const map = new Map<string, RadarItem>();
    for (const item of profile.savedItems) map.set(item.url, item);
    for (const item of items) map.set(item.url, item);
    return map;
  }, [items, profile.savedItems]);

  useLayoutEffect(() => {
    itemsByUrlRef.current = itemsByUrl;
  }, [itemsByUrl]);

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

  const audienceItems = useMemo(() => viewItems.filter((item) => matchesAudience(item, audience)), [viewItems, audience]);
  const categoryItems = useMemo(
    () =>
      category === "all"
        ? audienceItems
        : audienceItems.filter((item) => (category === AGENT_CATEGORY ? item.agent_ecosystem : matchesCategory(item, category))),
    [audienceItems, category]
  );
  const agentItems = useMemo(
    () =>
      agentType === "all"
        ? categoryItems
        : categoryItems.filter((item) => matchesAgentSubcategory(item, agentType)),
    [categoryItems, agentType]
  );

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    let sortedItems = agentItems;

    if (normalizedQuery) {
      sortedItems = sortedItems.filter((item) => searchableText(item).includes(normalizedQuery));
    }

    const isMega = (item: RadarItem) => (item.stars ?? 0) > RISING_MAX_STARS;
    const trend = (item: RadarItem) => {
      const itemUrl = canonicalGithubUrl(item.url);
      const t = itemUrl ? trendByUrl.get(itemUrl) : undefined;
      return t ? { change: getObservedStarChange(t), pct: getObservedGrowthPercent(t) } : null;
    };

    sortedItems = [...sortedItems].sort((a, b) => {
      if (sort === "rising") {
        const trendA = trend(a);
        const trendB = trend(b);
        if (trendA && trendB) {
          const scoreA = risingVelocityScore(a.stars, trendA.change?.delta ?? 0, trendA.pct ?? 0);
          const scoreB = risingVelocityScore(b.stars, trendB.change?.delta ?? 0, trendB.pct ?? 0);
          if (scoreB !== scoreA) return scoreB - scoreA;
        } else if (trendA && !trendB) return -1;
        else if (!trendA && trendB) return 1;
      }
      const isMegaA = isMega(a);
      const isMegaB = isMega(b);
      if (isMegaA !== isMegaB) return isMegaA ? 1 : -1;
      return sortValue(b, sort, audience) - sortValue(a, sort, audience);
    });
    return normalizedQuery || personalView === "saved" ? sortedItems : collapsePossibleDuplicates(sortedItems);
  }, [agentItems, audience, category, agentType, query, sort, trendByUrl, personalView]);

  const visibleItems = useMemo(() => filteredItems.slice(0, visibleLimit), [filteredItems, visibleLimit]);

  const groupedItems = useMemo(() => {
    if (agentType !== "all") return visibleItems.length > 0 ? [[agentType, visibleItems] as [string, RadarItem[]]] : [];
    if (category !== "all" && category !== AGENT_CATEGORY) {
      return visibleItems.length > 0 ? [[category, visibleItems] as [string, RadarItem[]]] : [];
    }

    const groups = new Map<string, RadarItem[]>();
    for (const item of visibleItems) {
      const key = category === AGENT_CATEGORY || item.agent_ecosystem
        ? item.agent_type || "Agent ecosystem"
        : item.category || "Other discoveries";
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    return [...groups.entries()];
  }, [visibleItems, category, agentType]);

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
    return sort === "name" ? [...list].sort((a, b) => a.name.localeCompare(b.name)) : list;
  }, [profile.savedTools, query, sort]);

  const compareItems = useMemo(
    () => compareUrls.map((url) => itemsByUrl.get(url)).filter((item): item is RadarItem => Boolean(item)),
    [compareUrls, itemsByUrl]
  );

  const visibleSavedUpdates = useMemo(
    () =>
      profile.savedProjectUpdates.filter((update) =>
        watchlistCategory === "all" ||
        (watchlistCategory === "apps" && update.kind === "app_update") ||
        (watchlistCategory === "repositories" && update.kind !== "app_update"),
      ),
    [profile.savedProjectUpdates, watchlistCategory]
  );

  const customWatchTarget = useMemo(() => parseWatchlistTarget(watchlistQuery), [watchlistQuery]);

  const quickTrackSuggestions = useMemo(() => {
    const term = watchlistQuery.trim().toLowerCase();
    if (term.length < 2) return [];
    const savedRepoUrls = new Set(profile.savedItems.map((saved) => saved.url));
    const savedToolUrls = new Set(profile.savedTools.map((saved) => saved.url));
    const savedModelUrls = new Set(profile.savedModels.map((saved) => saved.url));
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
    const matchingModels = models
      .filter((model) => {
        if (savedModelUrls.has(model.url)) return false;
        const text = `${model.name} ${model.modelId} ${model.description ?? ""} ${(model.tags ?? []).join(" ")}`.toLowerCase();
        return text.includes(term);
      })
      .slice(0, 4)
      .map((model) => ({ kind: "model" as const, model }));
    return [...matchingRepos, ...matchingTools, ...matchingModels].slice(0, 6);
  }, [items, models, profile.savedItems, profile.savedModels, profile.savedTools, tools, watchlistQuery]);

  const alreadyTrackedMatch = useMemo(() => {
    const term = watchlistQuery.trim().toLowerCase();
    if (term.length < 2) return false;
    return (
      profile.savedItems.some((item) => searchableText(item).includes(term)) ||
      profile.savedTools.some((tool) => `${tool.name} ${tool.description} ${tool.categories.join(" ")}`.toLowerCase().includes(term)) ||
      profile.savedModels.some((model) =>
        `${model.name} ${model.modelId} ${model.description ?? ""} ${(model.tags ?? []).join(" ")}`
          .toLowerCase()
          .includes(term),
      )
    );
  }, [profile.savedItems, profile.savedModels, profile.savedTools, watchlistQuery]);

  const hasActiveFilters = Boolean(query.trim()) || category !== "all" || agentType !== "all" || sort !== "signal";

  const activeCategoryLabel =
    agentType !== "all"
      ? agentType
      : category === "all"
        ? "All categories"
        : category === AGENT_CATEGORY
          ? "Agent ecosystem"
          : category;

  const toggleCompare = useCallback((item: RadarItem) => {
    setCompareUrls((current) => {
      if (current.includes(item.url)) {
        const next = current.filter((url) => url !== item.url);
        if (next.length < 2) setIsCompareOpen(false);
        return next;
      }
      if (current.length >= 4) return current;
      return [...current, item.url];
    });
  }, []);

  const removeComparedUrl = useCallback((url: string) => {
    setCompareUrls((current) => {
      const next = current.filter((entry) => entry !== url);
      if (next.length < 2) setIsCompareOpen(false);
      return next;
    });
  }, []);

  const clearCompared = useCallback(() => {
    setCompareUrls([]);
    setIsCompareOpen(false);
  }, []);

  const openComparison = useCallback(() => {
    if (compareItems.length < 2) return;
    setIsCompareOpen(true);
  }, [compareItems]);

  const selectAudience = useCallback((nextAudience: AudienceFilter) => {
    // Handled by parent
  }, []);

  const resetFilters = useCallback(() => {
    // Handled by parent
  }, []);

  const changePersonalView = useCallback((view: "discover" | "for-you" | "new" | "saved") => {
    // Handled by parent
  }, []);

  return {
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
    setCompareUrls,
    compareUrls,
    setIsCompareOpen,
    isCompareOpen,
    toggleCompare,
    removeComparedUrl,
    clearCompared,
    openComparison,
    selectAudience,
    resetFilters,
    changePersonalView,
  };
}

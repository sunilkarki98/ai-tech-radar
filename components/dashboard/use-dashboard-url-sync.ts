"use client";

import { useEffect, useRef } from "react";
import { getRouteSearchParam, type RouteSearchParams } from "@/lib/route-search-params";
import type { AudienceFilter } from "@/types/radar";
import { isAudienceFilter, isPersonalView, isSortOption } from "./dashboard-constants";

interface UseDashboardUrlSyncOptions {
  initialSearchParams: RouteSearchParams | undefined;
  isWatchlistRoute: boolean;
  audience: AudienceFilter;
  setAudience: (audience: AudienceFilter) => void;
  personalView: "discover" | "for-you" | "new" | "saved";
  setPersonalView: (view: "discover" | "for-you" | "new" | "saved") => void;
  category: string;
  setCategory: (category: string) => void;
  agentType: string;
  setAgentType: (agentType: string) => void;
  sort: "signal" | "rising" | "recent" | "engagement" | "name";
  setSort: (sort: "signal" | "rising" | "recent" | "engagement" | "name") => void;
  layout: "card" | "list";
  setLayout: (layout: "card" | "list") => void;
  query: string;
  setQuery: (query: string) => void;
  watchlistCategory: "all" | "repositories" | "apps" | "models";
  setWatchlistCategory: (category: "all" | "repositories" | "apps" | "models") => void;
  visibleLimit: number;
  setVisibleLimit: (limit: number) => void;
  PAGE_SIZE: number;
}

export function useDashboardUrlSync({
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
}: UseDashboardUrlSyncOptions) {
  const isInitialMount = useRef(true);

  // Initialize from URL on mount
  useEffect(() => {
    if (!initialSearchParams || !isInitialMount.current) return;
    isInitialMount.current = false;

    const initialAudience = getRouteSearchParam(initialSearchParams, "audience");
    if (initialAudience && isAudienceFilter(initialAudience)) setAudience(initialAudience);

    const initialView = getRouteSearchParam(initialSearchParams, "view");
    if (initialView && isPersonalView(initialView)) setPersonalView(initialView);

    const initialCategory = getRouteSearchParam(initialSearchParams, "category");
    if (initialCategory) setCategory(initialCategory);

    const initialAgent = getRouteSearchParam(initialSearchParams, "agent");
    if (initialAgent) setAgentType(initialAgent);

    const initialSort = getRouteSearchParam(initialSearchParams, "sort");
    if (initialSort && isSortOption(initialSort)) setSort(initialSort);

    const initialLayout = getRouteSearchParam(initialSearchParams, "layout");
    if (initialLayout === "card" || initialLayout === "list") setLayout(initialLayout);

    const initialQuery = getRouteSearchParam(initialSearchParams, "q");
    if (initialQuery) setQuery(initialQuery);

    const initialWatchlistCategory = getRouteSearchParam(initialSearchParams, "watchlist");
    if (initialWatchlistCategory === "all" || initialWatchlistCategory === "repositories" || initialWatchlistCategory === "apps" || initialWatchlistCategory === "models") {
      setWatchlistCategory(initialWatchlistCategory);
    }
  }, [
    initialSearchParams,
    setAudience,
    setPersonalView,
    setCategory,
    setAgentType,
    setSort,
    setLayout,
    setQuery,
    setWatchlistCategory,
  ]);

  // Sync state to URL
  useEffect(() => {
    if (isInitialMount.current) return;

    const params = new URLSearchParams(window.location.search);
    let changed = false;

    if (audience !== "all") {
      params.set("audience", audience);
      changed = true;
    } else {
      params.delete("audience");
    }

    if (personalView !== "discover") {
      params.set("view", personalView);
      changed = true;
    } else {
      params.delete("view");
    }

    if (category !== "all") {
      params.set("category", category);
      changed = true;
    } else {
      params.delete("category");
    }

    if (agentType !== "all") {
      params.set("agent", agentType);
      changed = true;
    } else {
      params.delete("agent");
    }

    if (sort !== "signal") {
      params.set("sort", sort);
      changed = true;
    } else {
      params.delete("sort");
    }

    if (layout !== "card") {
      params.set("layout", layout);
      changed = true;
    } else {
      params.delete("layout");
    }

    if (query.trim()) {
      params.set("q", query.trim());
      changed = true;
    } else {
      params.delete("q");
    }

    if (isWatchlistRoute && watchlistCategory !== "all") {
      params.set("watchlist", watchlistCategory);
      changed = true;
    } else {
      params.delete("watchlist");
    }

    if (visibleLimit !== PAGE_SIZE) {
      params.set("limit", String(visibleLimit));
      changed = true;
    } else {
      params.delete("limit");
    }

    if (changed) {
      const targetUrl = `${window.location.pathname}?${params.toString()}`;
      window.history.replaceState(null, "", targetUrl);
    } else {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [
    audience,
    personalView,
    category,
    agentType,
    sort,
    layout,
    query,
    isWatchlistRoute,
    watchlistCategory,
    visibleLimit,
    PAGE_SIZE,
  ]);
}

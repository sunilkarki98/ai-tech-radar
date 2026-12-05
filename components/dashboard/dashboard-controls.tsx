import { ArrowDownUp, LayoutGrid, List, Search, X } from "lucide-react";
import type { AudienceFilter } from "@/types/radar";
import type { LayoutMode, SortOption } from "./dashboard-constants";

interface DashboardControlsProps {
  query: string;
  onQueryChange: (value: string) => void;
  sort: SortOption;
  onSortChange: (value: SortOption) => void;
  layout: LayoutMode;
  onLayoutChange: (value: LayoutMode) => void;
  audience: AudienceFilter;
  audienceLabel: string;
  audienceDescription: string;
  visibleCount: number;
  filteredCount: number;
  category: string;
  activeCategoryLabel: string;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

export function DashboardControls({
  query,
  onQueryChange,
  sort,
  onSortChange,
  layout,
  onLayoutChange,
  audience,
  audienceLabel,
  audienceDescription,
  visibleCount,
  filteredCount,
  category,
  activeCategoryLabel,
  hasActiveFilters,
  onResetFilters,
}: DashboardControlsProps) {
  return (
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
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search tools, projects, or topics…"
            aria-label="Search discoveries"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => onQueryChange("")}>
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
            onChange={(event) => onSortChange(event.target.value as SortOption)}
          >
            <option value="signal">Sort: Radar signal</option>
            <option value="rising">Sort: Rising fastest (+stars)</option>
            <option value="recent">Sort: Recently updated</option>
            <option value="engagement">Sort: Community activity</option>
            <option value="name">Sort: Name A–Z</option>
          </select>
        </label>

        <div className="layout-toggle" role="group" aria-label="View layout">
          <button
            type="button"
            aria-pressed={layout === "card"}
            onClick={() => onLayoutChange("card")}
            title="Card grid"
          >
            <LayoutGrid size={15} aria-hidden="true" />
            <span>Cards</span>
          </button>
          <button
            type="button"
            aria-pressed={layout === "list"}
            onClick={() => onLayoutChange("list")}
            title="Compact catch-up list"
          >
            <List size={15} aria-hidden="true" />
            <span>Compact</span>
          </button>
        </div>
      </div>

      <div className="feed-status-bar">
        <span>
          {audience !== "all" ? `${audienceLabel}: ${audienceDescription} ` : ""}
          Showing <strong>{visibleCount}</strong> of{" "}
          <strong>{filteredCount}</strong>{" "}
          {filteredCount === 1 ? "discovery" : "discoveries"}
          {category !== "all" ? ` in ${activeCategoryLabel}` : ""}.
        </span>
        {hasActiveFilters && (
          <button type="button" onClick={onResetFilters}>
            Clear filters <X size={13} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

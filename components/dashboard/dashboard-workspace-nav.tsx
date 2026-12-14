import Link from "next/link";
import { ArrowUpRight, SlidersHorizontal } from "lucide-react";
import { getCategoryTone } from "@/lib/category-theme";
import { AGENT_CATEGORY } from "@/lib/radar-categories";
import { PERSONAL_VIEWS, type PersonalView, type WatchlistCategory } from "./dashboard-constants";

interface CategoryEntry {
  name: string;
  label: string;
  count: number;
}

interface DashboardWorkspaceNavProps {
  watchlistOnly?: boolean;
  personalView: PersonalView;
  watchlistCategory: WatchlistCategory;
  watchlistCounts: Record<WatchlistCategory, number>;
  onChangeWatchlistCategory: (category: WatchlistCategory) => void;
  viewCounts: Record<PersonalView, number>;
  updatesCount: number;
  isReady: boolean;
  tabRefs: React.MutableRefObject<(HTMLButtonElement | null)[]>;
  onChangePersonalView: (view: PersonalView) => void;
  onTabKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => void;
  totalCategoryCount: number;
  category: string;
  agentType: string;
  coreCategoriesWithCounts: CategoryEntry[];
  agentCount: number;
  agentSubcategoryCounts: CategoryEntry[];
  isAgentExpanded: boolean;
  onSelectCategory: (nextCategory: string) => void;
  onSelectAgentSubcategory: (sub: string) => void;
  preferencesSet: boolean;
  interestsCount: number;
  isInterestEditorOpen: boolean;
  onToggleInterestEditor: () => void;
}

export function DashboardWorkspaceNav({
  watchlistOnly = false,
  personalView,
  watchlistCategory,
  watchlistCounts,
  onChangeWatchlistCategory,
  viewCounts,
  updatesCount,
  isReady,
  tabRefs,
  onChangePersonalView,
  onTabKeyDown,
  totalCategoryCount,
  category,
  agentType,
  coreCategoriesWithCounts,
  agentCount,
  agentSubcategoryCounts,
  isAgentExpanded,
  onSelectCategory,
  onSelectAgentSubcategory,
  preferencesSet,
  interestsCount,
  isInterestEditorOpen,
  onToggleInterestEditor,
}: DashboardWorkspaceNavProps) {
  return (
    <div className="workspace-nav-shell">
      <div className="workspace-tabs-row">
        <div
          className="workspace-view-tabs"
          role={watchlistOnly ? "group" : "tablist"}
          aria-label={watchlistOnly ? "Filter watchlist by type" : "Personal radar views"}
        >
          {watchlistOnly
            ? ([
                { id: "all", label: "All" },
                { id: "repositories", label: "Repositories" },
                { id: "apps", label: "Apps" },
                { id: "models", label: "Models" },
              ] as const).map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className={`workspace-view-tab ${watchlistCategory === category.id ? "is-active" : ""}`}
                  aria-pressed={watchlistCategory === category.id}
                  disabled={!isReady}
                  onClick={() => onChangeWatchlistCategory(category.id)}
                >
                  <span>{category.label}</span>
                  <span className="workspace-tab-count">
                    {isReady ? watchlistCounts[category.id] : "—"}
                  </span>
                </button>
              ))
            : PERSONAL_VIEWS.filter((view) => view.id !== "new" || viewCounts.new > 0 || personalView === "new").map(
            (view, index) => {
              const Icon = view.icon;
              const active = personalView === view.id;
              return (
                <button
                  key={view.id}
                  ref={(el) => {
                    tabRefs.current[index] = el;
                  }}
                  id={`tab-${view.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls="discoveries"
                  tabIndex={active ? 0 : -1}
                  className={`workspace-view-tab ${active ? "is-active" : ""}`}
                  onClick={() => onChangePersonalView(view.id)}
                  onKeyDown={(event) => onTabKeyDown(event, index)}
                  disabled={!isReady}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{view.label}</span>
                  <span className="workspace-tab-count">{isReady ? viewCounts[view.id] : "—"}</span>
                  {view.id === "saved" && isReady && updatesCount > 0 && (
                    <span className="workspace-tab-alert">{updatesCount} new</span>
                  )}
                </button>
              );
            },
          )}
        </div>

        <div className="workspace-tabs-actions">
          {isReady && personalView !== "saved" && (
            <button
              type="button"
              className={`workspace-personalize-btn ${isInterestEditorOpen ? "is-open" : ""}`}
              onClick={onToggleInterestEditor}
              aria-expanded={isInterestEditorOpen}
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span>{preferencesSet ? `For you topics (${interestsCount})` : "Personalize For you"}</span>
            </button>
          )}
          <Link
            className="workspace-tools-link"
            href="/explore?type=apps"
          >
            <span>Explore apps</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>

      {personalView !== "saved" && (
        <div className="workspace-categories-strip" aria-label="Filter by category">
          <div className="workspace-category-pills">
            <button
              type="button"
              className={`workspace-cat-pill ${category === "all" && agentType === "all" ? "is-active" : ""}`}
              aria-pressed={category === "all" && agentType === "all"}
              onClick={() => onSelectCategory("all")}
            >
              <span>All</span>
              <span className="workspace-cat-count">{totalCategoryCount}</span>
            </button>

            {coreCategoriesWithCounts.map((entry) => {
              const active = category === entry.name;
              return (
                <button
                  key={entry.name}
                  type="button"
                  className={`workspace-cat-pill ${active ? "is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => onSelectCategory(active ? "all" : entry.name)}
                >
                  <span
                    className="sidebar-tone-dot"
                    data-tone={getCategoryTone(entry.name)}
                    aria-hidden="true"
                  />
                  <span>{entry.label}</span>
                  <span className="workspace-cat-count">{entry.count}</span>
                </button>
              );
            })}

            {agentCount > 0 && (
              <button
                type="button"
                className={`workspace-cat-pill ${isAgentExpanded ? "is-active" : ""}`}
                aria-expanded={isAgentExpanded}
                onClick={() => onSelectCategory(isAgentExpanded ? "all" : AGENT_CATEGORY)}
              >
                <span className="sidebar-tone-dot" data-tone="agent" aria-hidden="true" />
                <span>AI agents</span>
                <span className="workspace-cat-count">{agentCount}</span>
              </button>
            )}
          </div>

          {isAgentExpanded && agentSubcategoryCounts.length > 0 && (
            <div className="workspace-subcategories" role="group" aria-label="Agent subcategories">
              <span className="workspace-subcat-label">Agent lanes:</span>
              <button
                type="button"
                className={`workspace-subcat-pill ${agentType === "all" ? "is-active" : ""}`}
                aria-pressed={agentType === "all"}
                onClick={() => onSelectAgentSubcategory("all")}
              >
                All agent tools
              </button>
              {agentSubcategoryCounts.map((sub) => (
                <button
                  key={sub.name}
                  type="button"
                  className={`workspace-subcat-pill ${agentType === sub.name ? "is-active" : ""}`}
                  aria-pressed={agentType === sub.name}
                  onClick={() => onSelectAgentSubcategory(agentType === sub.name ? "all" : sub.name)}
                >
                  <span>{sub.label}</span>
                  <span className="workspace-cat-count">{sub.count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

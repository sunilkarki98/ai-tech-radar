import Link from "next/link";
import { ArrowUpRight, ChevronDown, ChevronRight, Filter, Sparkles } from "lucide-react";
import { getCategoryTone } from "@/lib/category-theme";
import { AGENT_CATEGORY } from "@/lib/radar-categories";
import {
  PERSONAL_VIEWS,
  type PersonalView,
} from "./dashboard-constants";

interface CategoryEntry {
  name: string;
  label: string;
  count: number;
}

interface DashboardSidebarProps {
  activeCategoryLabel: string;
  isMobileSidebarOpen: boolean;
  onToggleMobileSidebar: () => void;
  personalView: PersonalView;
  viewCounts: Record<PersonalView, number>;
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

export function DashboardSidebar({
  activeCategoryLabel,
  isMobileSidebarOpen,
  onToggleMobileSidebar,
  personalView,
  viewCounts,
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
}: DashboardSidebarProps) {
  return (
    <aside className="workspace-sidebar" aria-label="Views and categories">
      <div className="sidebar-mobile-header">
        <button
          type="button"
          className="sidebar-mobile-toggle"
          aria-expanded={isMobileSidebarOpen}
          onClick={onToggleMobileSidebar}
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
              <span>Live Apps &amp; Demos</span>
            </span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </nav>
      </div>

      <div className="sidebar-section">
        <span className="sidebar-section-label">Views</span>
        <div className="sidebar-nav-list" role="tablist" aria-label="Personal radar views">
          {PERSONAL_VIEWS.map((view, index) => {
            const Icon = view.icon;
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
                onClick={() => onChangePersonalView(view.id)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
                disabled={!isReady}
              >
                <span className="sidebar-item-label">
                  <Icon size={15} aria-hidden="true" />
                  <span>{view.label}</span>
                </span>
                <span className="sidebar-item-count">{isReady ? viewCounts[view.id] : "—"}</span>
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
              className={`sidebar-item ${category === "all" && agentType === "all" ? "is-active" : ""}`}
              aria-pressed={category === "all" && agentType === "all"}
              onClick={() => onSelectCategory("all")}
            >
              <span className="sidebar-item-label">All categories</span>
              <span className="sidebar-item-count">{totalCategoryCount}</span>
            </button>

            {coreCategoriesWithCounts.map((entry) => {
              const active = category === entry.name;
              return (
                <button
                  key={entry.name}
                  type="button"
                  className={`sidebar-item ${active ? "is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => onSelectCategory(active ? "all" : entry.name)}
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
                  onClick={() => onSelectCategory(isAgentExpanded ? "all" : AGENT_CATEGORY)}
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
                        onClick={() => onSelectAgentSubcategory(agentType === sub.name ? "all" : sub.name)}
                      >
                        <span>{sub.label}</span>
                        <span className="sidebar-item-count">{sub.count}</span>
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
            onClick={onToggleInterestEditor}
            aria-expanded={isInterestEditorOpen}
          >
            {preferencesSet ? `Personalize (${interestsCount})` : "Personalize For you"}
          </button>
        </div>
      )}
    </aside>
  );
}

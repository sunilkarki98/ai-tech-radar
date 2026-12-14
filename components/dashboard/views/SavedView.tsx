"use client";

import { Bookmark, Check, Clock, Download, ExternalLink, Plus, Search, Sparkles, Trash2, X, RefreshCw, Upload } from "lucide-react";
import { useState, useMemo } from "react";
import Link from "next/link";
import { DiscoveryCard } from "@/components/discoveries/discovery-card";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import { ToolkitEntryEditor, type ToolkitEntryDetails } from "@/components/dashboard/toolkit-entry-editor";
import { getCategoryTone } from "@/lib/category-theme";
import { formatDisplayDate, stripDecorativeEmoji } from "@/lib/format";
import { getObservedGrowthPercent, getObservedStarChange, canonicalGithubUrl, type ObservedStarChange } from "@/lib/trends";
import { RISING_MAX_STARS, risingVelocityScore } from "@/lib/front-page";
import { parseWatchlistTarget } from "@/lib/watchlist-checker";
import { isSafeWebUrl } from "@/lib/personal-radar-updates";
import type { RadarItem, DiscoveredTool, SavedRadarItem, SavedDiscoveredTool, SavedModel, RadarReport } from "@/types/radar";
import type { RadarProjectTrend } from "@/types/radar";
import type { AudienceFilter } from "@/types/radar";
import { appUrlKey } from "../utils";
import type { SavedProjectUpdate } from "@/lib/personal-radar-updates";
import type { WatchlistTarget } from "@/lib/watchlist-checker";

interface SavedViewProps {
  savedItems: SavedRadarItem[];
  savedTools: SavedDiscoveredTool[];
  savedModels: SavedModel[];
  filteredSavedTools: SavedDiscoveredTool[];
  visibleSavedUpdates: SavedProjectUpdate[];
  watchlistCategory: "all" | "repositories" | "apps" | "models";
  setWatchlistCategory: (category: "all" | "repositories" | "apps" | "models") => void;
  watchlistQuery: string;
  setWatchlistQuery: (query: string) => void;
  quickTrackSuggestions: Array<{ kind: "repo"; item: RadarItem } | { kind: "tool"; tool: DiscoveredTool } | { kind: "model"; model: SavedModel }>;
  alreadyTrackedMatch: boolean;
  customWatchTarget: ReturnType<typeof parseWatchlistTarget>;
  isAddingCustomTarget: boolean;
  setIsAddingCustomTarget: (value: boolean) => void;
  watchlistError: string | null;
  setWatchlistError: (error: string | null) => void;
  onTrackCustomTarget: () => Promise<void>;
  trendByUrl: Map<string, RadarProjectTrend>;
  initialReport: RadarReport | null;
  onOpenComparison: () => void;
  isCompareOpen: boolean;
  compareItems: RadarItem[];
  compareUrls: string[];
  layout: "card" | "list";
  audience: AudienceFilter;
  sort: "signal" | "rising" | "recent" | "engagement" | "name";
  hasActiveFilters: boolean;
  onToggleSaved: (item: RadarItem) => void;
  onToggleSavedTool: (tool: DiscoveredTool) => void;
  onToggleSavedModel: (model: SavedModel) => void;
  onUpdateSavedItemDetails: (itemUrl: string, details: ToolkitEntryDetails) => void;
  onUpdateSavedToolDetails: (toolUrl: string, details: ToolkitEntryDetails) => void;
  onUpdateSavedModelDetails: (modelUrl: string, details: ToolkitEntryDetails) => void;
  profile: {
    savedItems: SavedRadarItem[];
    savedTools: SavedDiscoveredTool[];
    savedModels: SavedModel[];
    interests: import("@/hooks/use-personal-radar").RadarInterestId[];
    preferencesSet: boolean;
    savedProjectUpdates: SavedProjectUpdate[];
    lastLiveCheckAt?: string | null;
  };
  applyLiveCheckResults: (entries: Array<{ ok: boolean; item?: RadarItem; tool?: DiscoveredTool; error?: string }>, options: { addNew: boolean }) => void;
  isReady: boolean;
  isCheckingWatchlist: boolean;
  setIsCheckingWatchlist: (value: boolean) => void;
  handleRefreshWatchlist: () => Promise<void>;
  handleExportWatchlist: () => void;
  handleImportWatchlistFile: (event: React.ChangeEvent<HTMLInputElement>) => void;
  importInputRef: React.RefObject<HTMLInputElement | null>;
  onToggleCompare: (item: RadarItem) => void;
  liveStatus: string;
  setLiveStatus: (status: string) => void;
  markSavedUpdateReviewed: (id: string) => void;
}

export function SavedView({
  savedItems,
  savedTools,
  savedModels,
  filteredSavedTools,
  visibleSavedUpdates,
  watchlistCategory,
  setWatchlistCategory,
  watchlistQuery,
  setWatchlistQuery,
  quickTrackSuggestions,
  alreadyTrackedMatch,
  customWatchTarget,
  isAddingCustomTarget,
  setIsAddingCustomTarget,
  watchlistError,
  setWatchlistError,
  onTrackCustomTarget,
  trendByUrl,
  initialReport,
  onOpenComparison,
  isCompareOpen,
  compareItems,
  compareUrls,
  layout,
  audience,
  sort,
  hasActiveFilters,
  onToggleSaved,
  onToggleSavedTool,
  onToggleSavedModel,
  onUpdateSavedItemDetails,
  onUpdateSavedToolDetails,
  onUpdateSavedModelDetails,
  profile,
  applyLiveCheckResults,
  isReady,
  isCheckingWatchlist,
  setIsCheckingWatchlist,
  handleRefreshWatchlist,
  handleExportWatchlist,
  handleImportWatchlistFile,
  importInputRef,
  onToggleCompare,
  liveStatus,
  setLiveStatus,
  markSavedUpdateReviewed,
}: SavedViewProps) {
  const [confirmClearUpdates, setConfirmClearUpdates] = useState(false);
  const toolsByUrl = useMemo(() => {
    const map = new Map<string, DiscoveredTool>();
    for (const tool of savedTools) {
      for (const url of [tool.url, ...(tool.source_urls ?? [])]) map.set(appUrlKey(url), tool);
    }
    return map;
  }, [savedTools]);

  const showSavedTools = watchlistCategory !== "repositories";
  const showSavedRepos = watchlistCategory !== "apps" && watchlistCategory !== "models";
  const showSavedToolsByFilter = showSavedTools && watchlistCategory !== "models";
  const showSavedModels = watchlistCategory !== "repositories" && watchlistCategory !== "apps";

  const hasSavedEntries = savedItems.length > 0 || savedTools.length > 0 || savedModels.length > 0;

  return (
    <>
      <div className="watchlist-toolbar">
        <div className="watchlist-search">
          <Search className="search-icon" aria-hidden="true" />
          <input
            type="text"
            value={watchlistQuery}
            onChange={(e) => setWatchlistQuery(e.target.value)}
            placeholder="Search apps, repositories, or models; add a GitHub or app URL…"
            className="watchlist-search-input"
            aria-label="Search the catalog to add apps, repositories, or models, or add a GitHub or app URL"
          />
          {watchlistQuery && (
            <button type="button" className="clear-search" onClick={() => setWatchlistQuery("")} aria-label="Clear search">
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="watchlist-tabs" role="tablist" aria-label="Watchlist category">
          <button
            role="tab"
            aria-selected={watchlistCategory === "all"}
            onClick={() => setWatchlistCategory("all")}
            className={watchlistCategory === "all" ? "active" : ""}
          >
            <Sparkles className="tab-icon" aria-hidden="true" /> All
          </button>
          <button
            role="tab"
            aria-selected={watchlistCategory === "repositories"}
            onClick={() => setWatchlistCategory("repositories")}
            className={watchlistCategory === "repositories" ? "active" : ""}
          >
            <Bookmark className="tab-icon" aria-hidden="true" /> Repositories
          </button>
          <button
            role="tab"
            aria-selected={watchlistCategory === "apps"}
            onClick={() => setWatchlistCategory("apps")}
            className={watchlistCategory === "apps" ? "active" : ""}
          >
            <Clock className="tab-icon" aria-hidden="true" /> Apps
          </button>
          <button
            role="tab"
            aria-selected={watchlistCategory === "models"}
            onClick={() => setWatchlistCategory("models")}
            className={watchlistCategory === "models" ? "active" : ""}
          >
            <Sparkles className="tab-icon" aria-hidden="true" /> Models
          </button>
        </div>
      </div>

      {watchlistQuery && quickTrackSuggestions.length > 0 && !alreadyTrackedMatch && (
        <div className="quick-track-suggestions">
          <span className="suggestions-label">Quick add:</span>
          {quickTrackSuggestions.slice(0, 6).map((suggestion) =>
            suggestion.kind === "repo" ? (
              <button
                key={suggestion.item.url}
                type="button"
                className="suggestion-chip repo"
                onClick={() => onToggleSaved(suggestion.item)}
              >
                <Plus size={12} aria-hidden="true" /> {stripDecorativeEmoji(suggestion.item.title) || suggestion.item.title}
              </button>
            ) : suggestion.kind === "tool" ? (
              <button
                key={suggestion.tool.url}
                type="button"
                className="suggestion-chip tool"
                onClick={() => onToggleSavedTool(suggestion.tool)}
              >
                <Plus size={12} aria-hidden="true" /> {suggestion.tool.name}
              </button>
            ) : (
              <button
                key={suggestion.model.url}
                type="button"
                className="suggestion-chip model"
                onClick={() => onToggleSavedModel(suggestion.model)}
              >
                <Plus size={12} aria-hidden="true" /> {suggestion.model.name}
              </button>
            )
          )}
        </div>
      )}

      {customWatchTarget && !alreadyTrackedMatch && !isAddingCustomTarget && (
        <div className="custom-track-target">
          <span className="custom-target-label">
            {customWatchTarget.kind === "github" ? "GitHub repository" : "App URL"} detected:
          </span>
          <code className="custom-target-url">{customWatchTarget.canonicalUrl}</code>
          <div className="custom-target-actions">
            <button type="button" className="btn-primary" onClick={onTrackCustomTarget} disabled={isAddingCustomTarget}>
              {isAddingCustomTarget ? "Checking…" : "Add to watchlist"}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setWatchlistQuery("")}>
              <X size={14} aria-hidden="true" /> Cancel
            </button>
          </div>
          {watchlistError && <p className="watchlist-error" role="alert">{watchlistError}</p>}
        </div>
      )}

      {!hasSavedEntries && visibleSavedUpdates.length === 0 && !customWatchTarget && (
        watchlistQuery.trim() ? (
          quickTrackSuggestions.length === 0 && (
            <p className="watchlist-category-empty">No catalog matches found. Try another search or paste a supported app or GitHub URL.</p>
          )
        ) : (
          <div className="saved-empty-state">
            <Bookmark className="empty-icon" aria-hidden="true" />
            <h3>Nothing saved yet</h3>
            <p>Search above to find and save apps, repositories, or AI models to your toolkit.</p>
          </div>
        )
      )}

      {showSavedRepos && savedItems.length > 0 && (
        <div className="discovery-feed" role="feed" aria-label="Saved repositories">
          <header className="category-header">
            <h2 className="category-title">
              <span
                className="category-indicator"
                style={{ backgroundColor: getCategoryTone("Saved") }}
                aria-hidden="true"
              />
              Saved repositories
            </h2>
            <span className="category-count">{savedItems.length} {savedItems.length === 1 ? "item" : "items"}</span>
          </header>
          <div className={layout === "list" ? "discovery-list" : "discovery-grid"} role="list" aria-label="Saved repositories">
            {savedItems.map((item) => {
              const itemUrl = canonicalGithubUrl(item.url);
              const trend = itemUrl ? trendByUrl.get(itemUrl) : undefined;
              const isCompared = compareUrls.includes(item.url);
              const isGeneralDiscussion = item.category === "Discussion" || item.title.includes("Hacker News");
              const trendDelta = trend ? getObservedStarChange(trend)?.delta ?? null : null;
              const matchedTool = item.external_url ? toolsByUrl.get(appUrlKey(item.external_url)) : undefined;
              const isSaved = true;

              return (
                <DiscoveryCard
                  key={item.url}
                  audience={audience}
                  item={item}
                  iconUrl={matchedTool?.icon_url}
                  layout={layout}
                  scoreMax={initialReport?.score_max ?? 65}
                  trendDelta={trendDelta}
                  isSaved={isSaved}
                  onToggleSaved={() => onToggleSaved(item)}
                  isCompared={isCompared}
                  onToggleCompare={isGeneralDiscussion ? undefined : () => onToggleCompare(item)}
                  compareDisabled={compareItems.length >= 4 && !isCompared}
                  personalDetailsSlot={
                    <ToolkitEntryEditor
                      itemName={item.title}
                      details={item}
                      onSave={(details) => onUpdateSavedItemDetails(item.url, details)}
                    />
                  }
                />
              );
            })}
          </div>
        </div>
      )}

      {showSavedToolsByFilter && filteredSavedTools.length > 0 && (
        <div className="discovery-feed" role="feed" aria-label="Saved tools">
          <header className="category-header">
            <h2 className="category-title">
              <span
                className="category-indicator"
                style={{ backgroundColor: getCategoryTone("Tools") }}
                aria-hidden="true"
              />
              Saved tools
            </h2>
            <span className="category-count">{filteredSavedTools.length} {filteredSavedTools.length === 1 ? "tool" : "tools"}</span>
          </header>
          <div className={layout === "list" ? "discovery-list" : "discovery-grid"} role="list" aria-label="Saved tools">
            {filteredSavedTools.map((tool) => (
              <div key={tool.url} className="discovery-card tool-card">
                <div className="tool-card-header">
                  <div className="tool-identity">
                    <span className="tool-icon" style={{ backgroundColor: getCategoryTone(tool.categories[0] || "Tools") }}>
                      {tool.icon_url ? (
                        <img src={tool.icon_url} alt="" aria-hidden="true" />
                      ) : (
                        <Sparkles size={16} aria-hidden="true" />
                      )}
                    </span>
                    <div className="tool-info">
                      <Link href={tool.url} target="_blank" rel="noopener noreferrer" className="tool-name">
                        {tool.name}
                      </Link>
                      <p className="tool-description">{tool.description}</p>
                    </div>
                  </div>
                  <WatchlistBookmarkButton
                    itemName={tool.name}
                    itemType="app"
                    isSaved={true}
                    isReady={isReady}
                    onToggle={() => onToggleSavedTool(tool)}
                  />
                </div>
                <div className="tool-meta">
                  <span className="tool-categories">
                    {tool.categories.slice(0, 3).map((cat) => (
                      <span key={cat} className="tool-category-tag">
                        {cat}
                      </span>
                    ))}
                  </span>
                  {tool.signals?.latest_update && (
                    <time className="tool-updated" dateTime={tool.signals.latest_update}>
                      Updated {formatDisplayDate(tool.signals.latest_update)}
                    </time>
                  )}
                </div>
                <ToolkitEntryEditor
                  itemName={tool.name}
                  details={tool}
                  onSave={(details) => onUpdateSavedToolDetails(tool.url, details)}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {showSavedModels && savedModels.length > 0 && (
        <div className="discovery-feed" role="feed" aria-label="Saved AI models">
          <header className="category-header">
            <h2 className="category-title">
              <span
                className="category-indicator"
                style={{ backgroundColor: getCategoryTone("Models") }}
                aria-hidden="true"
              />
              Saved AI models
            </h2>
            <span className="category-count">{savedModels.length} {savedModels.length === 1 ? "model" : "models"}</span>
          </header>
          <div className="discovery-grid" role="list" aria-label="Saved AI models">
            {savedModels.map((model) => (
              <article key={model.url} className="discovery-card toolkit-model-card" role="listitem">
                <div className="card-topline">
                  <span className="source-label">
                    <span className="source-dot" aria-hidden="true" />
                    {model.type === "huggingface" ? "Hugging Face model" : "OpenRouter model"}
                  </span>
                  <WatchlistBookmarkButton
                    itemName={model.name}
                    itemType="model"
                    isSaved={true}
                    isReady={isReady}
                    onToggle={() => onToggleSavedModel(model)}
                  />
                </div>
                <h3 className="discovery-title">
                  <Link href={model.url} target="_blank" rel="noopener noreferrer">{model.name}</Link>
                </h3>
                {model.description && <p className="discovery-description">{model.description}</p>}
                {model.tags && model.tags.length > 0 && (
                  <div className="toolkit-model-tags" aria-label="Model tags">
                    {model.tags.slice(0, 5).map((tag) => (
                      <span key={tag} className="tool-category-tag">{tag}</span>
                    ))}
                  </div>
                )}
                <ToolkitEntryEditor
                  itemName={model.name}
                  details={model}
                  onSave={(details) => onUpdateSavedModelDetails(model.url, details)}
                />
              </article>
            ))}
          </div>
        </div>
      )}

      {visibleSavedUpdates.length > 0 && (
        <div className="saved-updates-section">
          <header className="category-header">
            <h2 className="category-title">
              <Clock className="category-icon" aria-hidden="true" />
              Recent updates
            </h2>
            <span className="category-count">{visibleSavedUpdates.length} {visibleSavedUpdates.length === 1 ? "update" : "updates"}</span>
            {confirmClearUpdates ? (
              <div className="confirm-inline-actions">
                <button
                  type="button"
                  onClick={() => {
                    const count = visibleSavedUpdates.length;
                    visibleSavedUpdates.forEach((update) => markSavedUpdateReviewed(update.id));
                    setConfirmClearUpdates(false);
                    setLiveStatus(`Cleared ${count} saved project updates.`);
                  }}
                >
                  <Check size={14} aria-hidden="true" /> Confirm clear all
                </button>
                <button type="button" onClick={() => setConfirmClearUpdates(false)}>
                  <X size={14} aria-hidden="true" /> Cancel
                </button>
              </div>
            ) : (
              <button type="button" className="mark-reviewed-btn" onClick={() => setConfirmClearUpdates(true)}>
                Clear all
              </button>
            )}
          </header>
          <div className="updates-list" role="feed" aria-label="Saved item updates">
            {visibleSavedUpdates.map((update) => (
              <div key={update.id} className="update-item">
                <div className="update-icon">
                  {update.kind === "app_update" ? <Clock size={16} aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
                </div>
                <div className="update-content">
                  <p className="update-message">{update.message}</p>
                  <time className="update-time" dateTime={update.occurredAt}>
                    {formatDisplayDate(update.occurredAt)}
                  </time>
                </div>
                {update.item && toolsByUrl.has(update.item.url) && (
                  <WatchlistBookmarkButton
                    itemName={toolsByUrl.get(update.item.url)!.name}
                    itemType="app"
                    isSaved={true}
                    isReady={isReady}
                    onToggle={() => onToggleSavedTool(toolsByUrl.get(update.item.url)!)}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {watchlistCategory === "repositories" && savedItems.length === 0 && hasSavedEntries && (
        <p className="watchlist-category-empty">No repositories tracked yet. Search above to add one.</p>
      )}

      {watchlistCategory === "apps" && savedTools.length === 0 && hasSavedEntries && (
        <p className="watchlist-category-empty">No apps saved yet. Search above to add one.</p>
      )}

      {showSavedToolsByFilter && filteredSavedTools.length === 0 && savedTools.length > 0 && (
        <p className="watchlist-category-empty">No watched apps match &ldquo;{watchlistQuery}&rdquo;.</p>
      )}
      {watchlistCategory === "models" && savedModels.length === 0 && hasSavedEntries && (
        <p className="watchlist-category-empty">No AI models saved yet. Search above to add one.</p>
      )}
    </>
  );
}

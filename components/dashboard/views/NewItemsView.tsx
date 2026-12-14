"use client";

import { Sparkles, Check, X } from "lucide-react";
import { useState } from "react";
import { DiscoveryCard } from "@/components/discoveries/discovery-card";
import { getCategoryTone } from "@/lib/category-theme";
import { getObservedGrowthPercent, getObservedStarChange, canonicalGithubUrl, type ObservedStarChange } from "@/lib/trends";
import { RISING_MAX_STARS, risingVelocityScore } from "@/lib/front-page";
import type { RadarItem, RadarReport } from "@/types/radar";
import type { RadarProjectTrend } from "@/types/radar";
import type { AudienceFilter } from "@/types/radar";
import { appUrlKey } from "../utils";

interface NewItemsViewProps {
  newItems: RadarItem[];
  visibleLimit: number;
  setVisibleLimit: React.Dispatch<React.SetStateAction<number>>;
  trendByUrl: Map<string, RadarProjectTrend>;
  initialReport: RadarReport | null;
  onOpenComparison: () => void;
  isCompareOpen: boolean;
  compareItems: RadarItem[];
  compareUrls: string[];
  layout: "card" | "list";
  audience: AudienceFilter;
  sort: "signal" | "rising" | "recent" | "engagement" | "name";
  confirmClearNew: boolean;
  setConfirmClearNew: (value: boolean) => void;
  onMarkNewItemsReviewed: () => void;
  liveStatus: string;
  setLiveStatus: (status: string) => void;
  toolsByUrl: Map<string, import("@/types/radar").DiscoveredTool>;
  profile: {
    savedItems: RadarItem[];
  };
  onToggleSaved: (item: RadarItem) => void;
  onToggleCompare: (item: RadarItem) => void;
}

export function NewItemsView({
  newItems,
  visibleLimit,
  setVisibleLimit,
  trendByUrl,
  initialReport,
  onOpenComparison,
  isCompareOpen,
  compareItems,
  compareUrls,
  layout,
  audience,
  sort,
  confirmClearNew,
  setConfirmClearNew,
  onMarkNewItemsReviewed,
  liveStatus,
  setLiveStatus,
  toolsByUrl,
  profile,
  onToggleSaved,
  onToggleCompare,
}: NewItemsViewProps) {
  const visibleItems = newItems.slice(0, visibleLimit);
  const showLoadMore = visibleLimit < newItems.length;
  const remainingCount = newItems.length - visibleItems.length;

  return (
    <>
      {newItems.length > 0 && (
        <div className="new-items-review-bar">
          <span>
            <Sparkles size={15} aria-hidden="true" /> {newItems.length} discoveries added since your previous visit.
          </span>
          {confirmClearNew ? (
            <div className="confirm-inline-actions">
              <button
                type="button"
                onClick={() => {
                  const count = newItems.length;
                  onMarkNewItemsReviewed();
                  setConfirmClearNew(false);
                  setLiveStatus(`Marked ${count} new items as reviewed.`);
                }}
              >
                <Check size={14} aria-hidden="true" /> Confirm mark all reviewed
              </button>
              <button type="button" onClick={() => setConfirmClearNew(false)}>
                <X size={14} aria-hidden="true" /> Cancel
              </button>
            </div>
          ) : (
            <button type="button" className="mark-reviewed-btn" onClick={() => setConfirmClearNew(true)}>
              Mark all reviewed <Check size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div className="discovery-feed" role="feed" aria-label="New discoveries">
        <header className="category-header new-items-header">
          <h2 className="category-title">
            <Sparkles className="category-icon" aria-hidden="true" />
            New since last visit
          </h2>
          <span className="category-count">{newItems.length} {newItems.length === 1 ? "item" : "items"}</span>
        </header>
        <div className={layout === "list" ? "discovery-list" : "discovery-grid"} role="list" aria-label="New discoveries">
          {visibleItems.map((item) => {
            const itemUrl = canonicalGithubUrl(item.url);
            const trend = itemUrl ? trendByUrl.get(itemUrl) : undefined;
            const isCompared = compareUrls.includes(item.url);
            const isGeneralDiscussion = item.category === "Discussion" || item.title.includes("Hacker News");
            const trendDelta = trend ? getObservedStarChange(trend)?.delta ?? null : null;
            const matchedTool = item.external_url ? toolsByUrl.get(appUrlKey(item.external_url)) : undefined;
            const isSaved = profile.savedItems.some((saved) => saved.url === item.url);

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
              />
            );
          })}
        </div>
      </div>

      {showLoadMore && (
        <div className="discovery-pagination">
          <span>Showing {visibleItems.length} of {newItems.length} new items</span>
          <div className="discovery-pagination-actions">
            <button
              type="button"
              className="button-secondary"
              onClick={() => setVisibleLimit((prev) => prev + 24)}
            >
              Show {Math.min(24, remainingCount)} more
            </button>
            <button
              type="button"
              className="pagination-show-all"
              onClick={() => setVisibleLimit(newItems.length)}
            >
              Show all ({newItems.length})
            </button>
          </div>
        </div>
      )}
    </>
  );
}
"use client";

import { useMemo } from "react";
import { Download, ExternalLink, Sparkles } from "lucide-react";
import Link from "next/link";
import { DiscoveryCard } from "@/components/discoveries/discovery-card";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { getCategoryTone } from "@/lib/category-theme";
import { formatDisplayDate, stripDecorativeEmoji } from "@/lib/format";
import { getObservedGrowthPercent, getObservedStarChange, canonicalGithubUrl, type ObservedStarChange } from "@/lib/trends";
import { RISING_MAX_STARS, risingVelocityScore } from "@/lib/front-page";
import type { RadarItem, RadarReport } from "@/types/radar";
import type { RadarProjectTrend } from "@/types/radar";
import type { AudienceFilter } from "@/types/radar";
import { appUrlKey } from "../utils";

interface DiscoverViewProps {
  groupedItems: [string, RadarItem[]][];
  visibleItems: RadarItem[];
  visibleLimit: number;
  setVisibleLimit: React.Dispatch<React.SetStateAction<number>>;
  filteredItemsCount: number;
  projectItemsCount: number;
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
  activeCategoryLabel: string;
  toolsByUrl: Map<string, import("@/types/radar").DiscoveredTool>;
  profile: {
    savedItems: RadarItem[];
  };
  onToggleSaved: (item: RadarItem) => void;
  onToggleCompare: (item: RadarItem) => void;
}

export function DiscoverView({
  groupedItems,
  visibleItems,
  visibleLimit,
  setVisibleLimit,
  filteredItemsCount,
  projectItemsCount,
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
  activeCategoryLabel,
  toolsByUrl,
  profile,
  onToggleSaved,
  onToggleCompare,
}: DiscoverViewProps) {
  if (filteredItemsCount === 0) {
    return null;
  }

  const showLoadMore = visibleLimit < projectItemsCount;
  const remainingCount = projectItemsCount - visibleItems.length;

  return (
    <>
      {groupedItems.length > 0 && (
        <div className="discovery-feed" role="feed" aria-label="Discoveries">
          {groupedItems.map(([categoryName, items]) => (
            <section key={categoryName} className="discovery-category" data-tone={getCategoryTone(categoryName)}>
              <div className="discovery-group-heading">
                <span className="group-dot" aria-hidden="true" />
                <h3>{categoryName}</h3>
                <span className="group-count">{items.length} {items.length === 1 ? "item" : "items"}</span>
              </div>
              <div className={layout === "list" ? "discovery-list" : "discovery-grid"}>
                {items.map((item) => {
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
            </section>
          ))}
        </div>
      )}

      {remainingCount > 0 && (
        <div className="discovery-pagination">
          <span>Showing {visibleItems.length} of {projectItemsCount} discoveries</span>
          <div className="discovery-pagination-actions">
            <button
              type="button"
              className="button-secondary"
              onClick={() => setVisibleLimit((current) => current + 24)}
            >
              Show {Math.min(24, remainingCount)} more
            </button>
            <button
              type="button"
              className="pagination-show-all"
              onClick={() => setVisibleLimit(projectItemsCount)}
            >
              Show all ({projectItemsCount})
            </button>
          </div>
        </div>
      )}
    </>
  );
}
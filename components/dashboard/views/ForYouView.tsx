"use client";

import { Sparkles } from "lucide-react";
import { DiscoveryCard } from "@/components/discoveries/discovery-card";
import { getCategoryTone } from "@/lib/category-theme";
import { getObservedGrowthPercent, getObservedStarChange, canonicalGithubUrl, type ObservedStarChange } from "@/lib/trends";
import { RISING_MAX_STARS, risingVelocityScore } from "@/lib/front-page";
import type { RadarItem, RadarReport } from "@/types/radar";
import type { RadarProjectTrend } from "@/types/radar";
import type { AudienceFilter } from "@/types/radar";
import { appUrlKey } from "../utils";

interface ForYouViewProps {
  forYouItems: RadarItem[];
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
  toolsByUrl: Map<string, import("@/types/radar").DiscoveredTool>;
  profile: {
    savedItems: RadarItem[];
  };
  onToggleSaved: (item: RadarItem) => void;
  onToggleCompare: (item: RadarItem) => void;
}

export function ForYouView({
  forYouItems,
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
  toolsByUrl,
  profile,
  onToggleSaved,
  onToggleCompare,
}: ForYouViewProps) {
  if (forYouItems.length === 0) {
    return null;
  }

  const visibleItems = forYouItems.slice(0, visibleLimit);
  const showLoadMore = visibleLimit < forYouItems.length;
  const remainingCount = forYouItems.length - visibleItems.length;

  return (
    <>
      <div className="discovery-feed" role="feed" aria-label="For you recommendations">
        <header className="category-header for-you-header">
          <h2 className="category-title">
            <Sparkles className="category-icon" aria-hidden="true" />
            For you
          </h2>
          <span className="category-count">{forYouItems.length} {forYouItems.length === 1 ? "match" : "matches"}</span>
        </header>
        <div className={layout === "list" ? "discovery-list" : "discovery-grid"} role="list" aria-label="Personalized recommendations">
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
          <span>Showing {visibleItems.length} of {forYouItems.length} recommendations</span>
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
              onClick={() => setVisibleLimit(forYouItems.length)}
            >
              Show all ({forYouItems.length})
            </button>
          </div>
        </div>
      )}
    </>
  );
}
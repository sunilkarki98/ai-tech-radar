"use client";

import { Bookmark, BookmarkCheck } from "lucide-react";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import type { DiscoveredTool, RadarItem } from "@/types/radar";

type WatchlistToggleButtonProps =
  | { item: RadarItem; tool?: never }
  | { tool: DiscoveredTool; item?: never };

export function WatchlistToggleButton(props: WatchlistToggleButtonProps) {
  const { profile, isReady, toggleSaved, toggleSavedTool } = usePersonalRadar([]);

  const isSaved = props.item
    ? profile.savedItems.some((saved) => saved.url === props.item.url)
    : profile.savedTools.some((saved) => saved.url === props.tool.url);
  const itemName = props.item ? props.item.title : props.tool.name;
  const label = isSaved
    ? `Remove ${itemName} from Watchlist`
    : `Save ${itemName} to Watchlist`;

  function handleToggle() {
    if (props.item) toggleSaved(props.item);
    else if (props.tool) toggleSavedTool(props.tool);
  }

  return (
    <button
      type="button"
      className={`button-secondary watchlist-detail-button ${isSaved ? "is-saved" : ""}`}
      onClick={handleToggle}
      disabled={!isReady}
      aria-pressed={isSaved}
      aria-label={label}
      title={label}
    >
      {isSaved ? <BookmarkCheck size={15} aria-hidden="true" /> : <Bookmark size={15} aria-hidden="true" />}
      <span className="sr-only">{label}</span>
    </button>
  );
}

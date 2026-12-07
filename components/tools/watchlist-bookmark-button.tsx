"use client";

import { Bookmark, BookmarkCheck } from "lucide-react";

export function WatchlistBookmarkButton({
  itemName,
  itemType,
  visibleLabel,
  isSaved,
  isReady,
  onToggle,
}: {
  itemName: string;
  itemType?: "app" | "repository";
  visibleLabel?: string;
  isSaved: boolean;
  isReady: boolean;
  onToggle: () => void;
}) {
  const itemLabel = itemType ? ` ${itemType}` : "";
  const label = isSaved
    ? `Remove ${itemName}${itemLabel} from Watchlist`
    : `Save ${itemName}${itemLabel} to Watchlist`;

  return (
    <button
      type="button"
      className={`watchlist-bookmark-button${isSaved ? " is-saved" : ""}`}
      onClick={onToggle}
      disabled={!isReady}
      aria-label={label}
      aria-pressed={isSaved}
      title={label}
    >
      {isSaved
        ? <BookmarkCheck size={15} aria-hidden="true" />
        : <Bookmark size={15} aria-hidden="true" />}
      {visibleLabel && <span aria-hidden="true">{visibleLabel}</span>}
      <span className="sr-only">{isSaved ? "Saved" : "Save"}</span>
    </button>
  );
}

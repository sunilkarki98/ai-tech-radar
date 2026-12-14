"use client";

import { Bookmark, BookmarkCheck } from "lucide-react";

export function WatchlistBookmarkButton({
  itemName,
  itemType,
  visibleLabel,
  variant = "default",
  className,
  isSaved,
  isReady,
  onToggle,
}: {
  itemName: string;
  itemType?: "app" | "repository" | "model" | "workflow";
  visibleLabel?: string;
  variant?: "default" | "tile";
  className?: string;
  isSaved: boolean;
  isReady: boolean;
  onToggle: () => void;
}) {
  const itemLabel = itemType ? ` ${itemType}` : "";
  const label = isSaved
    ? `Remove ${itemName}${itemLabel} from Watchlist`
    : `Save ${itemName}${itemLabel} to Watchlist`;

  const resolvedClassName = className
    ? `${className}${isSaved ? " is-saved" : ""}`
    : `watchlist-bookmark-button${isSaved ? " is-saved" : ""}`;

  return (
    <button
      type="button"
      className={resolvedClassName}
      onClick={onToggle}
      disabled={!isReady}
      aria-label={label}
      aria-pressed={isSaved}
      title={label}
    >
      {isSaved
        ? <BookmarkCheck size={15} aria-hidden="true" />
        : <Bookmark size={15} aria-hidden="true" />}
      {variant === "tile"
        ? <span aria-hidden="true">{isSaved ? "Saved" : "Save"}</span>
        : visibleLabel && <span aria-hidden="true">{visibleLabel}</span>}
      <span className="sr-only">{isSaved ? "Saved" : "Save"}</span>
    </button>
  );
}

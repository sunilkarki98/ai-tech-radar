import Link from "next/link";
import { ArrowUpRight, BellRing, Check, CheckCircle2 } from "lucide-react";
import { formatDisplayDate, stripDecorativeEmoji } from "@/lib/format";
import { getProjectSlug } from "@/lib/project-slug";
import type { SavedProjectUpdate } from "@/lib/personal-radar-updates";

interface SavedUpdatesPanelProps {
  updates: SavedProjectUpdate[];
  confirmClearUpdates: boolean;
  onConfirmClearChange: (confirm: boolean) => void;
  onMarkAllReviewed: () => void;
  onDismissUpdate: (id: string) => void;
  onViewWatchlist: () => void;
}

export function SavedUpdatesPanel({
  updates,
  confirmClearUpdates,
  onConfirmClearChange,
  onMarkAllReviewed,
  onDismissUpdate,
  onViewWatchlist,
}: SavedUpdatesPanelProps) {
  return (
    <section className="saved-updates-panel" aria-label="Saved project updates">
      {updates.length > 0 ? (
        <>
          <div className="saved-updates-toolbar">
            <span>
              <BellRing size={15} aria-hidden="true" />
              {updates.length} update{updates.length === 1 ? "" : "s"} in your watchlist
            </span>
            {confirmClearUpdates ? (
              <div className="confirm-inline-actions">
                <button type="button" onClick={onMarkAllReviewed}>
                  Confirm clear updates
                </button>
                <button type="button" onClick={() => onConfirmClearChange(false)}>
                  Cancel
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => onConfirmClearChange(true)}>
                Mark all reviewed <Check size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="saved-updates-list">
            {updates.map((update) => (
              <article className="saved-update-card" data-kind={update.kind} key={update.id}>
                <div className="saved-update-topline">
                  <span className={`saved-update-kind is-${update.kind}`}>
                    {update.kind === "release"
                      ? "New release"
                      : update.kind === "app_update"
                        ? "App update"
                        : "Push activity"}
                  </span>
                  <time dateTime={update.occurredAt}>
                    {formatDisplayDate(update.occurredAt) ?? update.occurredAt}
                  </time>
                </div>
                <h3>
                  {update.kind === "app_update" ||
                  update.item.category === "Custom tracked repository" ? (
                    <a href={update.linkUrl || update.item.url} target="_blank" rel="noreferrer">
                      {stripDecorativeEmoji(update.item.title)}
                    </a>
                  ) : (
                    <Link href={`/tools/${getProjectSlug(update.item.title)}`}>
                      {stripDecorativeEmoji(update.item.title)}
                    </Link>
                  )}
                </h3>
                <p>{stripDecorativeEmoji(update.message)}</p>
                <div className="saved-update-footer">
                  <span>{update.item.category}</span>
                  <div>
                    <a href={update.linkUrl} target="_blank" rel="noreferrer">
                      {update.kind === "release"
                        ? "View release"
                        : update.kind === "app_update"
                          ? "Open update"
                          : "View repository"}
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </a>
                    <button type="button" onClick={() => onDismissUpdate(update.id)}>
                      Dismiss
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <div className="personal-empty-prompt saved-updates-empty">
          <CheckCircle2 size={18} aria-hidden="true" />
          <div>
            <strong>No changes to your saved projects yet.</strong>
            <p>Published releases and newer GitHub pushes for saved repositories appear here.</p>
          </div>
          <button type="button" onClick={onViewWatchlist}>
            View watchlist
          </button>
        </div>
      )}
    </section>
  );
}

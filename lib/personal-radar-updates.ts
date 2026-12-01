import type { RadarItem } from "@/types/radar";

export type SavedProjectUpdateKind = "release" | "activity";

export interface SavedProjectUpdate {
  id: string;
  kind: SavedProjectUpdateKind;
  item: RadarItem;
  message: string;
  occurredAt: string;
  linkUrl: string;
}

function isRadarItem(value: unknown): value is RadarItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.title === "string" &&
    typeof item.url === "string" &&
    typeof item.category === "string"
  );
}

export function isSavedProjectUpdate(value: unknown): value is SavedProjectUpdate {
  if (!value || typeof value !== "object") return false;
  const update = value as Record<string, unknown>;
  return (
    typeof update.id === "string" &&
    (update.kind === "release" || update.kind === "activity") &&
    isRadarItem(update.item) &&
    typeof update.message === "string" &&
    typeof update.occurredAt === "string" &&
    typeof update.linkUrl === "string"
  );
}

/**
 * Detect only meaningful changes supported by collected source fields:
 * a new published release, or a newer Git push timestamp.
 * Stars, repository metadata edits and vague updated_at changes are ignored.
 */
export function detectSavedProjectUpdates(
  previous: RadarItem,
  current: RadarItem,
): SavedProjectUpdate[] {
  if (previous.url !== current.url) return [];

  const updates: SavedProjectUpdate[] = [];
  const previousTag = previous.latest_release_tag?.trim();
  const currentTag = current.latest_release_tag?.trim();
  const previousReleaseDate = previous.latest_release_published_at;
  const currentReleaseDate = current.latest_release_published_at;
  const releaseDateAdvanced =
    !previousReleaseDate ||
    !currentReleaseDate ||
    (Date.parse(currentReleaseDate) > Date.parse(previousReleaseDate));

  if (
    previousTag &&
    currentTag &&
    previousTag !== currentTag &&
    current.release_lookup_status === "found" &&
    releaseDateAdvanced
  ) {
    const occurredAt = currentReleaseDate || current.pushed_at || new Date().toISOString();
    updates.push({
      id: `${current.url}::release::${currentTag}`,
      kind: "release",
      item: current,
      message: `Published a new release: ${currentTag}.`,
      occurredAt,
      linkUrl: current.latest_release_url || current.url,
    });
  }

  const previousPush = previous.pushed_at ? Date.parse(previous.pushed_at) : NaN;
  const currentPushedAt = current.pushed_at;
  const currentPush = currentPushedAt ? Date.parse(currentPushedAt) : NaN;
  if (
    currentPushedAt &&
    Number.isFinite(previousPush) &&
    Number.isFinite(currentPush) &&
    currentPush > previousPush
  ) {
    updates.push({
      id: `${current.url}::activity::${currentPushedAt}`,
      kind: "activity",
      item: current,
      message: `New repository activity was recorded on ${currentPushedAt.slice(0, 10)}.`,
      occurredAt: currentPushedAt,
      linkUrl: current.url,
    });
  }

  return updates;
}

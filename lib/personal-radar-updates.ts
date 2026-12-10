import type { DiscoveredTool, RadarItem } from "../types/radar.ts";

export type SavedProjectUpdateKind = "release" | "activity" | "app_update";

export interface SavedProjectUpdate {
  id: string;
  kind: SavedProjectUpdateKind;
  item: RadarItem;
  message: string;
  occurredAt: string;
  linkUrl: string;
}

export function isSafeWebUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isRadarItem(value: unknown): value is RadarItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.title === "string" &&
    isSafeWebUrl(item.url) &&
    typeof item.category === "string" &&
    (item.latest_release_url === undefined ||
      item.latest_release_url === null ||
      isSafeWebUrl(item.latest_release_url))
  );
}

export function isSavedProjectUpdate(value: unknown): value is SavedProjectUpdate {
  if (!value || typeof value !== "object") return false;
  const update = value as Record<string, unknown>;
  return (
    typeof update.id === "string" &&
    (update.kind === "release" ||
      update.kind === "activity" ||
      update.kind === "app_update") &&
    isRadarItem(update.item) &&
    typeof update.message === "string" &&
    typeof update.occurredAt === "string" &&
    isSafeWebUrl(update.linkUrl)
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
    Date.parse(currentReleaseDate) > Date.parse(previousReleaseDate);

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
      linkUrl: isSafeWebUrl(current.latest_release_url) ? current.latest_release_url : current.url,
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

/**
 * Detect changelog, release, or verified update-timestamp changes on saved live apps
 * and Spaces without firing alerts when only like or star counts change.
 */
export function detectSavedToolUpdates(
  previous: DiscoveredTool,
  current: DiscoveredTool,
): SavedProjectUpdate[] {
  if (previous.url !== current.url) return [];

  const prevAtRaw = previous.signals?.updated_at ?? previous.published_at ?? null;
  const currAtRaw = current.signals?.updated_at ?? current.published_at ?? null;
  const prevMs = prevAtRaw ? Date.parse(prevAtRaw) : NaN;
  const currMs = currAtRaw ? Date.parse(currAtRaw) : NaN;
  const timeAdvanced =
    Number.isFinite(prevMs) && Number.isFinite(currMs) && currMs > prevMs;

  const prevLabel = previous.signals?.latest_update?.trim();
  const currLabel = current.signals?.latest_update?.trim();
  const labelChanged =
    Boolean(currLabel) &&
    currLabel !== prevLabel &&
    (!Number.isFinite(prevMs) || !Number.isFinite(currMs) || currMs >= prevMs);

  if (!timeAdvanced && !labelChanged) return [];

  const occurredAt = currAtRaw || new Date().toISOString();
  const updateKey = currLabel || occurredAt;
  const linkUrl = isSafeWebUrl(current.signals?.latest_update_url)
    ? current.signals.latest_update_url
    : current.url;
  const message = currLabel
    ? `Updated: ${currLabel}.`
    : `New app or Space activity recorded on ${occurredAt.slice(0, 10)}.`;

  return [
    {
      id: `${current.url}::app_update::${updateKey}`,
      kind: "app_update",
      item: {
        title: current.name,
        url: current.url,
        category: current.categories[0] ?? "Live app",
        description: current.description,
      },
      message,
      occurredAt,
      linkUrl,
    },
  ];
}

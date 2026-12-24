"use client";

import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { normalizeWatchlistUrl } from "@/lib/personal-radar-updates";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import type { DiscoveredTool, RadarItem, SavedModel } from "@/types/radar";

/**
 * Save action for one category-hub row. Mirrors the tool-profile save
 * logic: models save as models, a combined app+repo entity saves both
 * halves, everything else saves whichever record it has. Renders nothing
 * when there is no saveable record (e.g. a model that cannot be saved).
 */
export function CategoryHubSaveButton({
  title,
  kinds,
  tool,
  radarItem,
  model,
}: {
  title: string;
  kinds: readonly string[];
  tool?: DiscoveredTool;
  radarItem?: RadarItem;
  model?: SavedModel | null;
}) {
  const { profile, isReady, toggleSaved, toggleSavedTool, toggleSavedModel } =
    usePersonalRadar([]);

  const isModel = kinds.includes("models");
  const modelSaved = Boolean(
    model &&
      profile.savedModels.some(
        (saved) => normalizeWatchlistUrl(saved.url) === normalizeWatchlistUrl(model.url),
      ),
  );
  const toolSaved = Boolean(
    tool &&
      profile.savedTools.some(
        (saved) => normalizeWatchlistUrl(saved.url) === normalizeWatchlistUrl(tool.url),
      ),
  );
  const repoSaved = Boolean(
    radarItem &&
      profile.savedItems.some(
        (saved) => normalizeWatchlistUrl(saved.url) === normalizeWatchlistUrl(radarItem.url),
      ),
  );
  const isCombined = Boolean(tool && radarItem && kinds.includes("repos"));
  const isSaved = isModel ? modelSaved : toolSaved || repoSaved;

  if (isModel ? !model : !tool && !radarItem) return null;

  function handleToggle() {
    if (isModel) {
      if (model) toggleSavedModel(model);
      return;
    }
    if (isCombined) {
      if (toolSaved || repoSaved) {
        if (toolSaved && tool) toggleSavedTool(tool);
        if (repoSaved && radarItem) toggleSaved(radarItem);
      } else {
        if (tool) toggleSavedTool(tool);
        if (radarItem) toggleSaved(radarItem);
      }
      return;
    }
    if (tool) toggleSavedTool(tool);
    else if (radarItem) toggleSaved(radarItem);
  }

  return (
    <WatchlistBookmarkButton
      itemName={title}
      visibleLabel={isSaved ? "Saved" : "Save"}
      isSaved={isSaved}
      isReady={isReady}
      onToggle={handleToggle}
    />
  );
}

import type { DiscoveredTool, ModelCheckResult, RadarItem, SavedModel } from "../types/radar.ts";

export type SavedProjectUpdateKind = "release" | "activity" | "app_update" | "model_update";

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

export function normalizeWatchlistUrl(value: string): string {
  try {
    const parsed = new URL(value.trim());
    parsed.hash = "";
    parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (parsed.hostname === "github.com") {
      parsed.pathname = parsed.pathname.replace(/\/+$/, "").replace(/\.git$/i, "").toLowerCase() || "/";
    } else if (parsed.hostname === "openrouter.ai") {
      // OpenRouter model ids may end in ":free"; catalog URLs encode that colon
      // while saved records have historically used the literal character.
      parsed.pathname = parsed.pathname.replace(/%3a/gi, ":").replace(/\/+$/, "") || "/";
    } else if (parsed.pathname !== "/") {
      parsed.pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    }
    return parsed.toString();
  } catch {
    return value.trim().replace(/\/+$/, "").toLowerCase();
  }
}

function maxTimestampMs(values: Array<string | null | undefined>): number {
  let latest = NaN;
  for (const raw of values) {
    if (!raw) continue;
    const ms = Date.parse(raw);
    if (Number.isFinite(ms) && (!Number.isFinite(latest) || ms > latest)) {
      latest = ms;
    }
  }
  return latest;
}

function radarItemFreshnessMs(item: RadarItem): number {
  return maxTimestampMs([
    item.latest_release_published_at,
    item.pushed_at,
    item.updated,
  ]);
}

function discoveredToolFreshnessMs(tool: DiscoveredTool): number {
  const signalMs = maxTimestampMs([tool.signals?.updated_at, tool.published_at]);
  if (Number.isFinite(signalMs)) return signalMs;
  return maxTimestampMs([tool.verification?.verified_at]);
}

const SAVED_TOOLKIT_METADATA_KEYS = [
  "status",
  "purpose",
  "integrationLocation",
  "addedAt",
  "lastCheckedAt",
  "lastCheckResult",
] as const;

function savedToolkitMetadata(source: object): Record<string, unknown> {
  const record = source as Record<string, unknown>;
  const metadata: Record<string, unknown> = {};
  for (const key of SAVED_TOOLKIT_METADATA_KEYS) {
    if (key in record) metadata[key] = record[key];
  }
  return metadata;
}

/**
 * Merges a catalog snapshot into a saved RadarItem without regressing newer live-checked telemetry.
 * Always preserves user toolkit metadata (status, notes, check history, addedAt).
 */
export function mergeSavedRadarItem<T extends RadarItem>(saved: T, catalogItem: RadarItem): T {
  const savedMs = radarItemFreshnessMs(saved);
  const catalogMs = radarItemFreshnessMs(catalogItem);
  const metadata = savedToolkitMetadata(saved);
  if (Number.isFinite(savedMs) && (!Number.isFinite(catalogMs) || savedMs > catalogMs)) {
    return {
      ...catalogItem,
      ...saved,
      ...(catalogItem.readme_summary && !saved.readme_summary ? { readme_summary: catalogItem.readme_summary } : {}),
      ...(catalogItem.audience_evidence && !saved.audience_evidence ? { audience_evidence: catalogItem.audience_evidence } : {}),
      ...(catalogItem.categories && !saved.categories ? { categories: catalogItem.categories } : {}),
      ...metadata,
    } as T;
  }
  return {
    ...catalogItem,
    ...metadata,
  } as T;
}

/**
 * Merges a catalog tool snapshot into a saved DiscoveredTool without regressing newer live telemetry.
 * Always preserves user toolkit metadata (status, notes, check history, addedAt).
 */
export function mergeSavedDiscoveredTool<T extends DiscoveredTool>(
  saved: T,
  catalogTool: DiscoveredTool,
): T {
  const savedMs = discoveredToolFreshnessMs(saved);
  const catalogMs = discoveredToolFreshnessMs(catalogTool);
  const metadata = savedToolkitMetadata(saved);
  if (Number.isFinite(savedMs) && (!Number.isFinite(catalogMs) || savedMs > catalogMs)) {
    return {
      ...catalogTool,
      ...saved,
      ...(catalogTool.icon_url && !saved.icon_url ? { icon_url: catalogTool.icon_url } : {}),
      ...metadata,
    } as T;
  }
  return {
    ...catalogTool,
    ...(saved.icon_url && !catalogTool.icon_url ? { icon_url: saved.icon_url } : {}),
    ...metadata,
  } as T;
}

export interface LiveCheckEntryInput {
  requested?: string;
  canonicalUrl?: string;
  item?: RadarItem;
  tool?: DiscoveredTool;
  model?: SavedModel;
  modelCheck?: ModelCheckResult;
}

export interface ReconcileResult<
  TItem extends RadarItem,
  TTool extends DiscoveredTool,
  TModel extends SavedModel = SavedModel,
> {
  savedItems: TItem[];
  savedTools: TTool[];
  savedModels: TModel[];
  savedProjectUpdates: SavedProjectUpdate[];
  modelBaselines: Record<string, string>;
  checked: number;
  alertsAdded: number;
}

function mergeCheckedModel<TModel extends SavedModel>(
  existing: TModel,
  catalogModel: SavedModel | undefined,
  check: ModelCheckResult,
  modelBaselines: Record<string, string>,
  updatesMap: Map<string, SavedProjectUpdate>,
): { model: TModel; alertAdded: boolean } {
  let updated: TModel = existing;
  if (catalogModel) {
    updated = {
      ...existing,
      ...catalogModel,
      status: existing.status,
      purpose: existing.purpose,
      integrationLocation: existing.integrationLocation,
      addedAt: existing.addedAt,
      lastCheckedAt: existing.lastCheckedAt,
      lastCheckResult: existing.lastCheckResult,
    } as TModel;
  }

  if (updated.type === "openrouter") {
    return { model: updated, alertAdded: false };
  }

  if (check.error) {
    return {
      model: {
        ...updated,
        lastCheckedAt: check.checkedAt,
        lastCheckResult: check,
      } as TModel,
      alertAdded: false,
    };
  }

  const previousRevision =
    check.previousRevision ??
    modelBaselines[updated.modelId] ??
    existing.lastCheckResult?.currentRevision;
  const currentRevision = check.currentRevision;
  const revisionChanged = Boolean(
    check.revisionChanged ||
      (previousRevision && currentRevision && previousRevision !== currentRevision),
  );
  const finalCheck: ModelCheckResult = {
    ...check,
    previousRevision,
    revisionChanged,
  };

  if (currentRevision) {
    modelBaselines[updated.modelId] = currentRevision;
  }

  const nextModel = {
    ...updated,
    lastCheckedAt: check.checkedAt,
    lastCheckResult: finalCheck,
  } as TModel;

  let alertAdded = false;
  if (revisionChanged && currentRevision) {
    const updateId = `${nextModel.url}::model_update::${currentRevision}`;
    if (!updatesMap.has(updateId)) {
      updatesMap.set(updateId, {
        id: updateId,
        kind: "model_update",
        item: {
          title: nextModel.name,
          url: nextModel.url,
          category: nextModel.type === "huggingface" ? "Hugging Face model" : "OpenRouter model",
          ...(nextModel.description ? { description: nextModel.description } : {}),
        },
        message: previousRevision
          ? `Model revision changed (${previousRevision.slice(0, 7)} → ${currentRevision.slice(0, 7)}).`
          : `Model revision changed (${currentRevision.slice(0, 7)}).`,
        occurredAt: check.checkedAt,
        linkUrl: nextModel.url,
      });
      alertAdded = true;
    }
  }

  return { model: nextModel, alertAdded };
}

export function reconcileLiveCheckResults<
  TItem extends RadarItem,
  TTool extends DiscoveredTool,
  TModel extends SavedModel = SavedModel,
>(options: {
  savedItems: TItem[];
  savedTools: TTool[];
  savedModels?: TModel[];
  savedProjectUpdates: SavedProjectUpdate[];
  modelBaselines?: Record<string, string>;
  entries: LiveCheckEntryInput[];
  addNew?: boolean;
}): ReconcileResult<TItem, TTool, TModel> {
  const updatesMap = new Map(options.savedProjectUpdates.map((u) => [u.id, u]));
  const itemsByNorm = new Map<string, TItem>(
    options.savedItems.map((item) => [normalizeWatchlistUrl(item.url), item]),
  );
  const toolsByNorm = new Map<string, TTool>(
    options.savedTools.map((tool) => [normalizeWatchlistUrl(tool.url), tool]),
  );
  const modelsByNorm = new Map<string, TModel>(
    (options.savedModels ?? []).map((model) => [normalizeWatchlistUrl(model.url), model]),
  );
  const modelBaselines: Record<string, string> = { ...(options.modelBaselines ?? {}) };

  let checked = 0;
  let alertsAdded = 0;

  for (const entry of options.entries) {
    const candidateKeys = [entry.requested, entry.canonicalUrl]
      .filter((value): value is string => Boolean(value))
      .map(normalizeWatchlistUrl);

    if (entry.item && isRadarItem(entry.item)) {
      checked += 1;
      const itemNorm = normalizeWatchlistUrl(entry.item.url);
      const matchedKey = [itemNorm, ...candidateKeys].find((key) => itemsByNorm.has(key));
      const existing = matchedKey ? itemsByNorm.get(matchedKey) : undefined;
      if (existing) {
        const normalizedExisting: TItem = existing.url === entry.item.url
          ? existing
          : ({ ...existing, url: entry.item.url } as TItem);
        for (const update of detectSavedProjectUpdates(normalizedExisting, entry.item)) {
          if (!updatesMap.has(update.id)) {
            updatesMap.set(update.id, update);
            alertsAdded += 1;
          }
        }
        if (matchedKey && matchedKey !== itemNorm) itemsByNorm.delete(matchedKey);
        itemsByNorm.set(itemNorm, mergeSavedRadarItem(normalizedExisting, entry.item));
      } else if (options.addNew) {
        itemsByNorm.set(itemNorm, entry.item as TItem);
      }
    }

    if (entry.tool) {
      checked += 1;
      const toolNorm = normalizeWatchlistUrl(entry.tool.url);
      const matchedKey = [toolNorm, ...candidateKeys].find((key) => toolsByNorm.has(key));
      const existing = matchedKey ? toolsByNorm.get(matchedKey) : undefined;
      if (existing) {
        const normalizedExisting: TTool = existing.url === entry.tool.url
          ? existing
          : ({ ...existing, url: entry.tool.url } as TTool);
        for (const update of detectSavedToolUpdates(normalizedExisting, entry.tool)) {
          if (!updatesMap.has(update.id)) {
            updatesMap.set(update.id, update);
            alertsAdded += 1;
          }
        }
        if (matchedKey && matchedKey !== toolNorm) toolsByNorm.delete(matchedKey);
        toolsByNorm.set(toolNorm, mergeSavedDiscoveredTool(normalizedExisting, entry.tool));
      } else if (options.addNew) {
        toolsByNorm.set(toolNorm, entry.tool as TTool);
      }
    }

    if (entry.model || entry.modelCheck) {
      const modelUrl = entry.model?.url ?? entry.canonicalUrl ?? entry.requested;
      if (modelUrl) {
        const modelNorm = normalizeWatchlistUrl(modelUrl);
        const matchedKey = [modelNorm, ...candidateKeys].find((key) => modelsByNorm.has(key));
        const existing = matchedKey ? modelsByNorm.get(matchedKey) : undefined;
        if (existing) {
          checked += 1;
          const check = entry.modelCheck ?? {
            checkedAt: new Date().toISOString(),
            revisionChanged: false,
            hasUpdate: false,
          };
          const result = mergeCheckedModel(
            existing,
            entry.model,
            check,
            modelBaselines,
            updatesMap,
          );
          const normalizedModel: TModel =
            result.model.url === existing.url
              ? result.model
              : ({ ...result.model, url: entry.model?.url ?? existing.url } as TModel);
          if (matchedKey && matchedKey !== modelNorm) modelsByNorm.delete(matchedKey);
          modelsByNorm.set(modelNorm, normalizedModel);
          if (result.alertAdded) alertsAdded += 1;
        } else if (entry.model && options.addNew) {
          checked += 1;
          const check = entry.modelCheck;
          let added = entry.model as TModel;
          if (check) {
            if (!check.error && added.type === "huggingface" && check.currentRevision) {
              modelBaselines[added.modelId] = check.currentRevision;
            }
            added = {
              ...added,
              lastCheckedAt: check.checkedAt,
              lastCheckResult: check,
            } as TModel;
          }
          modelsByNorm.set(modelNorm, added);
        }
      }
    }
  }

  return {
    savedItems: [...itemsByNorm.values()],
    savedTools: [...toolsByNorm.values()],
    savedModels: [...modelsByNorm.values()],
    savedProjectUpdates: [...updatesMap.values()]
      .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
      .slice(0, 100),
    modelBaselines,
    checked,
    alertsAdded,
  };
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
      update.kind === "app_update" ||
      update.kind === "model_update") &&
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

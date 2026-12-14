"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import type {
  DiscoveredTool,
  RadarItem,
  SavedModel,
  ModelCheckResult,
  SavedWorkflowEntry,
  ToolkitCollection,
  ToolkitStatus,
  SavedRadarItem,
  SavedDiscoveredTool,
} from "@/types/radar";
import {
  RADAR_INTERESTS,
  ROLE_DEFAULT_INTERESTS,
  matchesRadarInterests,
  matchesToolInterests,
  resolveEffectiveInterests,
  type RadarInterestId,
} from "@/lib/radar-interests";
import {
  detectSavedProjectUpdates,
  detectSavedToolUpdates,
  isSafeWebUrl,
  mergeSavedDiscoveredTool,
  mergeSavedRadarItem,
  normalizeWatchlistUrl,
  reconcileLiveCheckResults,
  type LiveCheckEntryInput,
  type SavedProjectUpdate,
} from "@/lib/personal-radar-updates";

export {
  RADAR_INTERESTS,
  ROLE_DEFAULT_INTERESTS,
  matchesRadarInterests,
  matchesToolInterests,
  resolveEffectiveInterests,
  type RadarInterestId,
};

const STORAGE_KEY = "ai-tech-radar:personal:v1";
const MAX_STORED_NEW_ITEMS = 150;
const MAX_STORED_NEW_TOOLS = 100;
const MAX_STORED_NEW_MODELS = 100;
const MAX_SEEN_ITEM_URLS = 1500;
const MAX_SEEN_TOOL_URLS = 800;
const MAX_SEEN_MODEL_URLS = 800;
const MAX_PURPOSE_LENGTH = 500;
const MAX_INTEGRATION_LOCATION_LENGTH = 200;
const MAX_COLLECTIONS = 20;
const MAX_COLLECTION_NAME_LENGTH = 48;

export interface PersonalRadarState {
  preferencesSet: boolean;
  interests: RadarInterestId[];
  savedItems: SavedRadarItem[];
  savedTools: SavedDiscoveredTool[];
  savedModels: SavedModel[];
  savedWorkflows: SavedWorkflowEntry[];
  collections: ToolkitCollection[];
  collectionMemberships: Record<string, string[]>;
  newItems: RadarItem[];
  newTools: DiscoveredTool[];
  newModels: SavedModel[];
  savedProjectUpdates: SavedProjectUpdate[];
  seenItemUrls: string[];
  seenToolUrls: string[];
  seenModelUrls: string[];
  itemBaselineSet: boolean;
  toolBaselineSet: boolean;
  modelBaselineSet: boolean;
  modelBaselines: Record<string, string>; // HF modelId -> revision at baseline
  lastVisitAt: string | null;
  lastLiveCheckAt?: string | null;
}

const MAX_IMPORT_ITEMS_PER_KIND = 200;

interface PersonalRadarSnapshot extends PersonalRadarState {
  isReady: boolean;
  previousVisitAt: string | null;
}

const EMPTY_PROFILE: PersonalRadarState = {
  preferencesSet: false,
  interests: [],
  savedItems: [],
  savedTools: [],
  savedModels: [],
  savedWorkflows: [],
  collections: [],
  collectionMemberships: {},
  newItems: [],
  newTools: [],
  newModels: [],
  savedProjectUpdates: [],
  seenItemUrls: [],
  seenToolUrls: [],
  seenModelUrls: [],
  itemBaselineSet: false,
  toolBaselineSet: false,
  modelBaselineSet: false,
  modelBaselines: {},
  lastVisitAt: null,
  lastLiveCheckAt: null,
};

const EMPTY_SNAPSHOT: PersonalRadarSnapshot = {
  ...EMPTY_PROFILE,
  isReady: false,
  previousVisitAt: null,
};

// A tiny external store keeps localStorage hydration out of render and lets
// React subscribe without synchronous setState calls inside effects.
let currentSnapshot: PersonalRadarSnapshot = EMPTY_SNAPSHOT;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return currentSnapshot;
}

function getServerSnapshot() {
  return EMPTY_SNAPSHOT;
}

function notify(next: PersonalRadarSnapshot) {
  currentSnapshot = next;
  for (const listener of listeners) listener();
}

function compactUpdateItem(item: RadarItem): RadarItem {
  return {
    title: item.title,
    url: item.url,
    category: item.category,
    ...(item.description ? { description: item.description } : {}),
  };
}

function compactSavedModelForStorage(model: SavedModel): SavedModel {
  return {
    ...model,
    // Keep only essential fields for storage
    purpose: trimImportedText(model.purpose, MAX_PURPOSE_LENGTH),
    integrationLocation: trimImportedText(model.integrationLocation, MAX_INTEGRATION_LOCATION_LENGTH),
  };
}

function mergeSavedModelWithCatalog(saved: SavedModel, catalogModel: SavedModel): SavedModel {
  return {
    ...catalogModel,
    ...saved,
    id: catalogModel.id,
    type: catalogModel.type,
    modelId: catalogModel.modelId,
    name: catalogModel.name,
    description: catalogModel.description ?? saved.description,
    url: catalogModel.url,
    icon_url: catalogModel.icon_url ?? saved.icon_url,
    tags: catalogModel.tags?.length ? catalogModel.tags : saved.tags,
    status: saved.status,
    purpose: saved.purpose,
    integrationLocation: saved.integrationLocation,
    addedAt: saved.addedAt,
    lastCheckedAt: saved.lastCheckedAt,
    lastCheckResult: saved.lastCheckResult,
  };
}

function compactProfileForStorage(profile: PersonalRadarState): PersonalRadarState {
  return {
    ...profile,
    newItems: profile.newItems.slice(-MAX_STORED_NEW_ITEMS),
    newTools: profile.newTools.slice(-MAX_STORED_NEW_TOOLS),
    newModels: profile.newModels.slice(-MAX_STORED_NEW_MODELS),
    seenItemUrls: profile.seenItemUrls.slice(-MAX_SEEN_ITEM_URLS),
    seenToolUrls: profile.seenToolUrls.slice(-MAX_SEEN_TOOL_URLS),
    seenModelUrls: profile.seenModelUrls.slice(-MAX_SEEN_MODEL_URLS),
    savedModels: profile.savedModels.map(compactSavedModelForStorage),
    savedProjectUpdates: profile.savedProjectUpdates.map((update) => ({
      ...update,
      item: compactUpdateItem(update.item),
    })),
  };
}

function persistProfile(profile: PersonalRadarState) {
  const compacted = compactProfileForStorage(profile);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compacted));
  } catch {
    try {
      // Drop transient "new" queues first so saved watchlist items remain intact under tight quotas.
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...compacted, newItems: [], newTools: [] }),
      );
    } catch {
      // The product remains usable for this visit when browser storage is unavailable.
    }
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

function isDiscoveredToolItem(value: unknown): value is DiscoveredTool {
  if (!value || typeof value !== "object") return false;
  const tool = value as Record<string, unknown>;
  if (
    typeof tool.name !== "string" ||
    !isSafeWebUrl(tool.url) ||
    !Array.isArray(tool.categories) ||
    !Array.isArray(tool.discovery_sources)
  ) {
    return false;
  }
  if (tool.signals && typeof tool.signals === "object") {
    const signals = tool.signals as Record<string, unknown>;
    if (
      signals.latest_update_url !== undefined &&
      signals.latest_update_url !== null &&
      !isSafeWebUrl(signals.latest_update_url)
    ) {
      return false;
    }
  }
  return true;
}

function isSavedProjectUpdateRecord(value: unknown): value is SavedProjectUpdate {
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

function isValidToolkitStatus(value: unknown): value is ToolkitStatus {
  return value === "Considering" || value === "Testing" || value === "Using" || value === "Integrated";
}

function isSavedRadarItemCheckResult(
  value: unknown,
): value is NonNullable<SavedRadarItem["lastCheckResult"]> {
  return Boolean(
    value &&
      typeof value === "object" &&
      typeof (value as Record<string, unknown>).checkedAt === "string",
  );
}

function isSavedToolCheckResult(
  value: unknown,
): value is NonNullable<SavedDiscoveredTool["lastCheckResult"]> {
  return Boolean(
    value &&
      typeof value === "object" &&
      typeof (value as Record<string, unknown>).checkedAt === "string",
  );
}

function isSavedModel(value: unknown): value is SavedModel {
  if (!value || typeof value !== "object") return false;
  const model = value as Record<string, unknown>;
  if (!(
    typeof model.id === "string" &&
    (model.type === "huggingface" || model.type === "openrouter") &&
    typeof model.modelId === "string" &&
    typeof model.name === "string" &&
    model.name.trim().length > 0 &&
    isValidToolkitStatus(model.status) &&
    typeof model.addedAt === "string" &&
    (model.purpose === undefined || typeof model.purpose === "string") &&
    (model.integrationLocation === undefined || typeof model.integrationLocation === "string") &&
    (model.icon_url === undefined || isSafeWebUrl(model.icon_url)) &&
    (model.tags === undefined || (Array.isArray(model.tags) && model.tags.every((tag) => typeof tag === "string"))) &&
    (model.lastCheckedAt === undefined || typeof model.lastCheckedAt === "string") &&
    (model.lastCheckResult === undefined ||
      (typeof model.lastCheckResult === "object" && model.lastCheckResult !== null && typeof (model.lastCheckResult as Record<string, unknown>).checkedAt === "string"))
  )) return false;

  const type = model.type as SavedModel["type"];
  const modelId = model.modelId as string;
  const idPrefix = type === "huggingface" ? "hf:" : "openrouter:";
  const legacyIdPrefix = type === "huggingface" ? "huggingface:" : "openrouter:";
  if (modelId.length > 201) return false;
  if (model.id !== `${idPrefix}${modelId}` && model.id !== `${legacyIdPrefix}${modelId}`) return false;
  if (!/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(modelId) && type === "huggingface") return false;
  if (!/^[A-Za-z0-9._:-]+\/[A-Za-z0-9._:-]+$/.test(modelId) && type === "openrouter") return false;

  try {
    const url = new URL(String(model.url));
    const host = type === "huggingface" ? "huggingface.co" : "openrouter.ai";
    const segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    return url.protocol === "https:" &&
      !url.port &&
      url.hostname.toLowerCase().replace(/^www\./, "") === host &&
      segments.length === 2 &&
      segments.join("/") === modelId;
  } catch {
    return false;
  }
}

function sanitizeImportedModel(model: SavedModel): SavedModel {
  const url = `https://${model.type === "huggingface" ? "huggingface.co" : "openrouter.ai"}/${model.modelId}`;
  return {
    ...model,
    id: `${model.type === "huggingface" ? "hf" : "openrouter"}:${model.modelId}`,
    url,
    name: model.name.trim().slice(0, 180),
    description: trimImportedText(model.description, 500),
    tags: model.tags?.slice(0, 40).map((tag) => tag.trim().slice(0, 80)).filter(Boolean),
    icon_url: isSafeWebUrl(model.icon_url) ? model.icon_url : undefined,
    purpose: trimImportedText(model.purpose, MAX_PURPOSE_LENGTH),
    integrationLocation: trimImportedText(model.integrationLocation, MAX_INTEGRATION_LOCATION_LENGTH),
  };
}

function trimImportedText(value: string | undefined, maxLen: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen - 1)}…` : trimmed;
}

function addSavedRadarItemMetadata(item: RadarItem): SavedRadarItem {
  const saved = item as RadarItem & Partial<SavedRadarItem>;
  return {
    ...item,
    status: isValidToolkitStatus(saved.status) ? saved.status : "Considering",
    purpose: trimImportedText(saved.purpose, MAX_PURPOSE_LENGTH),
    integrationLocation: trimImportedText(saved.integrationLocation, MAX_INTEGRATION_LOCATION_LENGTH),
    addedAt: typeof saved.addedAt === "string" && saved.addedAt.trim()
      ? saved.addedAt
      : new Date().toISOString(),
    lastCheckedAt: typeof saved.lastCheckedAt === "string" ? saved.lastCheckedAt : undefined,
    lastCheckResult: isSavedRadarItemCheckResult(saved.lastCheckResult)
      ? saved.lastCheckResult
      : undefined,
  };
}

function addSavedToolMetadata(tool: DiscoveredTool): SavedDiscoveredTool {
  const saved = tool as DiscoveredTool & Partial<SavedDiscoveredTool>;
  return {
    ...tool,
    status: isValidToolkitStatus(saved.status) ? saved.status : "Considering",
    purpose: trimImportedText(saved.purpose, MAX_PURPOSE_LENGTH),
    integrationLocation: trimImportedText(saved.integrationLocation, MAX_INTEGRATION_LOCATION_LENGTH),
    addedAt: typeof saved.addedAt === "string" && saved.addedAt.trim()
      ? saved.addedAt
      : new Date().toISOString(),
    lastCheckedAt: typeof saved.lastCheckedAt === "string" ? saved.lastCheckedAt : undefined,
    lastCheckResult: isSavedToolCheckResult(saved.lastCheckResult)
      ? saved.lastCheckResult
      : undefined,
  };
}

function sanitizeImportedRadarItem(item: RadarItem): RadarItem {
  return {
    ...item,
    title: item.title.trim().slice(0, 180),
    description: trimImportedText(item.description, 500),
    readme_summary: trimImportedText(item.readme_summary, 800),
  };
}

function sanitizeImportedTool(tool: DiscoveredTool): DiscoveredTool {
  return {
    ...tool,
    name: tool.name.trim().slice(0, 180),
    description: trimImportedText(tool.description, 500) ?? "",
  };
}

function uniqueByUrl<T extends { url: string }>(items: T[]) {
  return [...new Map(items.map((item) => [normalizeWatchlistUrl(item.url), item])).values()];
}

function sanitizeSavedWorkflow(value: unknown): SavedWorkflowEntry | null {
  if (!value || typeof value !== "object") return null;
  const entry = value as Record<string, unknown>;
  if (typeof entry.slug !== "string" || !/^[a-z0-9-]+$/.test(entry.slug) || entry.slug.length > 80) {
    return null;
  }
  return {
    slug: entry.slug,
    status: isValidToolkitStatus(entry.status) ? entry.status : "Considering",
    ...(typeof entry.purpose === "string" && entry.purpose.trim()
      ? { purpose: entry.purpose.trim().slice(0, MAX_PURPOSE_LENGTH) }
      : {}),
    ...(typeof entry.integrationLocation === "string" && entry.integrationLocation.trim()
      ? { integrationLocation: entry.integrationLocation.trim().slice(0, MAX_INTEGRATION_LOCATION_LENGTH) }
      : {}),
    addedAt: typeof entry.addedAt === "string" ? entry.addedAt : new Date().toISOString(),
  };
}

function sanitizeToolkitCollection(value: unknown): ToolkitCollection | null {
  if (!value || typeof value !== "object") return null;
  const col = value as Record<string, unknown>;
  if (typeof col.id !== "string" || !col.id.trim() || typeof col.name !== "string") return null;
  const trimmedName = col.name.trim().slice(0, MAX_COLLECTION_NAME_LENGTH);
  if (!trimmedName) return null;
  return {
    id: col.id.trim().slice(0, 64),
    name: trimmedName,
    createdAt: typeof col.createdAt === "string" ? col.createdAt : new Date().toISOString(),
  };
}

function sanitizeCollectionMemberships(
  raw: unknown,
  validCollectionIds: Set<string>,
): Record<string, string[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>).slice(0, 500)) {
    if (!key || key.length > 400 || !Array.isArray(value)) continue;
    const filtered = [...new Set(value.filter((id): id is string => typeof id === "string" && validCollectionIds.has(id)))];
    if (filtered.length > 0) result[key] = filtered;
  }
  return result;
}

function readStoredProfile(): PersonalRadarState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;

    const stored = value as Record<string, unknown>;
    const knownInterests = new Set<string>(RADAR_INTERESTS.map((interest) => interest.id));

    // Migration: fill missing toolkit metadata while preserving existing notes and checks.
    const migrateSavedItems = (items: unknown[]): SavedRadarItem[] =>
      uniqueByUrl(
        items
          .filter(isRadarItem)
          .map(addSavedRadarItemMetadata),
      );

    const migrateSavedTools = (tools: unknown[]): SavedDiscoveredTool[] =>
      uniqueByUrl(
        tools
          .filter(isDiscoveredToolItem)
          .map(addSavedToolMetadata),
      );

    const migrateSavedModels = (models: unknown[]): SavedModel[] =>
      uniqueByUrl(models.filter(isSavedModel).map(sanitizeImportedModel));

    const collections = Array.isArray(stored.collections)
      ? stored.collections
          .map(sanitizeToolkitCollection)
          .filter((entry): entry is ToolkitCollection => entry !== null)
          .slice(0, MAX_COLLECTIONS)
      : [];
    const validCollectionIds = new Set(collections.map((c) => c.id));
    const savedWorkflowsRaw = Array.isArray(stored.savedWorkflows)
      ? stored.savedWorkflows
          .map(sanitizeSavedWorkflow)
          .filter((entry): entry is SavedWorkflowEntry => entry !== null)
      : [];
    const savedWorkflows = [
      ...new Map(savedWorkflowsRaw.map((entry) => [entry.slug, entry])).values(),
    ];

    return {
      preferencesSet: stored.preferencesSet === true,
      interests: Array.isArray(stored.interests)
        ? stored.interests.filter(
            (interest): interest is RadarInterestId =>
              typeof interest === "string" && knownInterests.has(interest),
          )
        : [],
      savedItems: Array.isArray(stored.savedItems)
        ? migrateSavedItems(stored.savedItems)
        : [],
      savedTools: Array.isArray(stored.savedTools)
        ? migrateSavedTools(stored.savedTools)
        : [],
      savedModels: Array.isArray(stored.savedModels)
        ? migrateSavedModels(stored.savedModels)
        : [],
      savedWorkflows,
      collections,
      collectionMemberships: sanitizeCollectionMemberships(stored.collectionMemberships, validCollectionIds),
      newItems: Array.isArray(stored.newItems)
        ? uniqueByUrl(stored.newItems.filter(isRadarItem))
        : [],
      newTools: Array.isArray(stored.newTools)
        ? uniqueByUrl(stored.newTools.filter(isDiscoveredToolItem))
        : [],
      newModels: Array.isArray(stored.newModels)
        ? uniqueByUrl(stored.newModels.filter(isSavedModel))
        : [],
      savedProjectUpdates: Array.isArray(stored.savedProjectUpdates)
        ? stored.savedProjectUpdates.filter(isSavedProjectUpdateRecord)
        : [],
      seenItemUrls: Array.isArray(stored.seenItemUrls)
        ? [...new Set(stored.seenItemUrls.filter((url): url is string => typeof url === "string"))]
        : [],
      seenToolUrls: Array.isArray(stored.seenToolUrls)
        ? [...new Set(stored.seenToolUrls.filter((url): url is string => typeof url === "string"))]
        : [],
      seenModelUrls: Array.isArray(stored.seenModelUrls)
        ? [...new Set(stored.seenModelUrls.filter((url): url is string => typeof url === "string"))]
        : [],
      itemBaselineSet:
        stored.itemBaselineSet === true ||
        (Array.isArray(stored.seenItemUrls) && stored.seenItemUrls.length > 0),
      toolBaselineSet: stored.toolBaselineSet === true,
      modelBaselineSet: stored.modelBaselineSet === true,
      modelBaselines: (typeof stored.modelBaselines === "object" && stored.modelBaselines !== null
        ? stored.modelBaselines
        : {}) as Record<string, string>,
      lastVisitAt: typeof stored.lastVisitAt === "string" ? stored.lastVisitAt : null,
      lastLiveCheckAt: typeof stored.lastLiveCheckAt === "string" ? stored.lastLiveCheckAt : null,
    };
  } catch {
    return null;
  }
}

function currentProfile() {
  const { isReady, previousVisitAt, ...profile } = currentSnapshot;
  void isReady;
  void previousVisitAt;
  return profile;
}

function updateProfile(
  update: (profile: PersonalRadarState) => PersonalRadarState,
) {
  if (!currentSnapshot.isReady) return;
  const nextProfile = update(currentProfile());
  persistProfile(nextProfile);
  notify({
    ...nextProfile,
    isReady: true,
    previousVisitAt: currentSnapshot.previousVisitAt,
  });
}

function getCollectionSignature(items: RadarItem[], tools: DiscoveredTool[], models: SavedModel[]) {
  return JSON.stringify([
    items.map((item) => [
      item.url,
      item.updated,
      item.pushed_at,
      item.latest_release_tag,
      item.description,
    ]),
    tools.map((tool) => [
      tool.url,
      tool.published_at,
      tool.signals?.updated_at,
      tool.signals?.latest_update,
    ]),
    models.map((model) => [
      model.url,
      model.id,
      model.name,
      model.description,
      model.tags,
    ]),
  ]);
}

function buildModelId(model: SavedModel): string {
  return `${model.type}:${model.modelId}`;
}

function getModelBaselineKey(model: SavedModel): string {
  return `${model.type}:${model.modelId}`;
}

function mergeOrderedUpdates(updates: SavedProjectUpdate[]): SavedProjectUpdate[] {
  return [...updates]
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
    .slice(0, 100);
}

export function usePersonalRadar(
  items: RadarItem[] = [],
  tools: DiscoveredTool[] = [],
  models: SavedModel[] = [],
) {
  const processedSignature = useRef<string | null>(null);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== STORAGE_KEY) return;
      const latest = readStoredProfile();
      if (!latest) return;
      notify({
        ...latest,
        isReady: true,
        previousVisitAt: currentSnapshot.previousVisitAt ?? latest.lastVisitAt,
      });
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    const signature = getCollectionSignature(items, tools, models);
    if (processedSignature.current === signature) return;
    processedSignature.current = signature;

    const stored = readStoredProfile() ?? (currentSnapshot.isReady ? currentProfile() : null);

    const now = new Date().toISOString();

    // First use establishes a baseline. Existing discoveries are not falsely
    // presented as new; future collections can be compared with this visit.
    if (!stored) {
      const initial: PersonalRadarState = {
        ...EMPTY_PROFILE,
        seenItemUrls: items.map((item) => item.url),
        seenToolUrls: tools.map((tool) => tool.url),
        seenModelUrls: models.map((model) => model.url),
        itemBaselineSet: items.length > 0,
        toolBaselineSet: tools.length > 0,
        modelBaselineSet: models.length > 0,
        modelBaselines: Object.fromEntries(
          models.map((model) => [getModelBaselineKey(model), model.url]),
        ),
        lastVisitAt: now,
      };
      persistProfile(initial);
      notify({ ...initial, isReady: true, previousVisitAt: null });
      return;
    }

    const previouslySeen = new Set(stored.seenItemUrls.map(normalizeWatchlistUrl));
    const alreadyNew = new Map(stored.newItems.map((item) => [normalizeWatchlistUrl(item.url), item]));
    const currentByUrl = new Map(items.map((item) => [normalizeWatchlistUrl(item.url), item]));
    const currentToolByUrl = new Map(tools.map((tool) => [normalizeWatchlistUrl(tool.url), tool]));
    const previouslySeenTools = new Set(stored.seenToolUrls.map(normalizeWatchlistUrl));
    const alreadyNewTools = new Map(stored.newTools.map((tool) => [normalizeWatchlistUrl(tool.url), tool]));
    const previouslySeenModels = new Set(stored.seenModelUrls.map(normalizeWatchlistUrl));
    const alreadyNewModels = new Map(stored.newModels.map((model) => [normalizeWatchlistUrl(model.url), model]));

    if (stored.itemBaselineSet) {
      for (const item of items) {
        const norm = normalizeWatchlistUrl(item.url);
        if (!previouslySeen.has(norm)) alreadyNew.set(norm, item);
      }
    }
    if (stored.toolBaselineSet) {
      for (const tool of tools) {
        const norm = normalizeWatchlistUrl(tool.url);
        if (!previouslySeenTools.has(norm)) alreadyNewTools.set(norm, tool);
      }
    }
    if (stored.modelBaselineSet) {
      for (const model of models) {
        const norm = normalizeWatchlistUrl(model.url);
        if (!previouslySeenModels.has(norm)) alreadyNewModels.set(norm, model);
      }
    }

    // Compare saved project & tool snapshots before merging them with current catalog metadata.
    const savedProjectUpdates = new Map(
      stored.savedProjectUpdates.map((update) => [update.id, update]),
    );
    for (const savedItem of stored.savedItems) {
      const currentItem = currentByUrl.get(normalizeWatchlistUrl(savedItem.url));
      if (!currentItem) continue;
      const comparableSaved = savedItem.url === currentItem.url
        ? savedItem
        : { ...savedItem, url: currentItem.url };
      for (const update of detectSavedProjectUpdates(comparableSaved, currentItem)) {
        if (!savedProjectUpdates.has(update.id)) {
          savedProjectUpdates.set(update.id, update);
        }
      }
    }
    for (const savedTool of stored.savedTools) {
      const currentTool = currentToolByUrl.get(normalizeWatchlistUrl(savedTool.url));
      if (!currentTool) continue;
      const comparableSaved = savedTool.url === currentTool.url
        ? savedTool
        : { ...savedTool, url: currentTool.url };
      for (const update of detectSavedToolUpdates(comparableSaved, currentTool)) {
        if (!savedProjectUpdates.has(update.id)) {
          savedProjectUpdates.set(update.id, update);
        }
      }
    }

    const savedItems = uniqueByUrl(
      stored.savedItems.map((item) => {
        const current = currentByUrl.get(normalizeWatchlistUrl(item.url));
        return current ? mergeSavedRadarItem(item, current) : item;
      }),
    );
    const savedTools =
      tools.length > 0
        ? uniqueByUrl(
            stored.savedTools.map((tool) => {
              const current = currentToolByUrl.get(normalizeWatchlistUrl(tool.url));
              return current ? mergeSavedDiscoveredTool(tool, current) : tool;
            }),
          )
        : stored.savedTools;
    const currentModelByUrl = new Map(models.map((model) => [normalizeWatchlistUrl(model.url), model]));
    const savedModels = models.length > 0
      ? uniqueByUrl(
          stored.savedModels.map((saved) => {
            const current = currentModelByUrl.get(normalizeWatchlistUrl(saved.url));
            return current ? mergeSavedModelWithCatalog(saved, current) : saved;
          }),
        )
      : stored.savedModels;
    const newItems = uniqueByUrl(
      [...alreadyNew.values()].map((item) => currentByUrl.get(normalizeWatchlistUrl(item.url)) ?? item),
    );
    const newTools = uniqueByUrl(
      [...alreadyNewTools.values()].map((tool) => currentToolByUrl.get(normalizeWatchlistUrl(tool.url)) ?? tool),
    );
    const newModels = uniqueByUrl(
      [...alreadyNewModels.values()].map(
        (model) => currentModelByUrl.get(normalizeWatchlistUrl(model.url)) ?? model,
      ),
    );
    const orderedSavedUpdates = mergeOrderedUpdates([...savedProjectUpdates.values()]);

    const next: PersonalRadarState = {
      ...stored,
      savedItems,
      savedTools,
      savedModels,
      newItems,
      newTools,
      newModels,
      savedProjectUpdates: orderedSavedUpdates,
      seenItemUrls: [...new Set([...stored.seenItemUrls, ...items.map((item) => item.url)])],
      seenToolUrls: [...new Set([...stored.seenToolUrls, ...tools.map((tool) => tool.url)])],
      seenModelUrls: [...new Set([...stored.seenModelUrls, ...models.map((model) => model.url)])],
      itemBaselineSet: stored.itemBaselineSet || items.length > 0,
      toolBaselineSet: stored.toolBaselineSet || tools.length > 0,
      modelBaselineSet: stored.modelBaselineSet || models.length > 0,
      modelBaselines: {
        ...stored.modelBaselines,
        ...Object.fromEntries(models.map((model) => [getModelBaselineKey(model), model.url])),
      },
      lastVisitAt: now,
    };

    persistProfile(next);
    notify({ ...next, isReady: true, previousVisitAt: stored.lastVisitAt });
  }, [items, tools, models]);

  const saveInterests = useCallback((interests: RadarInterestId[]) => {
    const uniqueInterests = [...new Set(interests)];
    updateProfile((profile) => ({
      ...profile,
      // An empty selection means "use audience defaults", not an empty feed.
      preferencesSet: uniqueInterests.length > 0,
      interests: uniqueInterests,
    }));
  }, []);

  const toggleSaved = useCallback((item: RadarItem) => {
    const targetNorm = normalizeWatchlistUrl(item.url);
    updateProfile((profile) => {
      const exists = profile.savedItems.some((saved) => normalizeWatchlistUrl(saved.url) === targetNorm);
      const savedItems = exists
        ? profile.savedItems.filter((saved) => normalizeWatchlistUrl(saved.url) !== targetNorm)
        : [
            {
              ...item,
              status: "Considering" as ToolkitStatus,
              purpose: undefined,
              integrationLocation: undefined,
              addedAt: new Date().toISOString(),
              lastCheckedAt: undefined,
              lastCheckResult: undefined,
            },
            ...profile.savedItems,
          ];
      const savedProjectUpdates = exists
        ? profile.savedProjectUpdates.filter((update) => normalizeWatchlistUrl(update.item.url) !== targetNorm)
        : profile.savedProjectUpdates;
      return { ...profile, savedItems, savedProjectUpdates };
    });
  }, []);

  const toggleSavedTool = useCallback((tool: DiscoveredTool) => {
    const targetNorm = normalizeWatchlistUrl(tool.url);
    updateProfile((profile) => {
      const exists = profile.savedTools.some((saved) => normalizeWatchlistUrl(saved.url) === targetNorm);
      const savedTools = exists
        ? profile.savedTools.filter((saved) => normalizeWatchlistUrl(saved.url) !== targetNorm)
        : [
            {
              ...tool,
              status: "Considering" as ToolkitStatus,
              purpose: undefined,
              integrationLocation: undefined,
              addedAt: new Date().toISOString(),
              lastCheckedAt: undefined,
              lastCheckResult: undefined,
            },
            ...profile.savedTools,
          ];
      const savedProjectUpdates = exists
        ? profile.savedProjectUpdates.filter((update) => normalizeWatchlistUrl(update.item.url) !== targetNorm)
        : profile.savedProjectUpdates;
      return { ...profile, savedTools, savedProjectUpdates };
    });
  }, []);

  const toggleSavedModel = useCallback((model: SavedModel) => {
    const targetNorm = normalizeWatchlistUrl(model.url);
    updateProfile((profile) => {
      const exists = profile.savedModels.some((saved) => normalizeWatchlistUrl(saved.url) === targetNorm);
      const savedModels = exists
        ? profile.savedModels.filter((saved) => normalizeWatchlistUrl(saved.url) !== targetNorm)
        : [model, ...profile.savedModels];
      return { ...profile, savedModels };
    });
  }, []);

  const updateModelStatus = useCallback((modelUrl: string, status: ToolkitStatus) => {
    const targetNorm = normalizeWatchlistUrl(modelUrl);
    updateProfile((profile) => ({
      ...profile,
      savedModels: profile.savedModels.map((model) =>
        normalizeWatchlistUrl(model.url) === targetNorm ? { ...model, status } : model,
      ),
    }));
  }, []);

  const updateModelNotes = useCallback(
    (modelUrl: string, purpose?: string, integrationLocation?: string) => {
      const targetNorm = normalizeWatchlistUrl(modelUrl);
      updateProfile((profile) => ({
        ...profile,
        savedModels: profile.savedModels.map((model) =>
          normalizeWatchlistUrl(model.url) === targetNorm
            ? {
                ...model,
                purpose: purpose?.trim().slice(0, MAX_PURPOSE_LENGTH),
                integrationLocation: integrationLocation?.trim().slice(0, MAX_INTEGRATION_LOCATION_LENGTH),
              }
            : model,
        ),
      }));
    },
    [],
  );

  const updateModelDetails = useCallback(
    (
      modelUrl: string,
      details: Pick<SavedModel, "status" | "purpose" | "integrationLocation">,
    ) => {
      const targetNorm = normalizeWatchlistUrl(modelUrl);
      updateProfile((profile) => ({
        ...profile,
        savedModels: profile.savedModels.map((model) =>
          normalizeWatchlistUrl(model.url) === targetNorm
            ? {
                ...model,
                status: details.status,
                purpose: trimImportedText(details.purpose, MAX_PURPOSE_LENGTH),
                integrationLocation: trimImportedText(
                  details.integrationLocation,
                  MAX_INTEGRATION_LOCATION_LENGTH,
                ),
              }
            : model,
        ),
      }));
    },
    [],
  );

  const updateSavedItemStatus = useCallback((itemUrl: string, status: ToolkitStatus) => {
    const targetNorm = normalizeWatchlistUrl(itemUrl);
    updateProfile((profile) => ({
      ...profile,
      savedItems: profile.savedItems.map((item) =>
        normalizeWatchlistUrl(item.url) === targetNorm ? { ...item, status } : item,
      ),
    }));
  }, []);

  const updateSavedItemNotes = useCallback(
    (itemUrl: string, purpose?: string, integrationLocation?: string) => {
      const targetNorm = normalizeWatchlistUrl(itemUrl);
      updateProfile((profile) => ({
        ...profile,
        savedItems: profile.savedItems.map((item) =>
          normalizeWatchlistUrl(item.url) === targetNorm
            ? {
                ...item,
                purpose: purpose?.trim().slice(0, MAX_PURPOSE_LENGTH),
                integrationLocation: integrationLocation?.trim().slice(0, MAX_INTEGRATION_LOCATION_LENGTH),
              }
            : item,
        ),
      }));
    },
    [],
  );

  const updateSavedToolStatus = useCallback((toolUrl: string, status: ToolkitStatus) => {
    const targetNorm = normalizeWatchlistUrl(toolUrl);
    updateProfile((profile) => ({
      ...profile,
      savedTools: profile.savedTools.map((tool) =>
        normalizeWatchlistUrl(tool.url) === targetNorm ? { ...tool, status } : tool,
      ),
    }));
  }, []);

  const updateSavedToolNotes = useCallback(
    (toolUrl: string, purpose?: string, integrationLocation?: string) => {
      const targetNorm = normalizeWatchlistUrl(toolUrl);
      updateProfile((profile) => ({
        ...profile,
        savedTools: profile.savedTools.map((tool) =>
          normalizeWatchlistUrl(tool.url) === targetNorm
            ? {
                ...tool,
                purpose: purpose?.trim().slice(0, MAX_PURPOSE_LENGTH),
                integrationLocation: integrationLocation?.trim().slice(0, MAX_INTEGRATION_LOCATION_LENGTH),
              }
            : tool,
        ),
      }));
    },
    [],
  );

  const updateSavedItemDetails = useCallback(
    (
      itemUrl: string,
      details: Pick<SavedRadarItem, "status" | "purpose" | "integrationLocation">,
    ) => {
      const targetNorm = normalizeWatchlistUrl(itemUrl);
      updateProfile((profile) => ({
        ...profile,
        savedItems: profile.savedItems.map((item) =>
          normalizeWatchlistUrl(item.url) === targetNorm
            ? {
                ...item,
                status: details.status,
                purpose: trimImportedText(details.purpose, MAX_PURPOSE_LENGTH),
                integrationLocation: trimImportedText(
                  details.integrationLocation,
                  MAX_INTEGRATION_LOCATION_LENGTH,
                ),
              }
            : item,
        ),
      }));
    },
    [],
  );

  const updateSavedToolDetails = useCallback(
    (
      toolUrl: string,
      details: Pick<SavedDiscoveredTool, "status" | "purpose" | "integrationLocation">,
    ) => {
      const targetNorm = normalizeWatchlistUrl(toolUrl);
      updateProfile((profile) => ({
        ...profile,
        savedTools: profile.savedTools.map((tool) =>
          normalizeWatchlistUrl(tool.url) === targetNorm
            ? {
                ...tool,
                status: details.status,
                purpose: trimImportedText(details.purpose, MAX_PURPOSE_LENGTH),
                integrationLocation: trimImportedText(
                  details.integrationLocation,
                  MAX_INTEGRATION_LOCATION_LENGTH,
                ),
              }
            : tool,
        ),
      }));
    },
    [],
  );

  const applyLiveCheckResults = useCallback(
    (
      entries: LiveCheckEntryInput[],
      options: { addNew?: boolean } = {},
    ): { checked: number; alertsAdded: number } => {
      let alertsAdded = 0;
      let checked = 0;
      updateProfile((profile) => {
        const reconciled = reconcileLiveCheckResults({
          savedItems: profile.savedItems,
          savedTools: profile.savedTools,
          savedProjectUpdates: profile.savedProjectUpdates,
          entries,
          addNew: options.addNew,
        });
        checked = reconciled.checked;
        alertsAdded = reconciled.alertsAdded;
        return {
          ...profile,
          savedItems: uniqueByUrl(reconciled.savedItems),
          savedTools: uniqueByUrl(reconciled.savedTools),
          savedProjectUpdates: reconciled.savedProjectUpdates,
          lastLiveCheckAt: new Date().toISOString(),
        };
      });
      return { checked, alertsAdded };
    },
    [],
  );

  const importWatchlistSnapshot = useCallback(
    (rawJson: string): { addedRepos: number; addedTools: number; addedModels: number } => {
      const parsed: unknown = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== "object") {
        throw new Error("Invalid watchlist backup format.");
      }
      const doc = parsed as Record<string, unknown>;
      const importedBaseItems = Array.isArray(doc.savedItems)
        ? doc.savedItems.filter(isRadarItem).slice(0, MAX_IMPORT_ITEMS_PER_KIND).map(sanitizeImportedRadarItem)
        : [];
      const importedBaseTools = Array.isArray(doc.savedTools)
        ? doc.savedTools.filter(isDiscoveredToolItem).slice(0, MAX_IMPORT_ITEMS_PER_KIND).map(sanitizeImportedTool)
        : [];
      const importedModels = Array.isArray(doc.savedModels)
        ? doc.savedModels.filter(isSavedModel).slice(0, MAX_IMPORT_ITEMS_PER_KIND).map(sanitizeImportedModel)
        : [];
      const importedWorkflows = Array.isArray(doc.savedWorkflows)
        ? doc.savedWorkflows
            .slice(0, MAX_IMPORT_ITEMS_PER_KIND)
            .map(sanitizeSavedWorkflow)
            .filter((entry): entry is SavedWorkflowEntry => entry !== null)
        : [];
      const importedCollections = Array.isArray(doc.collections)
        ? doc.collections
            .slice(0, MAX_COLLECTIONS)
            .map(sanitizeToolkitCollection)
            .filter((entry): entry is ToolkitCollection => entry !== null)
        : [];

      // Older backups default missing metadata; newer backups retain toolkit details.
      const importedItems: SavedRadarItem[] = importedBaseItems.map(addSavedRadarItemMetadata);
      const importedTools: SavedDiscoveredTool[] = importedBaseTools.map(addSavedToolMetadata);

      // Allow import if any of the four types have items
      if (
        importedItems.length === 0 &&
        importedTools.length === 0 &&
        importedModels.length === 0 &&
        importedWorkflows.length === 0
      ) {
        throw new Error("No valid tracked repositories, apps, models, or workflows found in this file.");
      }

      const knownInterests = new Set<string>(RADAR_INTERESTS.map((i) => i.id));
      const importedInterests = Array.isArray(doc.interests)
        ? doc.interests.filter(
            (id): id is RadarInterestId => typeof id === "string" && knownInterests.has(id),
          )
        : [];

      let addedRepos = 0;
      let addedTools = 0;
      let addedModels = 0;
      updateProfile((profile) => {
        const existingItemUrls = new Set(profile.savedItems.map((i) => normalizeWatchlistUrl(i.url)));
        const existingToolUrls = new Set(profile.savedTools.map((t) => normalizeWatchlistUrl(t.url)));
        const existingModelUrls = new Set(profile.savedModels.map((m) => normalizeWatchlistUrl(m.url)));
        addedRepos = importedItems.filter((i) => !existingItemUrls.has(normalizeWatchlistUrl(i.url))).length;
        addedTools = importedTools.filter((t) => !existingToolUrls.has(normalizeWatchlistUrl(t.url))).length;
        addedModels = importedModels.filter((m) => !existingModelUrls.has(normalizeWatchlistUrl(m.url))).length;

        const mergedCollections = [
          ...new Map([...profile.collections, ...importedCollections].map((c) => [c.id, c])).values(),
        ].slice(0, MAX_COLLECTIONS);
        const validCollectionIds = new Set(mergedCollections.map((c) => c.id));
        const importedMemberships = sanitizeCollectionMemberships(doc.collectionMemberships, validCollectionIds);
        const mergedMemberships: Record<string, string[]> = { ...profile.collectionMemberships };
        for (const [key, ids] of Object.entries(importedMemberships)) {
          mergedMemberships[key] = [...new Set([...(mergedMemberships[key] ?? []), ...ids])];
        }

        return {
          ...profile,
          savedItems: uniqueByUrl([...importedItems, ...profile.savedItems]),
          savedTools: uniqueByUrl([...importedTools, ...profile.savedTools]),
          savedModels: uniqueByUrl([...importedModels, ...profile.savedModels]),
          savedWorkflows: [
            ...new Map([...importedWorkflows, ...profile.savedWorkflows].map((w) => [w.slug, w])).values(),
          ],
          collections: mergedCollections,
          collectionMemberships: mergedMemberships,
          interests:
            importedInterests.length > 0
              ? [...new Set([...profile.interests, ...importedInterests])]
              : profile.interests,
          preferencesSet: profile.preferencesSet || importedInterests.length > 0,
        };
      });

      return { addedRepos, addedTools, addedModels };
    },
    [],
  );

  const markNewItemsReviewed = useCallback(() => {
    updateProfile((profile) => ({ ...profile, newItems: [], newTools: [], newModels: [] }));
  }, []);

  const markSavedUpdateReviewed = useCallback((id: string) => {
    updateProfile((profile) => ({
      ...profile,
      savedProjectUpdates: profile.savedProjectUpdates.filter((update) => update.id !== id),
    }));
  }, []);

  const markSavedUpdatesReviewed = useCallback(() => {
    updateProfile((profile) => ({ ...profile, savedProjectUpdates: [] }));
  }, []);

  const toggleSavedWorkflow = useCallback((slug: string) => {
    if (!/^[a-z0-9-]+$/.test(slug)) return;
    updateProfile((profile) => {
      const exists = profile.savedWorkflows.some((entry) => entry.slug === slug);
      const savedWorkflows = exists
        ? profile.savedWorkflows.filter((entry) => entry.slug !== slug)
        : [
            {
              slug,
              status: "Considering" as ToolkitStatus,
              addedAt: new Date().toISOString(),
            },
            ...profile.savedWorkflows,
          ];
      return { ...profile, savedWorkflows };
    });
  }, []);

  const updateWorkflowDetails = useCallback(
    (
      slug: string,
      details: Pick<SavedWorkflowEntry, "status" | "purpose" | "integrationLocation">,
    ) => {
      updateProfile((profile) => ({
        ...profile,
        savedWorkflows: profile.savedWorkflows.map((entry) =>
          entry.slug === slug
            ? {
                ...entry,
                status: details.status,
                purpose: trimImportedText(details.purpose, MAX_PURPOSE_LENGTH),
                integrationLocation: trimImportedText(
                  details.integrationLocation,
                  MAX_INTEGRATION_LOCATION_LENGTH,
                ),
              }
            : entry,
        ),
      }));
    },
    [],
  );

  const createCollection = useCallback((name: string): ToolkitCollection | null => {
    const trimmed = name.trim().slice(0, MAX_COLLECTION_NAME_LENGTH);
    if (!trimmed) return null;
    const baseSlug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "collection";
    let created: ToolkitCollection | null = null;
    updateProfile((profile) => {
      if (profile.collections.length >= MAX_COLLECTIONS) return profile;
      const existingByName = profile.collections.find(
        (col) => col.name.toLowerCase() === trimmed.toLowerCase(),
      );
      if (existingByName) {
        created = existingByName;
        return profile;
      }
      const uniqueId = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
      created = {
        id: uniqueId,
        name: trimmed,
        createdAt: new Date().toISOString(),
      };
      return {
        ...profile,
        collections: [...profile.collections, created],
      };
    });
    return created;
  }, []);

  const deleteCollection = useCallback((collectionId: string) => {
    updateProfile((profile) => {
      const nextMemberships: Record<string, string[]> = {};
      for (const [key, ids] of Object.entries(profile.collectionMemberships)) {
        const remaining = ids.filter((id) => id !== collectionId);
        if (remaining.length > 0) nextMemberships[key] = remaining;
      }
      return {
        ...profile,
        collections: profile.collections.filter((col) => col.id !== collectionId),
        collectionMemberships: nextMemberships,
      };
    });
  }, []);

  const toggleCollectionMembership = useCallback((itemKey: string, collectionId: string) => {
    const trimmedKey = itemKey.trim().slice(0, 400);
    if (!trimmedKey) return;
    updateProfile((profile) => {
      if (!profile.collections.some((col) => col.id === collectionId)) return profile;
      const current = profile.collectionMemberships[trimmedKey] ?? [];
      const exists = current.includes(collectionId);
      const nextIds = exists
        ? current.filter((id) => id !== collectionId)
        : [...current, collectionId];
      const nextMemberships = { ...profile.collectionMemberships };
      if (nextIds.length > 0) {
        nextMemberships[trimmedKey] = nextIds;
      } else {
        delete nextMemberships[trimmedKey];
      }
      return {
        ...profile,
        collectionMemberships: nextMemberships,
      };
    });
  }, []);

  return {
    profile: snapshot,
    isReady: snapshot.isReady,
    previousVisitAt: snapshot.previousVisitAt,
    saveInterests,
    toggleSaved,
    toggleSavedTool,
    toggleSavedModel,
    toggleSavedWorkflow,
    updateModelStatus,
    updateModelNotes,
    updateModelDetails,
    updateWorkflowDetails,
    createCollection,
    deleteCollection,
    toggleCollectionMembership,
    updateSavedItemStatus,
    updateSavedItemNotes,
    updateSavedToolStatus,
    updateSavedToolNotes,
    updateSavedItemDetails,
    updateSavedToolDetails,
    applyLiveCheckResults,
    importWatchlistSnapshot,
    markNewItemsReviewed,
    markSavedUpdateReviewed,
    markSavedUpdatesReviewed,
  };
}

"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import type { DiscoveredTool, RadarItem } from "@/types/radar";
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
const MAX_SEEN_ITEM_URLS = 1500;
const MAX_SEEN_TOOL_URLS = 800;

export interface PersonalRadarState {
  preferencesSet: boolean;
  interests: RadarInterestId[];
  savedItems: RadarItem[];
  savedTools: DiscoveredTool[];
  newItems: RadarItem[];
  newTools: DiscoveredTool[];
  savedProjectUpdates: SavedProjectUpdate[];
  seenItemUrls: string[];
  seenToolUrls: string[];
  itemBaselineSet: boolean;
  toolBaselineSet: boolean;
  lastVisitAt: string | null;
  lastLiveCheckAt?: string | null;
}

interface PersonalRadarSnapshot extends PersonalRadarState {
  isReady: boolean;
  previousVisitAt: string | null;
}

const EMPTY_PROFILE: PersonalRadarState = {
  preferencesSet: false,
  interests: [],
  savedItems: [],
  savedTools: [],
  newItems: [],
  newTools: [],
  savedProjectUpdates: [],
  seenItemUrls: [],
  seenToolUrls: [],
  itemBaselineSet: false,
  toolBaselineSet: false,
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

function compactProfileForStorage(profile: PersonalRadarState): PersonalRadarState {
  return {
    ...profile,
    newItems: profile.newItems.slice(-MAX_STORED_NEW_ITEMS),
    newTools: profile.newTools.slice(-MAX_STORED_NEW_TOOLS),
    seenItemUrls: profile.seenItemUrls.slice(-MAX_SEEN_ITEM_URLS),
    seenToolUrls: profile.seenToolUrls.slice(-MAX_SEEN_TOOL_URLS),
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

const MAX_IMPORT_ITEMS_PER_KIND = 200;

function trimImportedText(value: string | undefined, maxLen: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen - 1)}…` : trimmed;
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

function readStoredProfile(): PersonalRadarState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;

    const stored = value as Record<string, unknown>;
    const knownInterests = new Set<string>(RADAR_INTERESTS.map((interest) => interest.id));

    return {
      preferencesSet: stored.preferencesSet === true,
      interests: Array.isArray(stored.interests)
        ? stored.interests.filter(
            (interest): interest is RadarInterestId =>
              typeof interest === "string" && knownInterests.has(interest),
          )
        : [],
      savedItems: Array.isArray(stored.savedItems)
        ? uniqueByUrl(stored.savedItems.filter(isRadarItem))
        : [],
      savedTools: Array.isArray(stored.savedTools)
        ? uniqueByUrl(stored.savedTools.filter(isDiscoveredToolItem))
        : [],
      newItems: Array.isArray(stored.newItems)
        ? uniqueByUrl(stored.newItems.filter(isRadarItem))
        : [],
      newTools: Array.isArray(stored.newTools)
        ? uniqueByUrl(stored.newTools.filter(isDiscoveredToolItem))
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
      itemBaselineSet:
        stored.itemBaselineSet === true ||
        (Array.isArray(stored.seenItemUrls) && stored.seenItemUrls.length > 0),
      toolBaselineSet: stored.toolBaselineSet === true,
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

function getCollectionSignature(items: RadarItem[], tools: DiscoveredTool[]) {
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
  ]);
}

function mergeOrderedUpdates(updates: SavedProjectUpdate[]): SavedProjectUpdate[] {
  return [...updates]
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
    .slice(0, 100);
}

export function usePersonalRadar(items: RadarItem[], tools: DiscoveredTool[] = []) {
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
    const signature = getCollectionSignature(items, tools);
    if (processedSignature.current === signature) return;
    processedSignature.current = signature;

    const stored = readStoredProfile() ?? (currentSnapshot.isReady ? currentProfile() : null);

    // Views without a repository feed hydrate saved state without advancing
    // repository visit baselines, while still tracking available apps.
    if (items.length === 0) {
      if (!stored) {
        if (tools.length === 0) {
          notify({ ...EMPTY_PROFILE, isReady: true, previousVisitAt: null });
          return;
        }
        const initial: PersonalRadarState = {
          ...EMPTY_PROFILE,
          seenToolUrls: tools.map((tool) => tool.url),
          toolBaselineSet: true,
        };
        persistProfile(initial);
        notify({ ...initial, isReady: true, previousVisitAt: null });
        return;
      }

      if (tools.length === 0) {
        notify({ ...stored, isReady: true, previousVisitAt: stored.lastVisitAt ?? null });
        return;
      }

      const currentToolByUrl = new Map(tools.map((tool) => [normalizeWatchlistUrl(tool.url), tool]));
      const updatesMap = new Map(stored.savedProjectUpdates.map((u) => [u.id, u]));
      const alreadyNewTools = new Map(stored.newTools.map((tool) => [normalizeWatchlistUrl(tool.url), tool]));
      if (stored.toolBaselineSet) {
        const seenToolUrls = new Set(stored.seenToolUrls.map(normalizeWatchlistUrl));
        for (const tool of tools) {
          const norm = normalizeWatchlistUrl(tool.url);
          if (!seenToolUrls.has(norm)) alreadyNewTools.set(norm, tool);
        }
      }
      for (const savedTool of stored.savedTools) {
        const currentTool = currentToolByUrl.get(normalizeWatchlistUrl(savedTool.url));
        if (!currentTool) continue;
        const comparableSaved = savedTool.url === currentTool.url
          ? savedTool
          : { ...savedTool, url: currentTool.url };
        for (const update of detectSavedToolUpdates(comparableSaved, currentTool)) {
          if (!updatesMap.has(update.id)) updatesMap.set(update.id, update);
        }
      }
      const nextTools = uniqueByUrl(
        stored.savedTools.map((tool) => {
          const current = currentToolByUrl.get(normalizeWatchlistUrl(tool.url));
          return current ? mergeSavedDiscoveredTool(tool, current) : tool;
        }),
      );
      const nextProfile: PersonalRadarState = {
        ...stored,
        savedTools: nextTools,
        newTools: uniqueByUrl(
          [...alreadyNewTools.values()].map((tool) => currentToolByUrl.get(tool.url) ?? tool),
        ),
        seenToolUrls: [...new Set([...stored.seenToolUrls, ...tools.map((tool) => tool.url)])],
        toolBaselineSet: stored.toolBaselineSet || tools.length > 0,
        savedProjectUpdates: mergeOrderedUpdates([...updatesMap.values()]),
      };
      persistProfile(nextProfile);
      notify({ ...nextProfile, isReady: true, previousVisitAt: stored.lastVisitAt ?? null });
      return;
    }

    const now = new Date().toISOString();

    // First use establishes a baseline. Existing discoveries are not falsely
    // presented as new; future collections can be compared with this visit.
    if (!stored) {
      const initial: PersonalRadarState = {
        ...EMPTY_PROFILE,
        seenItemUrls: items.map((item) => item.url),
        seenToolUrls: tools.map((tool) => tool.url),
        itemBaselineSet: items.length > 0,
        toolBaselineSet: tools.length > 0,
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
    const newItems = uniqueByUrl(
      [...alreadyNew.values()].map((item) => currentByUrl.get(normalizeWatchlistUrl(item.url)) ?? item),
    );
    const newTools = uniqueByUrl(
      [...alreadyNewTools.values()].map((tool) => currentToolByUrl.get(normalizeWatchlistUrl(tool.url)) ?? tool),
    );
    const orderedSavedUpdates = mergeOrderedUpdates([...savedProjectUpdates.values()]);

    const next: PersonalRadarState = {
      ...stored,
      savedItems,
      savedTools,
      newItems,
      newTools,
      savedProjectUpdates: orderedSavedUpdates,
      seenItemUrls: [...new Set([...stored.seenItemUrls, ...items.map((item) => item.url)])],
      seenToolUrls: [...new Set([...stored.seenToolUrls, ...tools.map((tool) => tool.url)])],
      itemBaselineSet: stored.itemBaselineSet || items.length > 0,
      toolBaselineSet: stored.toolBaselineSet || tools.length > 0,
      lastVisitAt: now,
    };

    persistProfile(next);
    notify({ ...next, isReady: true, previousVisitAt: stored.lastVisitAt });
  }, [items, tools]);

  const saveInterests = useCallback((interests: RadarInterestId[]) => {
    updateProfile((profile) => ({
      ...profile,
      preferencesSet: true,
      interests: [...new Set(interests)],
    }));
  }, []);

  const toggleSaved = useCallback((item: RadarItem) => {
    const targetNorm = normalizeWatchlistUrl(item.url);
    updateProfile((profile) => {
      const exists = profile.savedItems.some((saved) => normalizeWatchlistUrl(saved.url) === targetNorm);
      const savedItems = exists
        ? profile.savedItems.filter((saved) => normalizeWatchlistUrl(saved.url) !== targetNorm)
        : [item, ...profile.savedItems];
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
        : [tool, ...profile.savedTools];
      const savedProjectUpdates = exists
        ? profile.savedProjectUpdates.filter((update) => normalizeWatchlistUrl(update.item.url) !== targetNorm)
        : profile.savedProjectUpdates;
      return { ...profile, savedTools, savedProjectUpdates };
    });
  }, []);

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
    (rawJson: string): { addedRepos: number; addedTools: number } => {
      const parsed: unknown = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== "object") {
        throw new Error("Invalid watchlist backup format.");
      }
      const doc = parsed as Record<string, unknown>;
      const importedItems = Array.isArray(doc.savedItems)
        ? doc.savedItems.filter(isRadarItem).slice(0, MAX_IMPORT_ITEMS_PER_KIND).map(sanitizeImportedRadarItem)
        : [];
      const importedTools = Array.isArray(doc.savedTools)
        ? doc.savedTools.filter(isDiscoveredToolItem).slice(0, MAX_IMPORT_ITEMS_PER_KIND).map(sanitizeImportedTool)
        : [];
      if (importedItems.length === 0 && importedTools.length === 0) {
        throw new Error("No valid tracked repositories or apps found in this file.");
      }

      const knownInterests = new Set<string>(RADAR_INTERESTS.map((i) => i.id));
      const importedInterests = Array.isArray(doc.interests)
        ? doc.interests.filter(
            (id): id is RadarInterestId => typeof id === "string" && knownInterests.has(id),
          )
        : [];

      let addedRepos = 0;
      let addedTools = 0;
      updateProfile((profile) => {
        const existingItemUrls = new Set(profile.savedItems.map((i) => normalizeWatchlistUrl(i.url)));
        const existingToolUrls = new Set(profile.savedTools.map((t) => normalizeWatchlistUrl(t.url)));
        addedRepos = importedItems.filter((i) => !existingItemUrls.has(normalizeWatchlistUrl(i.url))).length;
        addedTools = importedTools.filter((t) => !existingToolUrls.has(normalizeWatchlistUrl(t.url))).length;

        return {
          ...profile,
          savedItems: uniqueByUrl([...importedItems, ...profile.savedItems]),
          savedTools: uniqueByUrl([...importedTools, ...profile.savedTools]),
          interests:
            importedInterests.length > 0
              ? [...new Set([...profile.interests, ...importedInterests])]
              : profile.interests,
          preferencesSet: profile.preferencesSet || importedInterests.length > 0,
        };
      });

      return { addedRepos, addedTools };
    },
    [],
  );

  const markNewItemsReviewed = useCallback(() => {
    updateProfile((profile) => ({ ...profile, newItems: [], newTools: [] }));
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

  return {
    profile: snapshot,
    isReady: snapshot.isReady,
    previousVisitAt: snapshot.previousVisitAt,
    saveInterests,
    toggleSaved,
    toggleSavedTool,
    applyLiveCheckResults,
    importWatchlistSnapshot,
    markNewItemsReviewed,
    markSavedUpdateReviewed,
    markSavedUpdatesReviewed,
  };
}

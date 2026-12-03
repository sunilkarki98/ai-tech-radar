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
  isSavedProjectUpdate,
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

export interface PersonalRadarState {
  preferencesSet: boolean;
  interests: RadarInterestId[];
  savedItems: RadarItem[];
  savedTools: DiscoveredTool[];
  newItems: RadarItem[];
  savedProjectUpdates: SavedProjectUpdate[];
  seenItemUrls: string[];
  lastVisitAt: string | null;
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
  savedProjectUpdates: [],
  seenItemUrls: [],
  lastVisitAt: null,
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

function persistProfile(profile: PersonalRadarState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // The product remains usable for this visit when browser storage is unavailable.
  }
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

function isDiscoveredToolItem(value: unknown): value is DiscoveredTool {
  if (!value || typeof value !== "object") return false;
  const tool = value as Record<string, unknown>;
  return (
    typeof tool.name === "string" &&
    typeof tool.url === "string" &&
    Array.isArray(tool.categories) &&
    Array.isArray(tool.discovery_sources)
  );
}

function uniqueByUrl<T extends { url: string }>(items: T[]) {
  return [...new Map(items.map((item) => [item.url, item])).values()];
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
      savedProjectUpdates: Array.isArray(stored.savedProjectUpdates)
        ? stored.savedProjectUpdates.filter(isSavedProjectUpdate)
        : [],
      seenItemUrls: Array.isArray(stored.seenItemUrls)
        ? [...new Set(stored.seenItemUrls.filter((url): url is string => typeof url === "string"))]
        : [],
      lastVisitAt: typeof stored.lastVisitAt === "string" ? stored.lastVisitAt : null,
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

function getCollectionSignature(items: RadarItem[]) {
  return JSON.stringify(
    items.map((item) => [
      item.url,
      item.updated,
      item.pushed_at,
      item.latest_release_tag,
      item.description,
    ]),
  );
}

export function usePersonalRadar(items: RadarItem[]) {
  const processedSignature = useRef<string | null>(null);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    const signature = getCollectionSignature(items);
    if (processedSignature.current === signature) return;
    processedSignature.current = signature;

    const stored = readStoredProfile() ?? (currentSnapshot.isReady ? currentProfile() : null);

    // Non-feed views (such as /tools) hydrate existing profile state without
    // advancing dashboard visit baselines when items is empty.
    if (items.length === 0) {
      const hydrated = stored ?? EMPTY_PROFILE;
      notify({ ...hydrated, isReady: true, previousVisitAt: stored?.lastVisitAt ?? null });
      return;
    }

    const now = new Date().toISOString();

    // First use establishes a baseline. Existing discoveries are not falsely
    // presented as new; future collections can be compared with this visit.
    if (!stored) {
      const initial: PersonalRadarState = {
        ...EMPTY_PROFILE,
        seenItemUrls: items.map((item) => item.url),
        lastVisitAt: now,
      };
      persistProfile(initial);
      notify({ ...initial, isReady: true, previousVisitAt: null });
      return;
    }

    const previouslySeen = new Set(stored.seenItemUrls);
    const alreadyNew = new Map(stored.newItems.map((item) => [item.url, item]));
    const currentByUrl = new Map(items.map((item) => [item.url, item]));

    for (const item of items) {
      if (!previouslySeen.has(item.url)) alreadyNew.set(item.url, item);
    }

    // Compare saved project snapshots before replacing them with current metadata.
    // This is how the watchlist can report changes without treating every star
    // increase or metadata edit as an important update.
    const savedProjectUpdates = new Map(
      stored.savedProjectUpdates.map((update) => [update.id, update]),
    );
    for (const savedItem of stored.savedItems) {
      const currentItem = currentByUrl.get(savedItem.url);
      if (!currentItem) continue;
      for (const update of detectSavedProjectUpdates(savedItem, currentItem)) {
        if (!savedProjectUpdates.has(update.id)) {
          savedProjectUpdates.set(update.id, update);
        }
      }
    }

    const savedItems = uniqueByUrl(
      stored.savedItems.map((item) => currentByUrl.get(item.url) ?? item),
    );
    const newItems = uniqueByUrl(
      [...alreadyNew.values()].map((item) => currentByUrl.get(item.url) ?? item),
    );
    const orderedSavedUpdates = [...savedProjectUpdates.values()]
      .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
      .slice(0, 100);

    const next: PersonalRadarState = {
      ...stored,
      savedItems,
      newItems,
      savedProjectUpdates: orderedSavedUpdates,
      seenItemUrls: [...new Set([...stored.seenItemUrls, ...items.map((item) => item.url)])],
      lastVisitAt: now,
    };

    persistProfile(next);
    notify({ ...next, isReady: true, previousVisitAt: stored.lastVisitAt });
  }, [items]);

  const saveInterests = useCallback((interests: RadarInterestId[]) => {
    updateProfile((profile) => ({
      ...profile,
      preferencesSet: true,
      interests: [...new Set(interests)],
    }));
  }, []);

  const toggleSaved = useCallback((item: RadarItem) => {
    updateProfile((profile) => {
      const exists = profile.savedItems.some((saved) => saved.url === item.url);
      const savedItems = exists
        ? profile.savedItems.filter((saved) => saved.url !== item.url)
        : [item, ...profile.savedItems];
      const savedProjectUpdates = exists
        ? profile.savedProjectUpdates.filter((update) => update.item.url !== item.url)
        : profile.savedProjectUpdates;
      return { ...profile, savedItems, savedProjectUpdates };
    });
  }, []);

  const toggleSavedTool = useCallback((tool: DiscoveredTool) => {
    updateProfile((profile) => {
      const exists = profile.savedTools.some((saved) => saved.url === tool.url);
      const savedTools = exists
        ? profile.savedTools.filter((saved) => saved.url !== tool.url)
        : [tool, ...profile.savedTools];
      return { ...profile, savedTools };
    });
  }, []);

  const markNewItemsReviewed = useCallback(() => {
    updateProfile((profile) => ({ ...profile, newItems: [] }));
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
    markNewItemsReviewed,
    markSavedUpdateReviewed,
    markSavedUpdatesReviewed,
  };
}

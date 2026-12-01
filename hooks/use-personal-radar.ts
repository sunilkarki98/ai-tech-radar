"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import type { RadarItem } from "@/types/radar";

const STORAGE_KEY = "ai-tech-radar:personal:v1";

export const RADAR_INTERESTS = [
  {
    id: "agents-mcp",
    label: "AI agents & MCP",
    description: "Agent frameworks, tool use and MCP servers",
    keywords: ["agent", "agents", "mcp", "tool calling", "openclaw", "orchestration"],
  },
  {
    id: "ai-coding",
    label: "AI coding tools",
    description: "Coding assistants, code agents and developer workflows",
    keywords: ["coding", "code assistant", "code editor", "copilot", "software engineering", "autogpt"],
  },
  {
    id: "local-llms",
    label: "Local AI & LLMs",
    description: "Run models locally, inference engines and quantization",
    keywords: ["local llm", "local model", "inference", "ollama", "gguf", "llama", "quantization", "cpu-only"],
  },
  {
    id: "rag-search",
    label: "RAG & search",
    description: "Retrieval, embeddings, vector databases and knowledge systems",
    keywords: ["rag", "retrieval", "vector database", "embedding", "semantic search", "knowledge base"],
  },
  {
    id: "automation",
    label: "Automation & workflows",
    description: "Workflow builders, integrations and business automation",
    keywords: ["automation", "workflow", "n8n", "integration", "orchestration"],
  },
  {
    id: "models-inference",
    label: "Models & inference",
    description: "Open models, model serving and AI infrastructure",
    keywords: ["model", "llm", "inference", "model serving", "transformer", "hugging face"],
  },
  {
    id: "developer-tools",
    label: "Developer tools",
    description: "Libraries, frameworks, APIs and open-source infrastructure",
    keywords: ["developer tool", "sdk", "library", "framework", "api", "typescript", "python", "open source"],
  },
  {
    id: "ai-apps",
    label: "AI apps & demos",
    description: "Useful AI applications and things you can try",
    keywords: ["demo", "space", "ai app", "image generation", "speech", "text generation", "text-to"],
  },
] as const;

export type RadarInterestId = (typeof RADAR_INTERESTS)[number]["id"];

export type SavedProjectUpdateKind = "release" | "activity";

export interface SavedProjectUpdate {
  id: string;
  kind: SavedProjectUpdateKind;
  item: RadarItem;
  message: string;
  occurredAt: string;
  linkUrl: string;
}

export interface PersonalRadarState {
  preferencesSet: boolean;
  interests: RadarInterestId[];
  savedItems: RadarItem[];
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

function uniqueItems(items: RadarItem[]) {
  return [...new Map(items.map((item) => [item.url, item])).values()];
}

function isSavedProjectUpdate(value: unknown): value is SavedProjectUpdate {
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
  const currentPush = current.pushed_at ? Date.parse(current.pushed_at) : NaN;
  if (Number.isFinite(previousPush) && Number.isFinite(currentPush) && currentPush > previousPush) {
    updates.push({
      id: `${current.url}::activity::${current.pushed_at}`,
      kind: "activity",
      item: current,
      message: `New repository activity was recorded on ${current.pushed_at.slice(0, 10)}.`,
      occurredAt: current.pushed_at,
      linkUrl: current.url,
    });
  }

  return updates;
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
        ? uniqueItems(stored.savedItems.filter(isRadarItem))
        : [],
      newItems: Array.isArray(stored.newItems)
        ? uniqueItems(stored.newItems.filter(isRadarItem))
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
  const { isReady: _isReady, previousVisitAt: _previousVisitAt, ...profile } = currentSnapshot;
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

export function matchesRadarInterests(item: RadarItem, interests: RadarInterestId[]) {
  if (interests.length === 0) return true;

  const searchable = [
    item.title,
    item.description,
    item.readme_summary,
    item.category,
    item.language,
    item.license,
    ...(item.topics ?? []),
    ...(item.tags ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return RADAR_INTERESTS
    .filter((interest) => interests.includes(interest.id))
    .some((interest) => interest.keywords.some((keyword) => searchable.includes(keyword)));
}

export function usePersonalRadar(items: RadarItem[]) {
  const processedSignature = useRef<string | null>(null);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    const signature = getCollectionSignature(items);
    if (processedSignature.current === signature) return;
    processedSignature.current = signature;

    const now = new Date().toISOString();
    const stored = readStoredProfile() ?? (currentSnapshot.isReady ? currentProfile() : null);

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

    const savedItems = uniqueItems(
      stored.savedItems.map((item) => currentByUrl.get(item.url) ?? item),
    );
    const newItems = uniqueItems(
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
    markNewItemsReviewed,
    markSavedUpdateReviewed,
    markSavedUpdatesReviewed,
  };
}

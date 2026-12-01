"use client";

import { useCallback, useEffect, useState } from "react";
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

export interface PersonalRadarState {
  preferencesSet: boolean;
  interests: RadarInterestId[];
  savedItems: RadarItem[];
  newItems: RadarItem[];
  seenItemUrls: string[];
  lastVisitAt: string | null;
}

const EMPTY_STATE: PersonalRadarState = {
  preferencesSet: false,
  interests: [],
  savedItems: [],
  newItems: [],
  seenItemUrls: [],
  lastVisitAt: null,
};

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

function readStoredState(): PersonalRadarState | null {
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
      seenItemUrls: Array.isArray(stored.seenItemUrls)
        ? [...new Set(stored.seenItemUrls.filter((url): url is string => typeof url === "string"))]
        : [],
      lastVisitAt: typeof stored.lastVisitAt === "string" ? stored.lastVisitAt : null,
    };
  } catch {
    return null;
  }
}

function persistState(state: PersonalRadarState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // The product remains usable for this visit when browser storage is unavailable.
  }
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
  const [profile, setProfile] = useState<PersonalRadarState>(EMPTY_STATE);
  const [isReady, setIsReady] = useState(false);
  const [previousVisitAt, setPreviousVisitAt] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date().toISOString();
    const stored = readStoredState();

    // On first use, establish a baseline. Existing discoveries are not falsely
    // presented as new; future collections can be compared with this visit.
    if (!stored) {
      const initial: PersonalRadarState = {
        ...EMPTY_STATE,
        seenItemUrls: items.map((item) => item.url),
        lastVisitAt: now,
      };
      persistState(initial);
      setProfile(initial);
      setPreviousVisitAt(null);
      setIsReady(true);
      return;
    }

    const previouslySeen = new Set(stored.seenItemUrls);
    const alreadyNew = new Map(stored.newItems.map((item) => [item.url, item]));
    const currentByUrl = new Map(items.map((item) => [item.url, item]));

    for (const item of items) {
      if (!previouslySeen.has(item.url)) {
        alreadyNew.set(item.url, item);
      }
    }

    // Keep saved/new cards useful when a project is still in the latest report.
    const savedItems = uniqueItems(
      stored.savedItems.map((item) => currentByUrl.get(item.url) ?? item),
    );
    const newItems = uniqueItems(
      [...alreadyNew.values()].map((item) => currentByUrl.get(item.url) ?? item),
    );

    const next: PersonalRadarState = {
      ...stored,
      savedItems,
      newItems,
      seenItemUrls: [...new Set([...stored.seenItemUrls, ...items.map((item) => item.url)])],
      lastVisitAt: now,
    };

    persistState(next);
    setProfile(next);
    setPreviousVisitAt(stored.lastVisitAt);
    setIsReady(true);
  }, [items]);

  const saveInterests = useCallback((interests: RadarInterestId[]) => {
    setProfile((current) => {
      const next = {
        ...current,
        preferencesSet: true,
        interests: [...new Set(interests)],
      };
      persistState(next);
      return next;
    });
  }, []);

  const toggleSaved = useCallback((item: RadarItem) => {
    setProfile((current) => {
      const exists = current.savedItems.some((saved) => saved.url === item.url);
      const savedItems = exists
        ? current.savedItems.filter((saved) => saved.url !== item.url)
        : [item, ...current.savedItems];
      const next = { ...current, savedItems };
      persistState(next);
      return next;
    });
  }, []);

  const markNewItemsReviewed = useCallback(() => {
    setProfile((current) => {
      const next = { ...current, newItems: [] };
      persistState(next);
      return next;
    });
  }, []);

  return {
    profile,
    isReady,
    previousVisitAt,
    saveInterests,
    toggleSaved,
    markNewItemsReviewed,
  };
}

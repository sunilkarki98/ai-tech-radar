export const DISCOVERY_TASKS = [
  { id: "video", label: "Create videos", query: "video", searchTerms: ["video", "clips", "animation", "video generation"] },
  { id: "images", label: "Generate images", query: "image", searchTerms: ["image", "illustration", "visual generation", "image generation"] },
  { id: "audio", label: "Create audio", query: "audio", searchTerms: ["audio", "speech", "voice", "text-to-speech", "music", "transcription"] },
  { id: "agents", label: "Build AI agents", query: "agent", searchTerms: ["agent", "mcp", "automation", "orchestration"] },
  { id: "coding", label: "Code & build", query: "code", searchTerms: ["code", "developer", "programming", "software development"] },
  { id: "research", label: "Research & learn", query: "research", searchTerms: ["research", "paper", "academic", "reasoning"] },
] as const;

export type DiscoveryTaskId = (typeof DISCOVERY_TASKS)[number]["id"];

interface TaskSearchEntry {
  title: string;
  description: string;
  category: string;
  tool?: {
    categories?: string[];
    signals?: { topics?: string[] };
  };
  radarItem?: {
    category?: string;
    categories?: string[];
    language?: string;
    agent_type?: string;
    agent_types?: string[];
    topics?: string[];
    tags?: string[];
  };
}

function searchableText(entry: TaskSearchEntry): string {
  return [
    entry.title,
    entry.description,
    entry.category,
    ...(entry.tool?.categories ?? []),
    ...(entry.tool?.signals?.topics ?? []),
    entry.radarItem?.category,
    ...(entry.radarItem?.categories ?? []),
    entry.radarItem?.language,
    entry.radarItem?.agent_type,
    ...(entry.radarItem?.agent_types ?? []),
    ...(entry.radarItem?.topics ?? []),
    ...(entry.radarItem?.tags ?? []),
  ]
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();
}

export function matchesDiscoveryTask(entry: TaskSearchEntry, taskId: string): boolean {
  const task = DISCOVERY_TASKS.find((candidate) => candidate.id === taskId);
  if (!task) return false;
  const searchable = searchableText(entry);
  return task.searchTerms.some((term) => searchable.includes(term));
}

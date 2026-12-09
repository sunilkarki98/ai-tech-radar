import { matchesExploreSearch, type ExploreSearchEntry } from "@/lib/explore-search";

export const DISCOVERY_TASKS = [
  { id: "video", label: "Create videos", query: "video", searchTerms: ["video", "clips", "animation", "video generation"] },
  { id: "images", label: "Generate images", query: "image", searchTerms: ["image", "illustration", "visual generation", "image generation"] },
  { id: "audio", label: "Create audio", query: "audio", searchTerms: ["audio", "speech", "voice", "text-to-speech", "music", "transcription"] },
  { id: "agents", label: "Build AI agents", query: "agent", searchTerms: ["agent", "mcp", "automation", "orchestration"] },
  { id: "coding", label: "Code & build", query: "code", searchTerms: ["code", "developer", "programming", "software development"] },
  { id: "research", label: "Research & learn", query: "research", searchTerms: ["research", "paper", "academic", "reasoning"] },
] as const;

export type DiscoveryTaskId = (typeof DISCOVERY_TASKS)[number]["id"];

export function matchesDiscoveryTask(entry: ExploreSearchEntry, taskId: string): boolean {
  const task = DISCOVERY_TASKS.find((candidate) => candidate.id === taskId);
  return task ? task.searchTerms.some((term) => matchesExploreSearch(entry, term)) : false;
}

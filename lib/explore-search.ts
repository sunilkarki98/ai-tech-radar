import type { DiscoveredTool, RadarItem } from "../types/radar.ts";

export interface ExploreSearchEntry {
  title: string;
  description: string;
  category: string;
  tags?: string[];
  tool?: Pick<DiscoveredTool, "categories" | "signals">;
  radarItem?: Pick<
    RadarItem,
    "category" | "categories" | "language" | "topics" | "tags" | "agent_type" | "agent_types"
  >;
}

export function matchesExploreSearch(entry: ExploreSearchEntry, query: string): boolean {
  const term = query.trim().toLowerCase();
  if (!term) return true;

  const searchable = [
    entry.title,
    entry.description,
    entry.category,
    ...(entry.tags ?? []),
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

  return searchable.includes(term);
}

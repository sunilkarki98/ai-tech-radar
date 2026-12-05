import type { HeroShippedEntry } from "@/lib/hero-launches";

export type HeroTimeFilter = "today" | "launching-today" | "upcoming";

export function isHeroTimestampToday(timestamp: number): boolean {
  if (!timestamp) return false;
  const date = new Date(timestamp);
  const now = new Date();
  return date.getFullYear() === now.getFullYear()
    && date.getMonth() === now.getMonth()
    && date.getDate() === now.getDate();
}

export function matchesHeroTimeFilter(entry: HeroShippedEntry, filter: HeroTimeFilter): boolean {
  if (filter === "today") return isHeroTimestampToday(entry.sortTimestamp);
  if (filter === "launching-today") return entry.kind === "launch" && isHeroTimestampToday(entry.sortTimestamp);
  // The current feed has no scheduled-date field, so never infer upcoming launches.
  return false;
}

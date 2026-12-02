import type { RadarItem } from "@/types/radar";

/**
 * Keep one ranked representative of each possible-duplicate group in the
 * default feed. The source report remains untouched, and explicit searches
 * can still show every repository in the group.
 */
export function collapsePossibleDuplicates(items: RadarItem[]): RadarItem[] {
  const seenGroups = new Set<string>();

  return items.filter((item) => {
    const group = item.duplicate_review?.group?.trim();
    if (!group) return true;
    if (seenGroups.has(group)) return false;
    seenGroups.add(group);
    return true;
  });
}

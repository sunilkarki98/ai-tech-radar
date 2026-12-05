import type { RadarItem } from "@/types/radar";

/**
 * General Hacker News discussions (essays, news, mailing lists) are better scanned
 * in a compact community-pulse strip than mixed into tool/repo project cards.
 * Show HN launches and repo-linked threads remain in the main discovery grid.
 */
export function isGeneralHnDiscussion(item: RadarItem): boolean {
  if (item.category !== "Hacker News discussions") return false;
  if (/^show hn\b/i.test(item.title.trim())) return false;
  const target = `${item.external_url ?? ""} ${item.url ?? ""}`;
  if (/https?:\/\/(?:www\.)?(?:github\.com|huggingface\.co|codefloe\.com|gitlab\.com|codeberg\.org)\//i.test(target)) {
    return false;
  }
  return true;
}

export function splitRadarFeed(
  items: RadarItem[],
  pulseLimit = 5,
): { projectItems: RadarItem[]; discussionPulse: RadarItem[] } {
  const projectItems: RadarItem[] = [];
  const discussions: RadarItem[] = [];

  for (const item of items) {
    if (isGeneralHnDiscussion(item)) {
      discussions.push(item);
    } else {
      projectItems.push(item);
    }
  }

  discussions.sort((a, b) => {
    const engA = (a.points ?? 0) + 2 * (a.comments ?? 0);
    const engB = (b.points ?? 0) + 2 * (b.comments ?? 0);
    return engB - engA;
  });

  return {
    projectItems,
    discussionPulse: discussions.slice(0, pulseLimit),
  };
}

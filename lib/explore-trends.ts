import type { RadarReport } from "../types/radar.ts";
import { canonicalGithubUrl } from "./trends.ts";
import { resolveDiscoveryCategory } from "./discovery-taxonomy.ts";

export interface ExploreTrendingProject {
  title: string;
  url: string;
  description: string;
  category: string;
  stars: number;
  delta: number;
  fromDate: string;
  toDate: string;
  elapsedDays: number;
  starsPerDay: number;
}

/**
 * Returns only positive, comparable repository movements from a recorded
 * seven-day window. One- or two-snapshot changes are deliberately excluded.
 */
export function getExploreTrendingProjects(
  report: RadarReport | null | undefined,
  limit = 3,
): ExploreTrendingProject[] {
  if (!report?.trends || limit <= 0) return [];

  const trendsByUrl = new Map(
    report.trends.projects.flatMap((project) => {
      const canonical = canonicalGithubUrl(project.url);
      return canonical ? [[canonical, project] as const] : [];
    }),
  );
  const itemsByUrl = new Map<string, ExploreTrendingProject>();

  for (const item of report.items) {
    const canonical = canonicalGithubUrl(item.url);
    if (!canonical) continue;
    const trend = trendsByUrl.get(canonical);
    const window = trend?.change_7d;
    const change = window?.stars;
    if (!window || !change || window.elapsed_days < 7 || change.delta <= 0) continue;

    const category = resolveDiscoveryCategory(
      item.technology_category,
      [item.title, item.description, item.readme_summary, ...(item.topics ?? []), ...(item.tags ?? [])]
        .filter(Boolean)
        .join(" "),
    );

    const candidate: ExploreTrendingProject = {
      title: item.title,
      url: item.url,
      description: item.readme_summary || item.description || "Open the source to inspect this project.",
      category: category.label,
      stars: change.end,
      delta: change.delta,
      fromDate: window.from_date,
      toDate: window.to_date,
      elapsedDays: window.elapsed_days,
      starsPerDay: change.delta / window.elapsed_days,
    };
    const existing = itemsByUrl.get(canonical);
    if (!existing || candidate.delta > existing.delta) itemsByUrl.set(canonical, candidate);
  }

  return [...itemsByUrl.values()]
    .sort((a, b) => b.starsPerDay - a.starsPerDay || b.delta - a.delta || b.stars - a.stars || a.title.localeCompare(b.title))
    .slice(0, Math.min(limit, 6));
}

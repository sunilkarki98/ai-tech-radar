import type { RadarReport } from "../types/radar.ts";
import { canonicalGithubUrl } from "./trends.ts";
import { resolveDiscoveryCategory } from "./discovery-taxonomy.ts";

export interface ExploreTrendingProject {
  title: string;
  url: string;
  category: string;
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
  if (!report?.trends || !Number.isFinite(limit) || limit <= 0) return [];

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
    const elapsedDays = window?.elapsed_days;
    if (
      !window ||
      !change ||
      typeof window.from_date !== "string" ||
      typeof window.to_date !== "string" ||
      typeof elapsedDays !== "number" ||
      !Number.isSafeInteger(elapsedDays) ||
      elapsedDays < 7 ||
      !/^\\d{4}-\\d{2}-\\d{2}$/.test(window.from_date) ||
      !/^\\d{4}-\\d{2}-\\d{2}$/.test(window.to_date) ||
      !Number.isSafeInteger(change.start) ||
      !Number.isSafeInteger(change.end) ||
      !Number.isSafeInteger(change.delta) ||
      change.end - change.start !== change.delta ||
      change.delta <= 0
    ) {
      continue;
    }

    const fromMs = Date.parse(`${window.from_date}T00:00:00Z`);
    const toMs = Date.parse(`${window.to_date}T00:00:00Z`);
    const actualDays = Math.round((toMs - fromMs) / 86_400_000);
    if (
      !Number.isFinite(fromMs) ||
      !Number.isFinite(toMs) ||
      actualDays !== elapsedDays
    ) {
      continue;
    }

    const category = resolveDiscoveryCategory(
      item.technology_category,
      [item.title, item.description, item.readme_summary, ...(item.topics ?? []), ...(item.tags ?? [])]
        .filter(Boolean)
        .join(" "),
    );

    const candidate: ExploreTrendingProject = {
      title: item.title,
      url: item.url,
      category: category.label,
      delta: change.delta,
      fromDate: window.from_date,
      toDate: window.to_date,
      elapsedDays: window.elapsed_days,
      starsPerDay: change.delta / elapsedDays,
    };
    const existing = itemsByUrl.get(canonical);
    if (!existing || candidate.starsPerDay > existing.starsPerDay) itemsByUrl.set(canonical, candidate);
  }

  return [...itemsByUrl.values()]
    .sort((a, b) => b.starsPerDay - a.starsPerDay || b.delta - a.delta || b.stars - a.stars || a.title.localeCompare(b.title))
    .slice(0, Math.min(Math.floor(limit), 6));
}

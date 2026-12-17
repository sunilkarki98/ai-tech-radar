import type { CatalogEntity } from "./entities.ts";

export type PopularityMetricKind = "downloads" | "stars" | "likes" | "points";
export type PopularityGroup = "repos" | "apps" | "models";

export interface EntityPopularity {
  value: number;
  kind: PopularityMetricKind;
}

export interface RankedCatalogEntry {
  entry: CatalogEntity;
  rank: number | null;
  group: PopularityGroup;
}

const GROUP_ORDER: PopularityGroup[] = ["repos", "apps", "models"];

function positiveFinite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/** Primary display group for an entity. Models win, then apps, then repos. */
export function getEntityPopularityGroup(entry: CatalogEntity): PopularityGroup {
  if (entry.kinds.includes("models")) return "models";
  if (entry.kinds.includes("apps")) return "apps";
  return "repos";
}

/**
 * All-time popularity metric for an entity, or null when no honest cumulative
 * metric exists (for example OpenRouter models, whose usage is period-based).
 */
export function getEntityPopularity(entry: CatalogEntity): EntityPopularity | null {
  if (entry.kinds.includes("models")) {
    if (entry.modelSource !== "huggingface") return null;
    const allTime = positiveFinite(entry.downloadsAllTime);
    if (allTime !== null) return { value: allTime, kind: "downloads" };
    const recent = positiveFinite(entry.downloads);
    if (recent !== null) return { value: recent, kind: "downloads" };
    const likes = positiveFinite(entry.likes);
    if (likes !== null) return { value: likes, kind: "likes" };
    return null;
  }

  const stars = positiveFinite(entry.stars);
  if (stars !== null) return { value: stars, kind: "stars" };
  const likes = positiveFinite(entry.likes);
  if (likes !== null) return { value: likes, kind: "likes" };
  const points = positiveFinite(entry.points);
  if (points !== null) return { value: points, kind: "points" };
  return null;
}

function compareByTitle(a: CatalogEntity, b: CatalogEntity): number {
  const titleA = a.title.toLowerCase();
  const titleB = b.title.toLowerCase();
  if (titleA !== titleB) return titleA < titleB ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

function comparePopularity(
  a: { entry: CatalogEntity; metric: EntityPopularity | null },
  b: { entry: CatalogEntity; metric: EntityPopularity | null },
): number {
  if (a.metric && b.metric) {
    if (a.metric.value !== b.metric.value) return b.metric.value - a.metric.value;
    return compareByTitle(a.entry, b.entry);
  }
  if (a.metric) return -1;
  if (b.metric) return 1;
  return compareByTitle(a.entry, b.entry);
}

function rankMembers(members: CatalogEntity[]): Array<{ entry: CatalogEntity; rank: number | null }> {
  const sorted = members
    .map((entry) => ({ entry, metric: getEntityPopularity(entry) }))
    .sort(comparePopularity);
  let rank = 0;
  return sorted.map((member) => {
    if (!member.metric) return { entry: member.entry, rank: null };
    rank += 1;
    return { entry: member.entry, rank };
  });
}

/**
 * Ranks a mixed catalog for the "Everything" view. Star counts and download
 * counts are not comparable, so entries are grouped by type and ranked within
 * each group.
 */
export function rankEntitiesByPopularity(entries: CatalogEntity[]): RankedCatalogEntry[] {
  const buckets = new Map<PopularityGroup, CatalogEntity[]>(
    GROUP_ORDER.map((group) => [group, []]),
  );
  for (const entry of entries) {
    buckets.get(getEntityPopularityGroup(entry))!.push(entry);
  }

  const ranked: RankedCatalogEntry[] = [];
  for (const group of GROUP_ORDER) {
    for (const item of rankMembers(buckets.get(group)!)) {
      ranked.push({ entry: item.entry, rank: item.rank, group });
    }
  }
  return ranked;
}

/**
 * Ranks a single-type list (apps, repos, or models) in one sequence. Entries
 * without a cumulative metric keep their title order after ranked entries.
 */
export function sortEntitiesByPopularity(entries: CatalogEntity[]): Array<{ entry: CatalogEntity; rank: number | null }> {
  return rankMembers(entries);
}

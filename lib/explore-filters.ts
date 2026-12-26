import type { CatalogEntity } from "./entities.ts";
import { isFreeModelPricing } from "./model-pricing.ts";

export type ExploreCostFilter = "all" | "free_open" | "free_tier" | "paid";

export type ExploreCostFilterableEntry = Pick<CatalogEntity, "costTier" | "pricing">;

export const EXPLORE_COST_FILTERS: ReadonlyArray<{ id: ExploreCostFilter; label: string }> = [
  { id: "all", label: "All costs" },
  { id: "free_open", label: "Open-source or free" },
  { id: "free_tier", label: "Free tier or freemium" },
  { id: "paid", label: "Paid" },
];

export function isExploreCostFilter(value: string | null | undefined): value is ExploreCostFilter {
  return EXPLORE_COST_FILTERS.some((option) => option.id === value);
}

/**
 * Cost facets are intentionally explicit:
 * - "free_open" covers open-source/free entries plus models with $0 pricing.
 * - "free_tier" covers free-tier and freemium entries only (no open-source overlap).
 * - "paid" covers entries verified as paid.
 */
export function matchesExploreCostFilter(
  entry: ExploreCostFilterableEntry,
  filter: ExploreCostFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "free_open") {
    return entry.costTier === "open_source_free" || isFreeModelPricing(entry.pricing);
  }
  if (filter === "free_tier") {
    return entry.costTier === "free_tier" || entry.costTier === "freemium";
  }
  return entry.costTier === "paid";
}

export type ExploreEasyEntry = Pick<CatalogEntity, "kinds" | "usability" | "curatedSteps">;

export function isEasyToUse(entry: ExploreEasyEntry): boolean {
  return entry.usability === "ready_web" || entry.usability === "ready_app" || entry.kinds.includes("apps");
}

/** Ready apps first, then other apps, repos, models; stable within groups. */
export function sortExploreAppsFirst<T extends ExploreEasyEntry>(entries: readonly T[]): T[] {
  const rank = (entry: T) =>
    entry.curatedSteps?.length ? 0 : isEasyToUse(entry) ? 1 : entry.kinds.includes("repos") ? 2 : 3;
  return [...entries].sort((a, b) => rank(a) - rank(b));
}

export function plainKindLabel(entry: ExploreEasyEntry): string {
  if (entry.kinds.includes("apps") && entry.kinds.includes("repos")) return "App · Open source";
  if (entry.kinds.includes("apps")) return "App — easy to use";
  if (entry.kinds.includes("repos")) return "Open-source project — needs setup";
  return "Model — for developers";
}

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

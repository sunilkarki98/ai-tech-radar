import type { CostTier, TaskCategoryId } from "@/lib/taxonomy";

export interface VerifiedEntityEnrichment {
  canonicalKey: string;
  verifiedAt: string;
  pricingTier: CostTier;
  pricingNote: string;
  pricingUrl: string;
  useCase: string;
  whoShouldUse: string[];
  whoShouldNotUse: string[];
  hardwareNotes?: string;
  limitations: string[];
  taskOverrides?: TaskCategoryId[];
  alternativeKeys?: string[];
}

export declare const VERIFIED_ENRICHMENT_ENTRIES: readonly VerifiedEntityEnrichment[];

export declare function findVerifiedEnrichment(
  urls: Array<string | undefined | null>,
): VerifiedEntityEnrichment | undefined;

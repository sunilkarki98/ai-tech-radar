import type { CostTier } from "@/lib/taxonomy";

export interface CuratedApp {
  name: string;
  url: string;
  description: string;
  steps: string[];
  audience: string;
  usability: "ready_web" | "ready_app";
  pricingTier: CostTier;
  pricingUrl: string;
  pricingNote: string;
  freeLimitNote?: string;
  pricingVerifiedAt: string;
  signupRequired: boolean;
  cardRequiredToTry: boolean | null;
}

export declare const CURATED_APPS: readonly CuratedApp[];

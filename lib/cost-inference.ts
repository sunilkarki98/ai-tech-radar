import { isFreeModelPricing } from "./model-pricing.ts";
import { COST_TIER_LABELS, type CostTier } from "./taxonomy.mjs";
import type { ModelTokenPricing } from "../types/radar.ts";

/**
 * Evidence-based cost labels (Trust Pack 2).
 *
 * A cost tier is claimed only from source evidence the collector actually
 * observed: verified enrichment, published OpenRouter pricing, a FOSS
 * license string, a Hugging Face Space/model page, or a public source
 * repository. Price numbers are never invented; when the evidence does
 * not settle paid-vs-free, the tier stays "unknown" ("Cost unverified")
 * and only the label may add what IS known (e.g. public code with an
 * unknown license). Order matters: stronger evidence wins.
 */

export interface CostEvidence {
  /** Verified enrichment pricing tier, when a human checked the source. */
  enrichmentTier?: CostTier | null;
  modelSource?: "huggingface" | "openrouter";
  pricing?: ModelTokenPricing;
  /** OpenRouter model id / title, for the published ":free" variant suffix. */
  modelId?: string | null;
  /** License string from the source (repo license or HF license tag). */
  license?: string | null;
  /** Primary source URL (Space/model/repo/product page). */
  sourceHref?: string | null;
  /** Linked public source repository, when one exists. */
  repoSourceHref?: string | null;
  /** Discovery source types, e.g. "huggingface", "github", "product_hunt". */
  discoverySourceTypes?: readonly string[];
  tags?: readonly string[];
}

export interface InferredCost {
  tier: CostTier;
  label: string;
  /** Short evidence note, for explainability and tests. */
  evidence: string;
}

const FOSS_LICENSE_RE = /\b(mit|apache|bsd|isc|mpl|gpl|agpl|lgpl|unlicense|cc0|zlib|boost)\b/i;
const HF_SPACE_RE = /^https?:\/\/(?:www\.)?huggingface\.co\/spaces\//i;
const HF_MODEL_RE = /^https?:\/\/(?:www\.)?huggingface\.co\/(?!spaces\/|papers\/|datasets\/)[^/]+\/[^/]+/i;
const GITHUB_REPO_RE = /^https?:\/\/(?:www\.)?github\.com\/[^/]+\/[^/]+/i;

function licenseFromTags(tags?: readonly string[]): string | null {
  for (const tag of tags ?? []) {
    const match = /^license:(.+)$/i.exec(tag.trim());
    if (match) return match[1].trim();
  }
  return null;
}

export function inferCost(evidence: CostEvidence): InferredCost {
  if (evidence.enrichmentTier) {
    return {
      tier: evidence.enrichmentTier,
      label: COST_TIER_LABELS[evidence.enrichmentTier],
      evidence: "verified enrichment",
    };
  }

  if (evidence.modelSource === "openrouter") {
    if (evidence.pricing) {
      const free = isFreeModelPricing(evidence.pricing);
      return {
        tier: free ? "free_tier" : "paid",
        label: COST_TIER_LABELS[free ? "free_tier" : "paid"],
        evidence: "published OpenRouter pricing",
      };
    }
    if (evidence.modelId && /:free$/i.test(evidence.modelId.trim())) {
      return { tier: "free_tier", label: COST_TIER_LABELS.free_tier, evidence: "OpenRouter :free variant" };
    }
  }

  const license = evidence.license ?? licenseFromTags(evidence.tags);
  const isHfModel =
    evidence.modelSource === "huggingface" ||
    Boolean(evidence.sourceHref && HF_MODEL_RE.test(evidence.sourceHref));
  if (license && FOSS_LICENSE_RE.test(license)) {
    return isHfModel
      ? { tier: "open_source_free", label: "Free · open weights", evidence: `license ${license}` }
      : { tier: "open_source_free", label: "Free · open source", evidence: `license ${license}` };
  }

  const sourceHref = evidence.sourceHref ?? "";
  if (HF_SPACE_RE.test(sourceHref)) {
    // A public Space runs in the browser for free; that says nothing
    // about the underlying product's pricing, so claim only "free to try".
    return { tier: "free_tier", label: "Free to try", evidence: "public Hugging Face Space" };
  }

  if (isHfModel) {
    // Public model weights download for free; the license may still
    // restrict use, so the label says exactly that and no more.
    return license
      ? {
          tier: "open_source_free",
          label: "Free download · check license",
          evidence: `license ${license}`,
        }
      : {
          tier: "open_source_free",
          label: "Free download · license unknown",
          evidence: "public Hugging Face model",
        };
  }

  if (evidence.discoverySourceTypes?.includes("huggingface")) {
    return { tier: "free_tier", label: "Free to try", evidence: "Hugging Face discovery source" };
  }

  const hasPublicRepo =
    Boolean(evidence.repoSourceHref && GITHUB_REPO_RE.test(evidence.repoSourceHref)) ||
    GITHUB_REPO_RE.test(sourceHref) ||
    Boolean(evidence.discoverySourceTypes?.includes("github"));
  if (hasPublicRepo) {
    // Public code is not proof of a free product or a FOSS license:
    // keep the tier unknown, but tell the visitor what is known.
    return {
      tier: "unknown",
      label: "Public code · license unknown",
      evidence: "public repository, no license observed",
    };
  }

  return { tier: "unknown", label: COST_TIER_LABELS.unknown, evidence: "no cost evidence observed" };
}

import type { ModelTokenPricing } from "../types/radar.ts";

export function hasModelPricing(pricing?: ModelTokenPricing | null): pricing is ModelTokenPricing {
  if (!pricing) return false;
  return (
    typeof pricing.prompt_per_million === "number" && Number.isFinite(pricing.prompt_per_million) ||
    typeof pricing.completion_per_million === "number" && Number.isFinite(pricing.completion_per_million) ||
    typeof pricing.request === "number" && Number.isFinite(pricing.request)
  );
}

export function isFreeModelPricing(pricing?: ModelTokenPricing | null): boolean {
  if (!hasModelPricing(pricing)) return false;
  if ((pricing.request ?? 0) > 0) return false;
  return pricing.prompt_per_million === 0 && pricing.completion_per_million === 0;
}

/** Compact human-readable context window, e.g. "1M" or "128K". */
export function formatContextWindow(contextLength?: number | null): string | null {
  if (typeof contextLength !== "number" || !Number.isFinite(contextLength) || contextLength <= 0) {
    return null;
  }
  if (contextLength >= 1_000_000) {
    const value = contextLength / 1_000_000;
    const digits = contextLength >= 10_000_000 ? 0 : 1;
    return `${value.toFixed(digits).replace(/\.0+$/, "")}M`;
  }
  if (contextLength >= 1_000) {
    const value = contextLength / 1_000;
    const digits = contextLength >= 100_000 ? 0 : 1;
    return `${value.toFixed(digits).replace(/\.0+$/, "")}K`;
  }
  return String(contextLength);
}

function formatUsd(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "$0";
  if (value >= 1) return `$${value.toFixed(2)}`;
  const digits = value >= 0.01 ? 4 : 6;
  const trimmed = value.toFixed(digits).replace(/0+$/, "").replace(/\.$/, "");
  const [whole, fraction = ""] = trimmed.split(".");
  return `$${whole}.${fraction.padEnd(2, "0")}`;
}

/** Compact price label for row tags, e.g. "Free" or "$0.10 / $0.40 per 1M". */
export function formatModelPricing(pricing?: ModelTokenPricing | null): string | null {
  if (!hasModelPricing(pricing)) return null;
  if (isFreeModelPricing(pricing)) return "Free";

  const prompt = pricing.prompt_per_million;
  const completion = pricing.completion_per_million;
  if (typeof prompt === "number" && typeof completion === "number") {
    return `${formatUsd(prompt)} / ${formatUsd(completion)} per 1M`;
  }
  if (typeof prompt === "number") return `${formatUsd(prompt)} input / 1M`;
  if (typeof completion === "number") return `${formatUsd(completion)} output / 1M`;
  if (typeof pricing.request === "number") return `${formatUsd(pricing.request)} per request`;
  return null;
}

/** Detailed price line for the profile fact panel. */
export function formatModelPricingDetail(pricing?: ModelTokenPricing | null): string | null {
  if (!hasModelPricing(pricing)) return null;
  if (isFreeModelPricing(pricing)) return "$0 input / $0 output per 1M tokens";

  const prompt = pricing.prompt_per_million;
  const completion = pricing.completion_per_million;
  if (typeof prompt === "number" && typeof completion === "number") {
    return `${formatUsd(prompt)} input / ${formatUsd(completion)} output per 1M tokens`;
  }
  if (typeof prompt === "number") return `${formatUsd(prompt)} per 1M input tokens`;
  if (typeof completion === "number") return `${formatUsd(completion)} per 1M output tokens`;
  if (typeof pricing.request === "number") return `${formatUsd(pricing.request)} per request`;
  return null;
}

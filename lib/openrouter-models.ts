import type { OpenRouterModelMetadata } from "../types/radar.ts";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function optionalText(value: unknown): string | null | undefined {
  if (value === null) return null;
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function optionalNumber(value: unknown): number | null | undefined {
  if (value === null) return null;
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

function optionalStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return [...new Set(value.filter((item): item is string =>
    typeof item === "string" && item.trim().length > 0,
  ).map((item) => item.trim()))];
}

function normalizeModel(value: unknown): OpenRouterModelMetadata | null {
  const raw = asRecord(value);
  if (!raw || typeof raw.id !== "string" || !raw.id.includes("/")) return null;

  const architectureRaw = asRecord(raw.architecture);
  const pricingRaw = asRecord(raw.pricing);
  const providerRaw = asRecord(raw.top_provider);

  const architecture = architectureRaw ? {
    modality: optionalText(architectureRaw.modality),
    input_modalities: optionalStringArray(architectureRaw.input_modalities),
    output_modalities: optionalStringArray(architectureRaw.output_modalities),
    tokenizer: optionalText(architectureRaw.tokenizer),
  } : undefined;
  const pricing = pricingRaw ? {
    prompt: optionalText(pricingRaw.prompt),
    completion: optionalText(pricingRaw.completion),
    input_cache_read: optionalText(pricingRaw.input_cache_read),
  } : undefined;
  const topProvider = providerRaw ? {
    context_length: optionalNumber(providerRaw.context_length),
    max_completion_tokens: optionalNumber(providerRaw.max_completion_tokens),
    is_moderated: typeof providerRaw.is_moderated === "boolean" ? providerRaw.is_moderated : undefined,
  } : undefined;

  return {
    id: raw.id,
    canonical_slug: optionalText(raw.canonical_slug),
    name: optionalText(raw.name),
    description: optionalText(raw.description),
    context_length: optionalNumber(raw.context_length),
    architecture,
    pricing,
    top_provider: topProvider,
    supported_parameters: optionalStringArray(raw.supported_parameters),
    is_open_weight: typeof raw.is_open_weight === "boolean" ? raw.is_open_weight : undefined,
    hugging_face_id: optionalText(raw.hugging_face_id),
  };
}

/**
 * Selects one public catalogue record for each ranked model ID.
 * OpenRouter usage data can use a dated canonical slug while the catalogue
 * ID uses a shorter version, so match both fields.
 */
export function selectOpenRouterModelMetadata(
  payload: unknown,
  modelIds: Iterable<string>,
): OpenRouterModelMetadata[] {
  const root = asRecord(payload);
  if (!root || !Array.isArray(root.data)) return [];

  const normalized = root.data
    .map(normalizeModel)
    .filter((model): model is OpenRouterModelMetadata => model !== null);
  const selected: OpenRouterModelMetadata[] = [];

  for (const requestedId of new Set(modelIds)) {
    const candidates = normalized.filter((model) =>
      model.id === requestedId || model.canonical_slug === requestedId,
    );
    candidates.sort((a, b) => {
      const score = (model: OpenRouterModelMetadata) =>
        (model.id === requestedId ? 0 : 2) +
        (model.id.includes(":") ? 1 : 0) +
        (!model.description ? 1 : 0);
      return score(a) - score(b);
    });
    if (candidates[0]) selected.push(candidates[0]);
  }

  return selected;
}

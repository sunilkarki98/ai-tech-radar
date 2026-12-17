import type { ModelTokenPricing, OpenRouterUsageRow } from "../types/radar.ts";

export interface OpenRouterModelMetadata {
  description?: string;
  context_length?: number;
  pricing?: ModelTokenPricing;
}

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function positiveInteger(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return value;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function parsePerMillionPrice(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(numeric) || numeric < 0) return undefined;
  return Math.round(numeric * 1_000_000 * 1_000_000) / 1_000_000;
}

function parseRequestPrice(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(numeric) || numeric < 0) return undefined;
  return numeric;
}

function parseDescription(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/https?:\/\/[^\s"'<>]+/gi, " ")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return undefined;
  if (cleaned.length <= 420) return cleaned;
  const trimmed = cleaned.slice(0, 419).trimEnd();
  const breakpoint = Math.max(trimmed.lastIndexOf(". "), trimmed.lastIndexOf(" "));
  return `${breakpoint > 240 ? trimmed.slice(0, breakpoint + 1).trimEnd() : trimmed}…`;
}

export function parseOpenRouterPricing(value: unknown): ModelTokenPricing | undefined {
  const raw = asRecord(value);
  if (!raw) return undefined;
  const prompt = parsePerMillionPrice(raw.prompt);
  const completion = parsePerMillionPrice(raw.completion);
  const request = parseRequestPrice(raw.request);
  if (prompt === undefined && completion === undefined && request === undefined) return undefined;
  return {
    ...(prompt !== undefined ? { prompt_per_million: prompt } : {}),
    ...(completion !== undefined ? { completion_per_million: completion } : {}),
    ...(request !== undefined ? { request } : {}),
  };
}

function parseModelMetadata(rawValue: unknown): OpenRouterModelMetadata | null {
  const raw = asRecord(rawValue);
  if (!raw) return null;
  const topProvider = asRecord(raw.top_provider);
  const contextLength = positiveInteger(raw.context_length) ?? positiveInteger(topProvider?.context_length);
  const pricing = parseOpenRouterPricing(raw.pricing);
  const description = parseDescription(raw.description);
  if (contextLength === undefined && !pricing && !description) return null;
  return {
    ...(description ? { description } : {}),
    ...(contextLength !== undefined ? { context_length: contextLength } : {}),
    ...(pricing ? { pricing } : {}),
  };
}

function variantSuffix(modelId: string): string {
  const match = /(:[A-Za-z0-9_.-]+)$/.exec(modelId);
  return match ? match[1] : "";
}

/**
 * Indexes `/api/v1/models` entries by both live id and dated canonical slug so
 * ranking rows like `deepseek/...-20261017` and `...:free` resolve correctly.
 */
export function buildOpenRouterModelIndex(payload: unknown): Map<string, OpenRouterModelMetadata> {
  const index = new Map<string, OpenRouterModelMetadata>();
  const root = asRecord(payload);
  const data = Array.isArray(payload) ? payload : root && Array.isArray(root.data) ? root.data : [];
  for (const entry of data) {
    const raw = asRecord(entry);
    if (!raw) continue;
    const metadata = parseModelMetadata(raw);
    if (!metadata) continue;
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    const canonical = typeof raw.canonical_slug === "string" ? raw.canonical_slug.trim() : "";
    if (id) index.set(id, metadata);
    if (!canonical) continue;
    const suffix = id ? variantSuffix(id) : "";
    if (suffix) {
      index.set(`${canonical}${suffix}`, metadata);
      if (!index.has(canonical)) index.set(canonical, metadata);
    } else {
      index.set(canonical, metadata);
    }
  }
  return index;
}

export function lookupOpenRouterModelMetadata(
  index: ReadonlyMap<string, OpenRouterModelMetadata>,
  modelId: string,
): OpenRouterModelMetadata | undefined {
  return index.get(modelId);
}

/** Fallback metadata from `/api/v1/models/{model}/endpoints` for variants missing from the list. */
export function parseOpenRouterEndpointsMetadata(payload: unknown): OpenRouterModelMetadata | undefined {
  const data = asRecord(asRecord(payload)?.data);
  if (!data) return undefined;
  const description = parseDescription(data.description);
  let contextLength = positiveInteger(data.context_length);
  let pricing = parseOpenRouterPricing(data.pricing);
  let bestPrompt = pricing?.prompt_per_million ?? pricing?.request ?? Number.POSITIVE_INFINITY;
  const endpoints = Array.isArray(data.endpoints) ? data.endpoints : [];
  for (const value of endpoints) {
    const endpoint = asRecord(value);
    if (!endpoint) continue;
    const candidateContext = positiveInteger(endpoint.context_length);
    if (candidateContext !== undefined && (contextLength === undefined || candidateContext > contextLength)) {
      contextLength = candidateContext;
    }
    const candidatePricing = parseOpenRouterPricing(endpoint.pricing);
    if (!candidatePricing) continue;
    const score = candidatePricing.prompt_per_million
      ?? candidatePricing.request
      ?? Number.POSITIVE_INFINITY;
    if (score < bestPrompt) {
      bestPrompt = score;
      pricing = candidatePricing;
    }
  }
  if (contextLength === undefined && !pricing && !description) return undefined;
  return {
    ...(description ? { description } : {}),
    ...(contextLength !== undefined ? { context_length: contextLength } : {}),
    ...(pricing ? { pricing } : {}),
  };
}

export function applyOpenRouterMetadata(
  row: OpenRouterUsageRow,
  metadata: OpenRouterModelMetadata | undefined,
): OpenRouterUsageRow {
  if (!metadata) return row;
  return {
    ...row,
    ...(metadata.description ? { description: metadata.description } : {}),
    ...(metadata.context_length !== undefined ? { context_length: metadata.context_length } : {}),
    ...(metadata.pricing ? { pricing: metadata.pricing } : {}),
  };
}

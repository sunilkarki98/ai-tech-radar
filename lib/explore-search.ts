import type { DiscoveredTool, RadarItem } from "../types/radar.ts";
import { normalizeMatchText } from "./text-match.mjs";
import { categorySearchText, type CategoryId } from "./categories.ts";

export interface ExploreSearchEntry {
  title: string;
  description: string;
  category: string;
  categories?: CategoryId[];
  tags?: string[];
  tool?: Pick<DiscoveredTool, "categories" | "signals">;
  radarItem?: Pick<
    RadarItem,
    "category" | "categories" | "language" | "topics" | "tags" | "agent_type" | "agent_types"
  >;
}

interface SearchField {
  weight: number;
  tokens: string[];
}

interface CompiledSearchFields {
  fields: SearchField[];
}

type TokenMatch = "exact" | "prefix";

const COMPILED_FIELDS = new WeakMap<ExploreSearchEntry, CompiledSearchFields>();

function addField(
  fields: SearchField[],
  values: Array<string | null | undefined>,
  weight: number,
) {
  const normalized = normalizeMatchText(
    values.filter((value): value is string => typeof value === "string").join(" "),
  );
  if (!normalized) return;
  fields.push({ weight, tokens: normalized.split(" ") });
}

function compileSearchFields(entry: ExploreSearchEntry): CompiledSearchFields {
  const cached = COMPILED_FIELDS.get(entry);
  if (cached) return cached;

  const fields: SearchField[] = [];
  addField(fields, [entry.title], 12);
  // Visitor categories + synonyms ("copywriting" → Writing & marketing).
  // Internal collector lanes / old app categories are not indexed: they
  // made breadcrumb searches return the wrong set.
  addField(
    fields,
    [entry.category, entry.categories ? categorySearchText(entry.categories) : null],
    6,
  );
  addField(
    fields,
    [
      ...(entry.tags ?? []),
      ...(entry.tool?.signals?.topics ?? []),
      entry.radarItem?.language,
      entry.radarItem?.agent_type,
      ...(entry.radarItem?.agent_types ?? []),
      ...(entry.radarItem?.topics ?? []),
      ...(entry.radarItem?.tags ?? []),
    ],
    5,
  );
  addField(fields, [entry.description], 3);

  const compiled = { fields };
  COMPILED_FIELDS.set(entry, compiled);
  return compiled;
}

function tokenizeQuery(query: string): string[] {
  const normalized = normalizeMatchText(query);
  if (!normalized) return [];
  return [...new Set(normalized.split(" "))];
}

function matchToken(queryToken: string, fieldToken: string): TokenMatch | null {
  if (fieldToken === queryToken) return "exact";
  // Prefix matching helps partial queries ("video" -> "videos") without letting
  // very short queries like "ai" match unrelated words such as "air" or "aisle".
  if (queryToken.length >= 3 && fieldToken.startsWith(queryToken)) return "prefix";
  return null;
}

function scoreTokenInField(queryToken: string, field: SearchField): number {
  let best = 0;
  for (const fieldToken of field.tokens) {
    const match = matchToken(queryToken, fieldToken);
    if (match === "exact") return field.weight;
    if (match === "prefix") best = Math.max(best, field.weight * 0.55);
  }
  return best;
}

function fieldContainsPhrase(field: SearchField, queryTokens: string[]): boolean {
  if (queryTokens.length < 2 || queryTokens.length > field.tokens.length) return false;
  const lastStart = field.tokens.length - queryTokens.length;
  for (let start = 0; start <= lastStart; start += 1) {
    let matches = true;
    for (let offset = 0; offset < queryTokens.length; offset += 1) {
      if (!matchToken(queryTokens[offset], field.tokens[start + offset])) {
        matches = false;
        break;
      }
    }
    if (matches) return true;
  }
  return false;
}

/**
 * Tokenized AND search across title, category, tags/topics, and description,
 * with exact-token and prefix matching and a relevance score for sorting.
 * Empty/punctuation-only queries match every entry.
 */
export function scoreExploreSearch(entry: ExploreSearchEntry, query: string): number {
  const queryTokens = tokenizeQuery(query);
  if (queryTokens.length === 0) return 1;

  const { fields } = compileSearchFields(entry);
  let score = 0;
  for (const queryToken of queryTokens) {
    let best = 0;
    for (const field of fields) {
      best = Math.max(best, scoreTokenInField(queryToken, field));
    }
    if (best === 0) return 0;
    score += best;
  }

  let phraseWeight = 0;
  for (const field of fields) {
    if (fieldContainsPhrase(field, queryTokens)) {
      phraseWeight = Math.max(phraseWeight, field.weight);
    }
  }
  return score + phraseWeight * 1.5;
}

export function matchesExploreSearch(entry: ExploreSearchEntry, query: string): boolean {
  return scoreExploreSearch(entry, query) > 0;
}

/**
 * Orders matching entries by relevance while preserving catalog order for
 * equally scored entries (or when there is no effective query).
 */
export function sortExploreEntriesByRelevance<T extends ExploreSearchEntry>(
  entries: readonly T[],
  query: string,
): T[] {
  if (tokenizeQuery(query).length === 0) return [...entries];
  return entries
    .map((entry, index) => ({
      entry,
      index,
      score: scoreExploreSearch(entry, query),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((item) => item.entry);
}

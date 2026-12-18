const KEYWORD_PATTERN_CACHE = new Map();

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Lowercase, strip accents, and collapse punctuation to single spaces. */
export function normalizeMatchText(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function buildLastTokenPattern(token, allowSuffix) {
  const escaped = escapeRegExp(token);

  if (!allowSuffix) {
    return `${escaped}(?:s)?`;
  }

  if (token.endsWith("e") && token.length > 2) {
    const stem = escapeRegExp(token.slice(0, -1));
    return `${stem}(?:e|es|ed|d|ing|ion|ions|er|ers|or|ors|ly)?`;
  }

  return `${escaped}(?:s|es|ed|d|ing|e|er|ers|or|ors|ly)?`;
}

/**
 * Compile a keyword into a boundary-aware matcher. Short single-word
 * keywords ("ui", "cli", "rag", ...) only match whole words (plus plurals);
 * longer words tolerate common suffixes so "animate" matches "animated"
 * without matching arbitrary substrings like "build" for "ui".
 */
export function compileKeywordPattern(keyword) {
  const cacheKey = String(keyword ?? "");
  if (KEYWORD_PATTERN_CACHE.has(cacheKey)) {
    return KEYWORD_PATTERN_CACHE.get(cacheKey);
  }

  const tokens = normalizeMatchText(cacheKey).split(" ").filter(Boolean);
  if (tokens.length === 0) {
    KEYWORD_PATTERN_CACHE.set(cacheKey, null);
    return null;
  }

  const lastToken = tokens[tokens.length - 1];
  const singleShortToken = tokens.length === 1 && lastToken.length <= 3;
  const lastPattern = buildLastTokenPattern(lastToken, !singleShortToken);
  const prefixPatterns = tokens.slice(0, -1).map(escapeRegExp);
  const source = `(?<![\\p{L}\\p{N}])${[...prefixPatterns, lastPattern].join("\\s+")}(?![\\p{L}\\p{N}])`;
  const pattern = new RegExp(source, "u");
  KEYWORD_PATTERN_CACHE.set(cacheKey, pattern);
  return pattern;
}

export function compileKeywordPatterns(keywords) {
  const seenSources = new Set();
  const patterns = [];

  for (const keyword of keywords ?? []) {
    const pattern = compileKeywordPattern(keyword);
    if (pattern && !seenSources.has(pattern.source)) {
      seenSources.add(pattern.source);
      patterns.push(pattern);
    }
  }

  return patterns;
}

/** Match precompiled keyword patterns against already-normalized text. */
export function matchesAnyKeyword(normalizedText, patterns) {
  return patterns.some((pattern) => pattern.test(normalizedText));
}

/** Convenience helper for one-off matching against a keyword list. */
export function matchesKeywordList(value, keywords) {
  return matchesAnyKeyword(normalizeMatchText(value), compileKeywordPatterns(keywords));
}

export interface DuplicateGroup {
  id: string;
  repositories: string[];
  reason: string;
}

export interface DuplicateCandidateItem {
  title?: string;
  full_name?: string;
  description?: string;
  duplicate_review?: {
    group: string;
    reason: string;
    related_repositories: string[];
  };
}

const LANGUAGE_LABELS = new Set([
  "english", "简体中文", "繁體中文", "繁体中文", "日本語", "한국어",
  "türkçe", "русский", "tiếng việt", "deutsch", "español",
  "français", "українська", "polski", "português", "فارسی",
  "العربية", "bahasa indonesia", "italiano", "ελληνικά", "മലയാളം",
  "română", "romana", "български",
]);

const COMMUNITY_MARKERS = [
  "join the ",
  "discord",
  "follow on x",
  "follow ",
  "show and tell",
  "q&a",
  "releases",
  "showcases",
];

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ");
}

export function clean(value: unknown, limit = 260): string {
  const withoutTags = decodeBasicEntities(String(value ?? "").replace(/<[^>]+>/g, " "));
  const collapsed = withoutTags.replace(/\s+/g, " ").trim();
  return collapsed.length > limit ? `${collapsed.slice(0, limit)}…` : collapsed;
}

export function parseDatetime(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Date.parse(value.trim());
  return Number.isNaN(parsed) ? null : new Date(parsed);
}

export function safeInt(value: unknown, fallback = 0): number {
  if (typeof value === "boolean" || value === null || value === undefined || value === "") {
    return fallback;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.trunc(num));
}

function stripTrailingCommunityNavigation(text: string): string {
  const sentences = text
    .split(/(?<=[.!?。！？])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (sentences.length <= 1) return text;

  const kept: string[] = [];
  for (const sentence of sentences) {
    const lowered = sentence.toLowerCase();
    if (
      kept.length > 0 &&
      (sentence.includes(" · ") || COMMUNITY_MARKERS.some((marker) => lowered.includes(marker)))
    ) {
      break;
    }
    kept.push(sentence);
  }
  return kept.length > 0 ? kept.join(" ") : text;
}

function isNavigationOrLanguageLine(line: string): boolean {
  if (!line) return true;
  if (/^\[!?\[[^\]]*\]\([^)]*\)\]\([^)]*\)$/.test(line)) return true;

  const linkCount = (line.match(/\[[^\]]+\]\([^)]*\)/g) ?? []).length;
  const hasSentence = /[.!?。！？]/.test(line);
  if (linkCount >= 2 && !hasSentence) return true;

  const parts = line
    .split(/\s*[·|]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length >= 7 && !hasSentence && parts.every((part) => part.length <= 30)) {
    return true;
  }

  let matchedLanguageLabels = 0;
  for (const part of parts) {
    if (LANGUAGE_LABELS.has(part.toLowerCase())) {
      matchedLanguageLabels += 1;
    }
  }
  if (matchedLanguageLabels >= 2) return true;

  const lowered = line.toLowerCase();
  if (line.includes(" · ") && COMMUNITY_MARKERS.some((marker) => lowered.includes(marker))) {
    return true;
  }
  if (
    /^(see a feature you like|want to build something similar|ask your agent to)/i.test(line)
  ) {
    return true;
  }
  return false;
}

function cleanMarkdownParagraph(text: string): string {
  let out = text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/[*_~>#]+/g, " ");
  out = clean(out, 600);
  out = stripTrailingCommunityNavigation(out);
  return clean(out, 600);
}

function compactProjectSummary(text: string, limit = 280): string {
  if (text.length <= limit) return text;

  const sentences = text
    .split(/(?<=[.!?。！？])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  let selected = "";
  for (const sentence of sentences) {
    const candidate = selected ? `${selected} ${sentence}` : sentence;
    if (candidate.length <= limit) {
      selected = candidate;
    } else {
      break;
    }
  }
  if (selected.length >= 55) return selected;

  const truncated = text.slice(0, limit - 1).trimEnd();
  const wordSafe = truncated.includes(" ")
    ? truncated.slice(0, truncated.lastIndexOf(" ")).trimEnd()
    : truncated;
  return `${wordSafe || truncated}…`;
}

/** Extract a concise maintainer-written overview from the opening of a README. */
export function extractReadmeSummary(markdown: string, limit = 280): string | null {
  if (!markdown || !markdown.trim()) return null;

  const paragraphs: string[] = [];
  let current: string[] = [];
  let inCodeFence = false;

  for (const rawLine of markdown.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (line.startsWith("```") || line.startsWith("~~~")) {
      inCodeFence = !inCodeFence;
      if (current.length > 0) {
        paragraphs.push(current.join(" "));
        current = [];
      }
      continue;
    }
    if (inCodeFence) continue;
    if (!line || line.startsWith("#") || line.startsWith("<")) {
      if (current.length > 0) {
        paragraphs.push(current.join(" "));
        current = [];
      }
      continue;
    }
    if (isNavigationOrLanguageLine(line)) continue;
    if (/^[-*_]{3,}$/.test(line) || /^[-*+]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      continue;
    }
    current.push(line);
  }
  if (current.length > 0) paragraphs.push(current.join(" "));

  for (const paragraph of paragraphs) {
    const candidate = cleanMarkdownParagraph(paragraph);
    if (
      /^(new since|what'?s new|changelog|release notes|table of contents|contents|quick links|navigation|features|installation|getting started|see a feature you like|understand how it works|click here|read more)\b/i.test(
        candidate,
      )
    ) {
      continue;
    }
    if (isNavigationOrLanguageLine(candidate)) continue;
    if (candidate.length < 55) continue;
    const lowered = candidate.toLowerCase();
    if (lowered === "welcome to the project" || lowered === "coming soon" || lowered === "work in progress") {
      continue;
    }
    const summary = compactProjectSummary(candidate, limit);
    if (summary) return summary;
  }
  return null;
}

function stripYamlFrontmatter(markdown: string): { body: string; frontmatter: string } {
  const normalized = markdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const match = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(normalized);
  if (!match) return { body: normalized, frontmatter: "" };
  return {
    body: normalized.slice(match[0].length),
    frontmatter: match[1],
  };
}

function frontmatterProse(frontmatter: string): string | null {
  const match = /^(?:short_)?description:\s*(.+)$/im.exec(frontmatter);
  if (!match) return null;
  const value = match[1].trim().replace(/^['"]|['"]$/g, "");
  return value.length >= 30 ? value : null;
}

function markdownProseToText(value: string): string {
  return value
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<https?:\/\/[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/https?:\/\/[^\s"'<>]+/gi, " ")
    .replace(/(\*\*|__)([^*_]+)\1/g, "$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[*~]+/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const HF_METADATA_LINE_RE = /^(?:model\s+(?:name|type|size|version)|paper(?:\s+url)?|arxiv|repository|repo(?:sitory)?\s+url|project\s+page|github|code|license|authors?|organization|links?|blog|demo|website|hugging\s*face|base\s+model)\s*[:：]/i;
const HF_NON_DESCRIPTIVE_HEADING_RE = /^(?:citation|cite|acknowledg|license|installation|install|usage|quick\s*start|requirements|setup|training|evaluation|benchmark|limitations?|ethic|safety|contact|changelog|release(?:s| notes)?|references?|appendix|troubleshoot)\b/i;
const HF_BOILERPLATE_RE = /^(?:for more details|more details|for more information|for details|please refer|refer to|see (?:our|the) (?:docs|documentation|github)|check out|update\b|note:|test the whole generation|coming soon|welcome to|table of contents|quick links|navigation)\b/i;

/**
 * Extract a concise model-card summary from a Hugging Face README. Unlike
 * repository READMEs, model cards start with YAML frontmatter and often open
 * with badge blocks, metadata tables, and bold label lines before prose.
 */
export function extractHuggingFaceModelDescription(markdown: string, limit = 360): string | null {
  if (!markdown || !markdown.trim()) return null;
  const { body, frontmatter } = stripYamlFrontmatter(markdown);
  const frontmatterSummary = frontmatterProse(frontmatter);
  if (frontmatterSummary) {
    return compactProjectSummary(clean(frontmatterSummary, 900), limit);
  }

  const withoutFences = body.replace(/^([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\2[^\n]*(?:\n|$)/gm, "\n");
  const paragraphs: Array<{ text: string; heading: string }> = [];
  let heading = "";
  let current: string[] = [];
  let inHtmlComment = false;

  const flush = () => {
    if (current.length > 0) {
      paragraphs.push({ text: current.join(" "), heading });
      current = [];
    }
  };

  for (const rawLine of withoutFences.split("\n")) {
    let line = rawLine.trim();
    if (inHtmlComment) {
      if (line.includes("-->")) {
        line = line.slice(line.indexOf("-->") + 3).trim();
        inHtmlComment = false;
      } else {
        continue;
      }
    }
    while (line.includes("<!--")) {
      const start = line.indexOf("<!--");
      const end = line.indexOf("-->", start + 4);
      if (end === -1) {
        line = line.slice(0, start).trim();
        inHtmlComment = true;
        break;
      }
      line = `${line.slice(0, start)} ${line.slice(end + 3)}`.trim();
    }
    if (!line) {
      flush();
      continue;
    }
    const headingMatch = /^#{1,6}\s+(.+?)\s*#*$/.exec(line);
    if (headingMatch) {
      flush();
      heading = markdownProseToText(headingMatch[1]).toLowerCase();
      continue;
    }
    if (/^\|.*\|$/.test(line) || /^\$\$/.test(line) || /^[-*_]{3,}$/.test(line)) {
      flush();
      continue;
    }
    if (/^[-*+]\s+/.test(line) || /^\d+\.\s+/.test(line) || /^>/.test(line)) {
      flush();
      continue;
    }
    const labelLine = markdownProseToText(line);
    if (!labelLine) continue;
    if (HF_METADATA_LINE_RE.test(labelLine.replace(/^[*_\s]+/, ""))) {
      flush();
      continue;
    }
    if (/^\[!\[|^!\[/.test(line)) {
      flush();
      continue;
    }
    const linkCount = (line.match(/\]\([^)]*\)/g) ?? []).length;
    if (linkCount >= 3 && !/[.!?。！？]/.test(labelLine)) {
      flush();
      continue;
    }
    current.push(line);
  }
  flush();

  let fallback: string | null = null;
  for (const paragraph of paragraphs) {
    if (paragraph.heading && HF_NON_DESCRIPTIVE_HEADING_RE.test(paragraph.heading)) continue;
    let candidate = clean(markdownProseToText(paragraph.text), 900);
    if (!candidate || candidate.length < 32) continue;
    if (HF_BOILERPLATE_RE.test(candidate)) continue;
    if (candidate.split(/\s+/).length < 5) continue;
    if (!/[.!?。！？:;]/.test(candidate)) continue;
    candidate = candidate.replace(/^[-*+•]\s*/, "").trim();
    if (!candidate) continue;
    if (/^[a-z]/.test(candidate)) {
      fallback ??= `${candidate[0].toUpperCase()}${candidate.slice(1)}`;
      continue;
    }
    if (/[:;]$/.test(candidate)) {
      candidate = `${candidate.replace(/[:;]+$/, "")}.`;
    }
    const summary = compactProjectSummary(candidate, limit);
    if (summary) return summary;
    fallback ??= candidate;
  }
  return fallback ? compactProjectSummary(fallback, limit) : null;
}

function normalizeDuplicateText(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Longest matching contiguous block similarity (Ratcliff-Obershelp style) in [0, 1]. */
export function sequenceSimilarity(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  if (a === b) return 1;

  function matchingLength(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
    let bestLen = 0;
    let bestA = aStart;
    let bestB = bStart;
    const prev = new Int32Array(bEnd - bStart + 1);
    let curr = new Int32Array(bEnd - bStart + 1);

    for (let i = aStart; i < aEnd; i += 1) {
      curr.fill(0);
      for (let j = bStart; j < bEnd; j += 1) {
        if (a[i] === b[j]) {
          const len = prev[j - bStart] + 1;
          curr[j - bStart + 1] = len;
          if (len > bestLen) {
            bestLen = len;
            bestA = i - len + 1;
            bestB = j - len + 1;
          }
        }
      }
      prev.set(curr);
      curr = new Int32Array(bEnd - bStart + 1);
    }

    if (bestLen === 0) return 0;
    return (
      bestLen +
      matchingLength(aStart, bestA, bStart, bestB) +
      matchingLength(bestA + bestLen, aEnd, bestB + bestLen, bEnd)
    );
  }

  const matched = matchingLength(0, a.length, 0, b.length);
  return (2 * matched) / (a.length + b.length);
}

/** Flag near-identical listings for human review without hiding any projects or forks. */
export function findDuplicateGroups<T extends DuplicateCandidateItem>(items: T[]): DuplicateGroup[] {
  const candidates: Array<{ item: T; slug: string; description: string }> = [];
  for (const item of items) {
    const title = String(item.title ?? item.full_name ?? "");
    const slug = title.split("/").pop() ?? "";
    const description = normalizeDuplicateText(item.description);
    if (description.length < 65 || description.split(" ").length < 8) continue;
    candidates.push({ item, slug: normalizeDuplicateText(slug), description });
  }

  const groups: DuplicateGroup[] = [];
  const assigned = new Set<number>();

  for (let i = 0; i < candidates.length; i += 1) {
    if (assigned.has(i)) continue;
    const base = candidates[i];
    const cluster = [base];
    for (let j = i + 1; j < candidates.length; j += 1) {
      if (assigned.has(j)) continue;
      const other = candidates[j];
      const slugSim = sequenceSimilarity(base.slug, other.slug);
      const descSim = sequenceSimilarity(base.description, other.description);
      if (slugSim >= 0.88 && (base.description === other.description || descSim >= 0.96)) {
        cluster.push(other);
        assigned.add(j);
      }
    }

    if (cluster.length < 2) continue;
    assigned.add(i);
    const names = cluster.map((entry) => String(entry.item.title ?? "")).sort();
    const groupId = `possible-duplicate-${groups.length + 1}`;
    const reason =
      "Repository names and maintainer descriptions are unusually similar. This is a review signal, not proof of copying.";
    for (const entry of cluster) {
      const currentName = String(entry.item.title ?? "");
      entry.item.duplicate_review = {
        group: groupId,
        reason,
        related_repositories: names.filter((name) => name !== currentName),
      };
    }
    groups.push({ id: groupId, repositories: names, reason });
  }

  return groups;
}

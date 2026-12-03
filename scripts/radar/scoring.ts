import { clean, parseDatetime, safeInt } from "../shared/text.ts";

export interface AudienceEvidence {
  developers: string[];
  founders: string[];
  creators: string[];
}

export interface ScoreBreakdown {
  activity: number;
  adoption: number;
  fork_activity: number;
  completeness: number;
  penalty: number;
  spam_penalty?: number;
}

export interface RepoEvidenceInput {
  full_name?: string;
  title?: string;
  url?: string;
  description?: string | null;
  readme_summary?: string | null;
  language?: string | null;
  license?: string | { spdx_id?: string | null; name?: string | null } | null;
  topics?: unknown;
  stars?: unknown;
  stargazers_count?: unknown;
  forks?: unknown;
  forks_count?: unknown;
  likes?: unknown;
  points?: unknown;
  pushed_at?: string | null;
  updated?: string | null;
  published_at?: string | null;
  archived?: boolean;
  disabled?: boolean;
  security_ecosystem?: boolean;
  open_issues_count?: unknown;
  homepage?: string | null;
  discussion_url?: string | null;
  latest_release_tag?: string | null;
  latest_release_published_at?: string | null;
  latest_release_age_days?: number | null;
  latest_release_url?: string | null;
  release_lookup_status?: string | null;
}

export const AI_RELEVANCE_CAPABILITIES = [
  "agent",
  "llm",
  "large language model",
  "inference",
  "fine-tun",
  "model training",
  "machine learning",
  "deep learning",
  "neural network",
  "transformer",
  "embedding",
  "vector search",
  "retrieval augmented",
  "rag",
  "prompt",
  "tokenizer",
  "computer vision",
  "image generation",
  "text generation",
  "speech recognition",
  "text to speech",
  "multimodal",
  "model evaluation",
  "benchmark",
  "dataset",
  "gpu",
  "cuda",
  "mcp",
  "generative ai",
  "ai assistant",
  "ai-powered",
  "ai powered",
] as const;

const EXCLUSION_PATTERNS: Array<[RegExp, string]> = [
  [
    /\b(internships?|job boards?|job listings?|job openings?|career opportunities|vacancies)\b/,
    "Employment or internship listing; not a software discovery.",
  ],
  [
    /\b(new grad|entry[- ]level|graduate)\b.{0,70}\b(jobs?|roles?|hiring)\b/,
    "Recruitment or job-collection content; not a software discovery.",
  ],
  [
    /\b(jobs?|hiring|recruitment)\b.{0,70}\b(list|board|openings?|vacancies|roles)\b/,
    "Recruitment or job-collection content; not a software discovery.",
  ],
  [
    /\b(resume templates?|cv templates?|wallpapers?|desktop themes?)\b/,
    "Template, wallpaper, or theme content; not an AI software project.",
  ],
  [
    /\b(awesome list|curated list|list of (ai|machine learning|llm|agent) tools|directory of (ai|machine learning|llm) tools)\b/,
    "Curated list or directory rather than a software project.",
  ],
];

/** Build source-backed evidence prompts for core audiences without claiming demand. */
export function buildAudienceEvidence(item: RepoEvidenceInput): AudienceEvidence {
  const developers: string[] = [];
  if (item.language) developers.push(`Primary language: ${item.language}`);

  const licenseText = typeof item.license === "string" ? item.license : item.license?.spdx_id || item.license?.name;
  if (licenseText) {
    developers.push(`License: ${licenseText}`);
  } else {
    developers.push("License: not listed in the collected data; verify before use");
  }

  const lastUpdated = item.updated || item.published_at;
  if (lastUpdated) developers.push(`Latest activity date: ${lastUpdated}`);
  if (item.archived || item.disabled) {
    developers.push("Repository or demo is marked archived/disabled; inspect before relying on it");
  }
  if (item.security_ecosystem) {
    developers.push("Authorized scope only: test systems you own or have explicit permission to assess.");
  }
  if (item.open_issues_count !== undefined && item.open_issues_count !== null) {
    developers.push(`Open issues and pull requests: ${safeInt(item.open_issues_count)}`);
  }

  if (item.latest_release_tag) {
    const publishedAt = item.latest_release_published_at;
    const releaseDate = typeof publishedAt === "string" ? publishedAt.slice(0, 10) : "publication date not listed";
    const ageNote = typeof item.latest_release_age_days === "number" ? `, ${item.latest_release_age_days} days ago` : "";
    developers.push(`Latest published release: ${item.latest_release_tag} (${releaseDate}${ageNote})`);
  } else if (item.release_lookup_status === "no_published_release") {
    developers.push("No published latest release is listed by GitHub; tags may still exist");
  }

  const founders: string[] = [];
  if (item.stars !== undefined || item.forks !== undefined) {
    founders.push(
      `Community signals: ${safeInt(item.stars).toLocaleString("en-US")} stars and ${safeInt(item.forks).toLocaleString("en-US")} forks`,
    );
  } else if (item.likes !== undefined || item.points !== undefined) {
    founders.push(`Engagement signals: ${safeInt(item.likes ?? item.points).toLocaleString("en-US")}`);
  }

  if (Array.isArray(item.topics) && item.topics.length > 0) {
    founders.push(`Explore adjacent areas: ${item.topics.slice(0, 6).join(", ")}`);
  }
  if (item.homepage) {
    founders.push("Project homepage is available; investigate product positioning and alternatives");
  }
  if (item.latest_release_tag) {
    const publishedAt = item.latest_release_published_at;
    const releaseDate = typeof publishedAt === "string" ? publishedAt.slice(0, 10) : "publication date not listed";
    const ageNote = typeof item.latest_release_age_days === "number" ? ` (${item.latest_release_age_days} days ago)` : "";
    founders.push(`Latest recorded release: ${item.latest_release_tag} published ${releaseDate}${ageNote}; inspect what changed`);
  }
  founders.push("Popularity and engagement do not establish customer demand or willingness to pay");

  const creators: string[] = [];
  if (item.readme_summary || item.description) {
    creators.push(`Research starting point: ${clean(item.readme_summary || item.description, 180)}`);
  }
  creators.push(`Primary source: ${String(item.url ?? "")}`);
  if (item.discussion_url) creators.push(`Community discussion: ${item.discussion_url}`);
  if (item.homepage) creators.push(`Project/demo homepage: ${item.homepage}`);
  if (item.latest_release_tag && item.latest_release_url) {
    const publishedAt = item.latest_release_published_at;
    const releaseDate = typeof publishedAt === "string" ? publishedAt.slice(0, 10) : "publication date not listed";
    creators.push(`Latest release to inspect: ${item.latest_release_tag} (${releaseDate}) — ${item.latest_release_url}`);
  }
  if (lastUpdated) creators.push(`Date to verify in coverage: ${lastUpdated}`);
  creators.push("Test the workflow and verify claims before publishing");

  return { developers, founders, creators };
}

/** Return a transparent 0-65 discovery sorting score and its component breakdown. */
export function repoSignalScore(
  item: RepoEvidenceInput,
  now: Date = new Date(),
): { score: number; signals: string[]; breakdown: ScoreBreakdown } {
  const pushed = parseDatetime(item.pushed_at);
  const days = pushed ? Math.max(0, Math.floor((now.getTime() - pushed.getTime()) / 86_400_000)) : 9999;

  const activity =
    days <= 1 ? 25 : days <= 7 ? 20 : days <= 30 ? 14 : days <= 90 ? 8 : days <= 180 ? 3 : 0;

  const stars = safeInt(item.stargazers_count ?? item.stars);
  const forks = safeInt(item.forks_count ?? item.forks);
  const adoption = Math.min(20, Math.round(Math.log10(stars + 1) * 3.2));
  const forkActivity = Math.min(10, Math.round(Math.log10(forks + 1) * 1.5));

  const topics = Array.isArray(item.topics) ? item.topics : [];
  const description = typeof item.description === "string" ? item.description : "";
  const completeness =
    (item.license ? 4 : 0) +
    (topics.length > 0 ? 3 : 0) +
    (description.trim().length >= 40 ? 3 : 0);

  const penalty = item.archived || item.disabled ? 25 : 0;
  const spamPenalty = stars >= 50 && forks === 0 ? 20 : 0;
  const score = Math.max(0, activity + adoption + forkActivity + completeness - penalty - spamPenalty);

  const breakdown: ScoreBreakdown = {
    activity,
    adoption,
    fork_activity: forkActivity,
    completeness,
    penalty,
    ...(spamPenalty > 0 ? { spam_penalty: spamPenalty } : {}),
  };
  const signals = [
    `activity: ${activity}/25`,
    `star adoption: ${adoption}/20`,
    `fork activity: ${forkActivity}/10`,
    `repository completeness: ${completeness}/10`,
  ];
  if (penalty > 0) signals.push("archived/disabled penalty: -25");
  if (spamPenalty > 0) signals.push("zero-fork star anomaly: -20");

  return { score, signals, breakdown };
}

export interface BreakoutScoreInput {
  score?: number | null;
  stars?: number;
  forks?: number;
  latest_release_age_days?: number | null;
  cross_source_signals?: string[];
  score_breakdown?: ScoreBreakdown;
}

export interface BreakoutTrendInput {
  observations?: Array<{ date: string; stars: number | null; forks: number | null }>;
  change_7d?: { stars: { delta: number } | null } | null;
}

/** Rank emerging, release-active, cross-source, and velocity-gaining repos above stale mega-repos. */
export function breakoutRankScore(
  item: BreakoutScoreInput,
  trendEntry?: BreakoutTrendInput | null,
): number {
  const base = typeof item.score === "number" ? item.score : 0;
  const stars = safeInt(item.stars);
  const forks = safeInt(item.forks);
  const adoption = item.score_breakdown?.adoption ?? Math.min(20, Math.round(Math.log10(stars + 1) * 3.2));

  const legacyDampening = stars > 25_000 ? Math.max(0, Math.round((adoption - 12) * 1.5)) : 0;
  const emergingBoost = stars > 0 && stars <= 5_000 && forks >= 1 ? 10 : 0;
  const releaseBoost =
    typeof item.latest_release_age_days === "number" && item.latest_release_age_days <= 14 ? 8 : 0;
  const crossSourceBoost = Math.min(20, (item.cross_source_signals?.length ?? 0) * 10);

  let starDelta = trendEntry?.change_7d?.stars?.delta ?? null;
  if (starDelta === null && Array.isArray(trendEntry?.observations) && trendEntry.observations.length >= 2) {
    const validStars = trendEntry.observations.map((obs) => obs.stars).filter((v): v is number => typeof v === "number");
    if (validStars.length >= 2) {
      starDelta = validStars[validStars.length - 1] - validStars[0];
    }
  }
  const velocityBoost =
    typeof starDelta === "number" && starDelta > 0 ? Math.min(15, Math.round(Math.log10(starDelta + 1) * 5)) : 0;

  return Math.max(0, base - legacyDampening + emergingBoost + releaseBoost + crossSourceBoost + velocityBoost);
}

export function aiRepoRelevanceDecision(item: RepoEvidenceInput): {
  relevant: boolean;
  evidence: string[];
  reason: string | null;
} {
  const title = String(item.full_name ?? item.title ?? "");
  const description = String(item.description ?? "");
  const topics = Array.isArray(item.topics) ? item.topics.map((topic) => String(topic)) : [];
  const text = `${title} ${description} ${topics.join(" ")}`.toLowerCase();

  const matched = AI_RELEVANCE_CAPABILITIES.filter((term) => text.includes(term));
  if (matched.length === 0) {
    return {
      relevant: false,
      evidence: [],
      reason: "No concrete AI capability found in repository name, description, or topics.",
    };
  }

  for (const [pattern, reason] of EXCLUSION_PATTERNS) {
    if (pattern.test(text)) {
      return { relevant: false, evidence: [], reason };
    }
  }
  return { relevant: true, evidence: matched.slice(0, 5), reason: null };
}

export function aiRepoRelevance(item: RepoEvidenceInput): [boolean, string[]] {
  const decision = aiRepoRelevanceDecision(item);
  return [decision.relevant, decision.evidence];
}

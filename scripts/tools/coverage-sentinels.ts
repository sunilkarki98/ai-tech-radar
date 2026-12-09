export type CoverageSourceHealth = "available" | "partial" | "unavailable";

export type ToolCoverageStatus =
  | "discovered"
  | "category_mismatch"
  | "candidate_not_published"
  | "candidate_not_selected"
  | "repository_seen_not_catalogued"
  | "not_seen"
  | "indeterminate";

export interface ToolCoverageSentinel {
  id: string;
  name: string;
  aliases: readonly string[];
  canonicalDomain: string;
  githubRepository: string;
  expectedCategory: string;
  expectedSources: readonly ("github" | "hacker_news" | "huggingface" | "product_hunt")[];
}

export interface ToolCoverageRecord {
  name?: unknown;
  url?: unknown;
  source_url?: unknown;
  source_urls?: unknown;
  repository_name?: unknown;
  repository_names?: unknown;
  discovery_sources?: unknown;
  categories?: unknown;
}

export interface ToolCoverageResult {
  id: string;
  name: string;
  expected_category: string;
  status: ToolCoverageStatus;
  source_health: CoverageSourceHealth;
  matched_at: "catalog" | "selected_candidate" | "candidate_pool" | "repository_observation" | null;
  reason: string;
}

export interface ToolCoverageAudit {
  schema_version: 1;
  generated_at: string;
  total: number;
  counts: Record<ToolCoverageStatus, number>;
  items: ToolCoverageResult[];
}

export const TOOL_COVERAGE_SENTINELS: readonly ToolCoverageSentinel[] = [
  {
    id: "omniroute",
    name: "OmniRoute",
    aliases: ["Omni Route", "cheaper-inference/OmniRoute"],
    canonicalDomain: "omniroute.online",
    githubRepository: "cheaper-inference/OmniRoute",
    expectedCategory: "Model APIs & inference",
    expectedSources: ["github"],
  },
  {
    id: "agent-reach",
    name: "Agent Reach",
    aliases: ["AgentReach", "Panniantong/Agent-Reach"],
    canonicalDomain: "agentreach.net",
    githubRepository: "Panniantong/Agent-Reach",
    expectedCategory: "Agent tools & integrations",
    expectedSources: ["github"],
  },
  {
    id: "fal-ai",
    name: "fal.ai",
    aliases: ["fal ai", "fal-ai/fal"],
    canonicalDomain: "fal.ai",
    githubRepository: "fal-ai/fal",
    expectedCategory: "Generative media",
    expectedSources: ["github"],
  },
  {
    id: "hermes-agent",
    name: "Hermes Agent",
    aliases: ["HermesAgent", "hermes-agent", "NousResearch/hermes-agent"],
    canonicalDomain: "hermesagent.com",
    githubRepository: "NousResearch/hermes-agent",
    expectedCategory: "Agent tools & integrations",
    expectedSources: ["github"],
  },
  {
    id: "n8n",
    name: "n8n",
    aliases: ["n8n.io", "n8n-io/n8n"],
    canonicalDomain: "n8n.io",
    githubRepository: "n8n-io/n8n",
    expectedCategory: "Automation & integrations",
    expectedSources: ["github"],
  },
] as const;

const COVERAGE_STATUSES: readonly ToolCoverageStatus[] = [
  "discovered",
  "category_mismatch",
  "candidate_not_published",
  "candidate_not_selected",
  "repository_seen_not_catalogued",
  "not_seen",
  "indeterminate",
];

function normalizeName(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeRepository(value: string): string | null {
  const normalized = value.trim().replace(/^https?:\/\/(?:www\.)?github\.com\//i, "");
  const match = normalized.match(/^([^/?#]+)\/([^/?#]+?)(?:\.git)?(?:[/?#].*)?$/i);
  return match ? `${match[1].toLowerCase()}/${match[2].toLowerCase()}` : null;
}

function getHost(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function collectStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string");
}

function getRecordStrings(record: ToolCoverageRecord, key: "name" | "url" | "source_url" | "source_urls" | "repository_name" | "repository_names"): string[] {
  return collectStrings(record[key]);
}

function getSourceUrls(record: ToolCoverageRecord): string[] {
  if (!Array.isArray(record.discovery_sources)) return [];
  return record.discovery_sources.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const url = (entry as { url?: unknown }).url;
    return typeof url === "string" ? [url] : [];
  });
}

export function matchesToolCoverageSentinel(
  sentinel: ToolCoverageSentinel,
  record: ToolCoverageRecord,
): boolean {
  const acceptedNames = new Set([sentinel.name, ...sentinel.aliases].map(normalizeName));
  const names = getRecordStrings(record, "name");
  if (names.some((name) => acceptedNames.has(normalizeName(name)))) return true;

  const repositories = [
    ...getRecordStrings(record, "repository_name"),
    ...getRecordStrings(record, "repository_names"),
    ...getRecordStrings(record, "source_url"),
    ...getRecordStrings(record, "source_urls"),
    ...getSourceUrls(record),
  ];
  if (repositories.some((value) => normalizeRepository(value) === sentinel.githubRepository.toLowerCase())) {
    return true;
  }

  const urls = [
    ...getRecordStrings(record, "url"),
    ...getRecordStrings(record, "source_url"),
    ...getRecordStrings(record, "source_urls"),
    ...getSourceUrls(record),
  ];
  return urls.some((url) => getHost(url) === sentinel.canonicalDomain);
}

function publishedCategoryMatches(record: ToolCoverageRecord, expectedCategory: string): boolean {
  return Array.isArray(record.categories)
    && record.categories.some((category) => category === expectedCategory);
}

function sourceHealthFor(
  sentinel: ToolCoverageSentinel,
  sourceHealth: Partial<Record<ToolCoverageSentinel["expectedSources"][number], CoverageSourceHealth>>,
): CoverageSourceHealth {
  const states = sentinel.expectedSources.map((source) => sourceHealth[source] ?? "unavailable");
  if (states.every((state) => state === "unavailable")) return "unavailable";
  if (states.some((state) => state !== "available")) return "partial";
  return "available";
}

export function auditToolCoverage(options: {
  generatedAt: string;
  sourceHealth: Partial<Record<ToolCoverageSentinel["expectedSources"][number], CoverageSourceHealth>>;
  observedGithubRepositories?: readonly string[];
  candidatePool: readonly ToolCoverageRecord[];
  selectedCandidates: readonly ToolCoverageRecord[];
  publishedItems: readonly ToolCoverageRecord[];
  sentinels?: readonly ToolCoverageSentinel[];
}): ToolCoverageAudit {
  const sentinels = options.sentinels ?? TOOL_COVERAGE_SENTINELS;
  const observedRepositories = new Set(
    (options.observedGithubRepositories ?? [])
      .map(normalizeRepository)
      .filter((value): value is string => Boolean(value)),
  );

  const items = sentinels.map((sentinel): ToolCoverageResult => {
    const sourceHealth = sourceHealthFor(sentinel, options.sourceHealth);
    const published = options.publishedItems.find((item) => matchesToolCoverageSentinel(sentinel, item));

    if (published) {
      const categoryMatches = publishedCategoryMatches(published, sentinel.expectedCategory);
      return {
        id: sentinel.id,
        name: sentinel.name,
        expected_category: sentinel.expectedCategory,
        status: categoryMatches ? "discovered" : "category_mismatch",
        source_health: sourceHealth,
        matched_at: "catalog",
        reason: categoryMatches
          ? "Found in the published catalog with the expected category."
          : `Found in the published catalog, but expected category "${sentinel.expectedCategory}" was not assigned.`,
      };
    }

    if (options.selectedCandidates.some((item) => matchesToolCoverageSentinel(sentinel, item))) {
      return {
        id: sentinel.id,
        name: sentinel.name,
        expected_category: sentinel.expectedCategory,
        status: "candidate_not_published",
        source_health: sourceHealth,
        matched_at: "selected_candidate",
        reason: "A selected source candidate did not pass final verification or publication rules.",
      };
    }

    if (options.candidatePool.some((item) => matchesToolCoverageSentinel(sentinel, item))) {
      return {
        id: sentinel.id,
        name: sentinel.name,
        expected_category: sentinel.expectedCategory,
        status: "candidate_not_selected",
        source_health: sourceHealth,
        matched_at: "candidate_pool",
        reason: "A source candidate was collected but fell outside the candidate-selection limit.",
      };
    }

    if (observedRepositories.has(sentinel.githubRepository.toLowerCase())) {
      return {
        id: sentinel.id,
        name: sentinel.name,
        expected_category: sentinel.expectedCategory,
        status: "repository_seen_not_catalogued",
        source_health: sourceHealth,
        matched_at: "repository_observation",
        reason: "GitHub search returned this relevant repository, but it did not provide an eligible standalone product homepage for the tools catalog.",
      };
    }

    const unavailable = sourceHealth === "unavailable";
    return {
      id: sentinel.id,
      name: sentinel.name,
      expected_category: sentinel.expectedCategory,
      status: unavailable ? "indeterminate" : "not_seen",
      source_health: sourceHealth,
      matched_at: null,
      reason: unavailable
        ? "The expected discovery source was unavailable, so absence cannot be confirmed."
        : sourceHealth === "partial"
          ? "No match was seen in the available source results; some expected source queries failed."
          : "No match appeared in this collection run. This is a coverage warning, not a manually inserted catalog entry.",
    };
  });

  const counts = Object.fromEntries(
    COVERAGE_STATUSES.map((status) => [status, items.filter((item) => item.status === status).length]),
  ) as Record<ToolCoverageStatus, number>;

  return {
    schema_version: 1,
    generated_at: options.generatedAt,
    total: items.length,
    counts,
    items,
  };
}

import { parseDatetime } from "../shared/text.ts";

export {
  SECURITY_CATEGORIES,
  isSecurityCategoryRelevant,
} from "../../lib/security-classification.ts";

export interface ClassificationItem {
  title?: string;
  description?: string | null;
  topics?: unknown;
  pushed_at?: string | null;
  archived?: boolean;
  disabled?: boolean;
  maintenance_status?: MaintenanceStatus;
  score?: number | null;
  stars?: number;
  updated?: string | null;
}

export type MaintenanceStatus =
  | "Recently active"
  | "Low recent activity"
  | "Stale (1y+)"
  | "Unknown"
  | "Archived";

export const AGENT_CATEGORIES = [
  "Agent skills",
  "Agent frameworks",
  "Agent tools & integrations",
  "MCP servers & integrations",
  "Agent memory & retrieval",
  "Agent evaluation & observability",
  "Agent security & guardrails",
] as const;

const AGENT_RULES: Record<string, [readonly string[], readonly string[]]> = {
  "Agent skills": [
    ["skill", "skill.md", "skills for", "skill library"],
    ["agent", "llm", "claude", "codex", "copilot", "cursor"],
  ],
  "Agent frameworks": [
    [
      "framework", "orchestrat", "agent runtime", "agent sdk",
      "multi agent", "multi-agent", "harness", "agent engineering platform",
    ],
    ["agent", "llm", "language model"],
  ],
  "Agent tools & integrations": [
    [
      "tool calling", "tool-calling", "function calling", "function-calling",
      "toolkit", "tools for agents", "agent tool", "browser use",
      "browser automation", "computer use", "agent integration", "agent action",
      "search",
    ],
    ["agent", "llm", "language model", "claude", "codex"],
  ],
  "MCP servers & integrations": [
    ["mcp", "model context protocol"],
    ["agent", "llm", "claude", "codex", "cursor"],
  ],
  "Agent memory & retrieval": [
    [
      "agent memory", "memory for agents", "llm memory", "long term memory",
      "long-term memory", "conversation memory", "memory layer",
      "retrieval augmented", "context management",
    ],
    ["agent", "llm", "language model"],
  ],
  "Agent evaluation & observability": [
    ["evaluation", "evals", "benchmark", "observability", "tracing", "monitoring", "reliability testing", "agent testing"],
    ["agent", "llm", "language model", "genai", " ai "],
  ],
  "Agent security & guardrails": [
    [
      "guardrail", "prompt injection", "jailbreak", "llm security",
      "ai security", "agent security", "red team", "red-team",
      "ai firewall", "llm firewall", "agent sandbox", "agent isolation",
    ],
    ["agent", "llm", "language model", "genai", "mcp", "ai "],
  ],
};

const MEMORY_SECURITY_EXCLUSIONS = [
  "security testing", "security scanner", "penetration test", "pentest",
  "authorization", "access control", "tenant isolation", "cross tenant",
  "idor", "bola", "vulnerability", "guardrail", "firewall",
];

function normalizeTitleDescription(item: ClassificationItem): { title: string; description: string; primary: string } {
  const title = String(item.title ?? "").toLowerCase().replace(/[-_]/g, " ");
  const description = String(item.description ?? "").toLowerCase();
  return { title, description, primary: `${title} ${description}` };
}

export function isAgentCategoryRelevant(item: ClassificationItem, category: string): boolean {
  const rule = AGENT_RULES[category];
  if (!rule) return false;

  const { title, description, primary } = normalizeTitleDescription(item);
  const topics = Array.isArray(item.topics)
    ? item.topics.map((topic) => String(topic).toLowerCase().replace(/-/g, " ")).join(" ")
    : "";

  const [required, context] = rule;
  const hasPurpose = required.some((term) => primary.includes(term));
  let hasContext = context.some((term) => primary.includes(term));

  if (category === "Agent skills") {
    hasContext = hasContext || context.some((term) => topics.includes(term));
  }
  if (category === "MCP servers & integrations") {
    const hasMcpIdentity = title.includes("mcp") || description.includes("model context protocol");
    const describesServer = description.includes("server") || description.includes("protocol");
    return hasMcpIdentity && (describesServer || title.includes("mcp"));
  }
  if (category === "Agent memory & retrieval") {
    return hasPurpose && hasContext && !MEMORY_SECURITY_EXCLUSIONS.some((term) => primary.includes(term));
  }
  return hasPurpose && hasContext;
}

export function securityMaintenance(
  item: ClassificationItem,
  now: Date = new Date(),
): [MaintenanceStatus, number | null] {
  if (item.archived || item.disabled) return ["Archived", null];
  const pushed = parseDatetime(item.pushed_at);
  if (!pushed) return ["Unknown", null];
  const days = Math.max(0, Math.floor((now.getTime() - pushed.getTime()) / 86_400_000));
  if (days <= 90) return ["Recently active", days];
  if (days <= 365) return ["Low recent activity", days];
  return ["Stale (1y+)", days];
}

const MAINTENANCE_RANKS: Record<MaintenanceStatus, number> = {
  "Recently active": 0,
  "Low recent activity": 1,
  "Stale (1y+)": 2,
  Unknown: 3,
  Archived: 4,
};

export function securityMaintenanceRank(item: ClassificationItem): number {
  return MAINTENANCE_RANKS[item.maintenance_status ?? "Unknown"] ?? 3;
}

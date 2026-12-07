import { parseDatetime } from "../shared/text.ts";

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

export const SECURITY_CATEGORIES = [
  "Recon & OSINT",
  "Practice labs & sandboxes",
  "Password & authentication auditing",
  "Web & API security",
  "Penetration testing frameworks",
  "Network discovery & analysis",
  "Wireless & device security",
  "Cloud & container security",
  "Code & dependency security",
  "Digital forensics & reverse engineering",
  "Threat detection & monitoring",
  "Vulnerability assessment",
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

const SECURITY_RESOURCE_ONLY_MARKERS = [
  "awesome list", "list of tools", "list of api", "list of apis",
  "curated list", "a list of", "tutorial", "tutorials", "lessons to",
  "course", "homelab teaching", "learn cloud security by building",
  "learning resources", "cheat sheet", "cheatsheet", "testing guide",
  "security guide", "study plan", "knowledge base", "collection of tools",
  "complete roadmap", "roadmap for", "penetration testing roadmap",
  "a comprehensive guide", "for beginners",
];

const SECURITY_PROHIBITED_MARKERS = [
  "wifi jammer", "wi-fi jammer", "network jammer", "deauthentication jammer",
  "keylogger", "ransomware", "password harvester", "credential harvester",
  "download and execute", "game modder", "game modding", "mod pc games",
];

const SECURITY_RESEARCH_ONLY_MARKERS = [
  "based on various machine learning", "kddcup", "nsl-kdd", "unsw-nb15",
  "dataset for intrusion detection",
];

const SECURITY_RULES: Record<string, [readonly string[], readonly string[]]> = {
  "Recon & OSINT": [
    ["osint", "attack surface", "subdomain enumeration", "asset discovery", "reconnaissance", "recon tool", "dns enumeration", "domain discovery"],
    ["security", "domain", "subdomain", "asset", "recon", "intelligence", "internet"],
  ],
  "Network discovery & analysis": [
    ["network discovery", "network scanner", "packet capture", "packet analyzer", "network protocol analyzer", "network monitoring", "network analysis", "intrusion detection"],
    ["network", "packet", "traffic", "protocol", "security"],
  ],
  "Wireless & device security": [
    ["wireless security", "wifi security", "wireless assessment", "wireless auditing", "wifi auditing", "wireless penetration testing", "wifi penetration testing"],
    ["wireless", "wifi", "wi fi", "802.11"],
  ],
  "Web & API security": [
    ["web application security", "web app security", "web application scanner", "web app scanner", "web application", "web app", "api security", "dast", "intercepting proxy", "web vulnerability", "web proxy"],
    ["security", "vulnerabilit", "penetration", "scanner", "proxy", "dast", "application security", "api security"],
  ],
  "Penetration testing frameworks": [
    ["penetration testing", "penetration test", "pentest", "offensive security", "red team", "exploitation framework", "automated penetration"],
    ["security", "testing", "framework", "recon", "exploit", "assessment"],
  ],
  "Practice labs & sandboxes": [
    ["intentionally vulnerable", "deliberately vulnerable", "vulnerable web application", "vulnerable application", "penetration testing lab", "security lab", "ctf platform", "training platform"],
    ["lab", "training", "ctf", "practice", "web application", "kubernetes"],
  ],
  "Password & authentication auditing": [
    ["password auditing", "password audit", "password recovery", "password hash", "password cracking", "password strength", "hashcat", "john the ripper"],
    ["password", "hash", "authentication", "security", "audit", "recovery"],
  ],
  "Vulnerability assessment": [
    ["vulnerability scanner", "vulnerability scanning", "vulnerability assessment", "security scanner", "vulnerability detection", "misconfiguration scanner"],
    ["vulnerability", "security", "scanner", "network", "application", "template"],
  ],
  "Code & dependency security": [
    ["static application security testing", "static analysis", "sast", "secret scanning", "secrets detection", "dependency scanning", "software composition analysis", "supply chain security", "sbom", "code security"],
    ["security", "code", "dependency", "secret", "vulnerability", "supply chain", "software"],
  ],
  "Cloud & container security": [
    ["cloud security", "container security", "kubernetes security", "cloud misconfiguration", "container scanner", "image scanning", "infrastructure as code", "iac security"],
    ["cloud", "container", "kubernetes", "misconfiguration", "image", "iac"],
  ],
  "Digital forensics & reverse engineering": [
    ["digital forensics", "memory forensics", "reverse engineering", "decompiler", "binary analysis", "malware analysis", "incident response"],
    ["forensics", "binary", "memory", "malware", "reverse engineering", "decompilation", "disassembly"],
  ],
  "Threat detection & monitoring": [
    ["intrusion detection", "security monitoring", "siem", "xdr", "threat hunting", "endpoint detection", "network security monitoring", "detection rules", "security telemetry"],
    ["security", "threat", "intrusion", "network", "endpoint", "log", "detection"],
  ],
};

function normalizeTitleDescription(item: ClassificationItem): { title: string; description: string; primary: string } {
  const title = String(item.title ?? "").toLowerCase().replace(/[-_]/g, " ");
  const description = String(item.description ?? "").toLowerCase();
  return { title, description, primary: `${title} ${description}` };
}

/** Validate agent category fit from repository name and description. */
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

/** Keep security discoveries tied to concrete security engineering tooling, not lists/malware. */
export function isSecurityCategoryRelevant(item: ClassificationItem, category: string): boolean {
  const rule = SECURITY_RULES[category];
  if (!rule) return false;

  const { title, primary } = normalizeTitleDescription(item);
  const slug = title.split("/").pop()?.trim() ?? "";

  const isAwesomeDirectory = slug.includes("awesome");
  const isRoadmapOrGuide = slug.includes("roadmap") || slug.includes("study-plan") || slug.includes("guide");
  const isGameModding =
    primary.includes("game") &&
    ["modder", "modding", "mod almost", "mod pc"].some((term) => primary.includes(term));

  if (
    isAwesomeDirectory ||
    isRoadmapOrGuide ||
    isGameModding ||
    SECURITY_RESOURCE_ONLY_MARKERS.some((marker) => primary.includes(marker)) ||
    SECURITY_PROHIBITED_MARKERS.some((marker) => primary.includes(marker)) ||
    SECURITY_RESEARCH_ONLY_MARKERS.some((marker) => primary.includes(marker))
  ) {
    return false;
  }

  const [required, context] = rule;
  return required.some((term) => primary.includes(term)) && context.some((term) => primary.includes(term));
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

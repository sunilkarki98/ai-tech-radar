import type {
  AudienceFilter,
  AudienceKey,
  DiscoveredTool,
  ExtendedAudienceKey,
  RadarItem,
} from "@/types/radar";

export const CORE_CATEGORIES = [
  "New AI projects",
  "Emerging AI projects (1–500 stars)",
  "Established AI projects",
  "Recently active projects",
  "Hacker News discussions",
  "Hugging Face AI papers",
] as const;

export const AGENT_CATEGORY = "AI agent ecosystem";
export const SECURITY_CATEGORY = "Security & Ethical Hacking";
export const AI_SECURITY_CATEGORY = "AI Security & Guardrails";

export const AGENT_SUBCATEGORIES = [
  "Agent skills",
  "Agent frameworks",
  "Agent tools & integrations",
  "MCP servers & integrations",
  "Agent memory & retrieval",
  "Agent evaluation & observability",
  "Agent security & guardrails",
] as const;

export const SECURITY_SUBCATEGORIES = [
  "Recon & OSINT",
  "Network discovery & analysis",
  "Wireless & device security",
  "Web & API security",
  "Penetration testing frameworks",
  "Practice labs & sandboxes",
  "Password & authentication auditing",
  "Vulnerability assessment",
  "Code & dependency security",
  "Cloud & container security",
  "Digital forensics & reverse engineering",
  "Threat detection & monitoring",
] as const;

function uniqueStrings(values: (string | undefined | null)[]): string[] {
  return [...new Set(values.filter((v): v is string => Boolean(v && v.trim())))];
}

export function getItemCategories(item: RadarItem): string[] {
  return uniqueStrings([
    item.category,
    ...(item.categories ?? []),
    item.agent_ecosystem ? AGENT_CATEGORY : null,
    item.security_ecosystem ? SECURITY_CATEGORY : null,
  ]);
}

export function getItemAgentTypes(item: RadarItem): string[] {
  return uniqueStrings([item.agent_type, ...(item.agent_types ?? [])]);
}

export function getItemSecurityTypes(item: RadarItem): string[] {
  return uniqueStrings([item.security_type, ...(item.security_types ?? [])]);
}

export function isAgentItem(item: RadarItem): boolean {
  return Boolean(item.agent_ecosystem) || getItemCategories(item).includes(AGENT_CATEGORY);
}

export function isSecurityItem(item: RadarItem): boolean {
  return Boolean(item.security_ecosystem) || getItemCategories(item).includes(SECURITY_CATEGORY);
}

const AI_SECURITY_RE =
  /\b(ai|llm|agent|model|prompt|rag|mcp|guardrail|jailbreak|red[- ]?team)\b/i;

const AI_SECURITY_EXPLICIT_RE =
  /\b(llm[- ]security|ai[- ]security|agent[- ]security|prompt[- ]injection|guardrails?|jailbreaks?|ai[- ]firewall|llm[- ]red[- ]?team)\b/i;

export function isAiSecurityItem(item: RadarItem): boolean {
  if (getItemAgentTypes(item).includes("Agent security & guardrails")) return true;
  if (getItemCategories(item).includes(AI_SECURITY_CATEGORY)) return true;
  const text = buildRadarItemText(item);
  if (AI_SECURITY_EXPLICIT_RE.test(text)) return true;
  return isSecurityItem(item) && AI_SECURITY_RE.test(text);
}

export function isAiSecurityTool(tool: DiscoveredTool): boolean {
  if (tool.categories.includes(AI_SECURITY_CATEGORY)) return true;
  return /\b(llm\s+security|ai\s+security|agent\s+security|prompt\s+injection|guardrail|jailbreak|ai\s+firewall|red[- ]?team)\b/i.test(
    buildToolText(tool),
  );
}

export function matchesCategory(item: RadarItem, category: string): boolean {
  if (category === "all") return true;
  if (category === AGENT_CATEGORY) return isAgentItem(item);
  if (category === SECURITY_CATEGORY) return isSecurityItem(item);
  if (category === AI_SECURITY_CATEGORY) return isAiSecurityItem(item);
  return getItemCategories(item).includes(category);
}

export function matchesAgentSubcategory(item: RadarItem, agentType: string): boolean {
  if (agentType === "all") return isAgentItem(item);
  return getItemAgentTypes(item).includes(agentType);
}

export function matchesSecuritySubcategory(item: RadarItem, securityType: string): boolean {
  if (securityType === "all") return isSecurityItem(item);
  return getItemSecurityTypes(item).includes(securityType);
}

function isCuratedList(item: RadarItem): boolean {
  return (
    /\bawesome[- ]/i.test(item.title) ||
    /\b(curated list|collection of)\b/i.test(item.description ?? "")
  );
}

export interface RoleFilterDefinition {
  id: ExtendedAudienceKey;
  label: string;
  shortLabel: string;
  description: string;
  checkHeading: string;
  pattern: RegExp;
  excludeSecurity?: boolean;
  excludeCuratedList?: boolean;
}

export const EXTENDED_ROLE_DEFINITIONS: readonly RoleFilterDefinition[] = [
  {
    id: "researchers",
    label: "For researchers",
    shortLabel: "Researchers",
    description: "Papers, benchmarks, retrieval, and scientific workflows.",
    checkHeading: "Research fit",
    pattern:
      /\b(research|paper|arxiv|literature|scientific|science|benchmark|eval(?:uation)?|study|rag|knowledge(?:\s+base|\s+graph)?|citation|synthesi[sz]e|biology|chemistry|academic|experiment|scholar|semantic\s+search|reasoning)\b/i,
  },
  {
    id: "designers",
    label: "For UI/UX designers",
    shortLabel: "Designers",
    description: "UI builders, Figma workflows, prototyping, and generative media.",
    checkHeading: "Design fit",
    excludeSecurity: true,
    excludeCuratedList: true,
    pattern:
      /\b(figma|wireframe|design\s+system|ui\s+builder|ui\s+component|ui\s+design|ux|prototyp(?:e|ing)|canvas\s+editor|3d\s+model|image\s+edit|video\s+edit|generative\s+media|visual\s+studio)\b/i,
  },
  {
    id: "marketers",
    label: "For marketers",
    shortLabel: "Marketers",
    description: "SEO, copywriting, landing pages, campaigns, and growth workflows.",
    checkHeading: "Marketing fit",
    excludeSecurity: true,
    excludeCuratedList: true,
    pattern:
      /\b(seo|copywriting|landing\s+page|email\s+campaign|lead\s+generation|marketing\s+automation|content\s+marketing|social\s+media|conversion\s+analy|growth\s+analy|outreach|marketing)\b/i,
  },
] as const;

const ROLE_DEF_MAP = new Map<ExtendedAudienceKey, RoleFilterDefinition>(
  EXTENDED_ROLE_DEFINITIONS.map((role) => [role.id, role]),
);

function buildRadarItemText(item: RadarItem): string {
  return [
    item.title,
    item.description,
    item.readme_summary,
    ...(item.topics ?? []),
    ...(item.tags ?? []),
    item.category,
    ...(item.categories ?? []),
    item.agent_type,
    ...(item.agent_types ?? []),
    item.security_type,
    ...(item.security_types ?? []),
  ]
    .filter(Boolean)
    .join(" ");
}

function buildToolText(tool: DiscoveredTool): string {
  return [
    tool.name,
    tool.description,
    ...(tool.categories ?? []),
    ...(tool.signals?.topics ?? []),
  ]
    .filter(Boolean)
    .join(" ");
}

function matchesExtendedRole(
  text: string,
  roleId: ExtendedAudienceKey,
  flags: { isSecurity?: boolean; isList?: boolean } = {},
): boolean {
  const def = ROLE_DEF_MAP.get(roleId);
  if (!def) return false;
  if (def.excludeSecurity && flags.isSecurity) return false;
  if (def.excludeCuratedList && flags.isList) return false;
  if ((roleId === "designers" || roleId === "marketers") && BACKEND_INFRA_EXCLUSION_RE.test(text)) {
    return false;
  }
  return def.pattern.test(text);
}

export type ToolWorkflowKey = "creators" | "designers" | "marketers";

export interface ToolWorkflowDefinition {
  id: ToolWorkflowKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const TOOL_WORKFLOW_DEFINITIONS: readonly ToolWorkflowDefinition[] = [
  {
    id: "creators",
    label: "For content creators",
    shortLabel: "Content creators",
    description: "Verified interactive demos, media studios, voice, video, and writing apps.",
  },
  {
    id: "designers",
    label: "For UI/UX designers",
    shortLabel: "UI/UX designers",
    description: "Verified web apps and Spaces for Figma, wireframes, design systems, and media.",
  },
  {
    id: "marketers",
    label: "For marketers",
    shortLabel: "Marketers",
    description: "Verified product pages for SEO, landing pages, campaigns, and growth workflows.",
  },
] as const;

const BACKEND_INFRA_EXCLUSION_RE =
  /\b(inference(?:\s+engine|\s+runtime)?|mlx|sql\s+query|compute\s+engine|api\s+gateway|model\s+serving|kubernetes|vector\s+database|open-?ai[- ]compatible\s+key)\b/i;

const DESIGNER_INTENT_RE =
  /\b(figma|wireframe|design\s+system|ui\s+builder|ui\s+component|ui\s+design|prototyp(?:e|ing)|3d\s+model|video\s+edit|image\s+edit|canvas\s+editor|generative\s+media)\b/i;

const MARKETER_INTENT_RE =
  /\b(seo|copywriting|landing\s+page|email\s+campaign|lead\s+generation|marketing\s+automation|social\s+media|conversion\s+analy|growth\s+analy|outreach)\b/i;

const CREATOR_INTENT_RE =
  /\b(video|audio|voice|speech|image\s+gen|image\s+edit|generative\s+media|figma|wireframe|prototype|writing|story|content\s+creat|podcast|screencast|studio|design)\b/i;

/** Strictly gate non-dev workflow filters on live verified apps and non-backend intent. */
export function matchesToolWorkflow(tool: DiscoveredTool, workflow: ToolWorkflowKey): boolean {
  const hasLiveSurface =
    tool.verification.method === "public_product_page_http" ||
    tool.verification.method === "huggingface_space_api" ||
    tool.verification.method === "product_hunt_atom_feed";
  if (!hasLiveSurface) return false;

  const text = buildToolText(tool);
  if (BACKEND_INFRA_EXCLUSION_RE.test(text)) return false;

  if (workflow === "designers") {
    if (tool.categories.includes("Model APIs & inference")) return false;
    return (
      tool.categories.includes("Design & UI/UX") ||
      tool.categories.includes("Generative media") ||
      DESIGNER_INTENT_RE.test(text)
    );
  }

  if (workflow === "marketers") {
    if (tool.categories.includes("Model APIs & inference")) return false;
    return tool.categories.includes("Marketing & growth") || MARKETER_INTENT_RE.test(text);
  }

  return (
    tool.categories.includes("Generative media") ||
    tool.categories.includes("Speech & audio") ||
    tool.categories.includes("Design & UI/UX") ||
    tool.categories.includes("Marketing & growth") ||
    tool.discovery_sources.some((src) => src.type === "huggingface") ||
    CREATOR_INTENT_RE.test(text)
  );
}

export function matchesToolRole(tool: DiscoveredTool, roleId: ExtendedAudienceKey): boolean {
  const text = buildToolText(tool);
  const isList = /\bawesome[- ]/i.test(tool.name) || /\bcurated list\b/i.test(tool.description);
  return matchesExtendedRole(text, roleId, { isList });
}

/** Filters Live Apps & Demos using the unified audience perspective lenses. */
export type HeroAudience = AudienceKey | "hackers";
export type HeroAudienceFilter = HeroAudience | "all";

export function matchesHeroRadarAudience(item: RadarItem, audience: HeroAudienceFilter): boolean {
  if (audience === "hackers") return isSecurityItem(item);
  return matchesAudience(item, audience);
}

export function matchesHeroToolAudience(tool: DiscoveredTool, audience: HeroAudienceFilter): boolean {
  if (audience === "hackers") {
    return /\b(security|penetration|pentest|osint|ethical hacking|cybersecurity|vulnerability|forensics|red team)\b/i.test(buildToolText(tool));
  }
  return matchesToolAudience(tool, audience);
}

export function matchesToolAudience(tool: DiscoveredTool, audience: AudienceFilter): boolean {
  if (audience === "all") return true;

  const text = buildToolText(tool);
  const isBackend = BACKEND_INFRA_EXCLUSION_RE.test(text);

  if (audience === "developers") {
    return (
      tool.discovery_sources.some((src) => src.type === "github") ||
      tool.categories.includes("Developer tools & infrastructure") ||
      tool.categories.includes("Model APIs & inference") ||
      tool.categories.includes("Agent tools & integrations") ||
      isAiSecurityTool(tool)
    );
  }

  if (audience === "founders") {
    if (isBackend) return false;
    return (
      tool.verification.method === "public_product_page_http" ||
      tool.verification.method === "product_hunt_atom_feed" ||
      tool.discovery_sources.some((src) => src.type === "hacker_news" || src.type === "product_hunt") ||
      tool.categories.includes("Automation & integrations") ||
      tool.categories.includes("Marketing & growth") ||
      tool.categories.includes("Agent tools & integrations")
    );
  }

  if (audience === "creators") {
    return matchesToolWorkflow(tool, "creators");
  }

  if (audience === "researchers") {
    return (
      tool.discovery_sources.some((src) => src.type === "huggingface") ||
      matchesToolRole(tool, "researchers")
    );
  }

  if (audience === "designers") {
    if (isBackend) return false;
    return (
      matchesToolWorkflow(tool, "designers") ||
      tool.categories.includes("Design & UI/UX") ||
      tool.categories.includes("Generative media") ||
      DESIGNER_INTENT_RE.test(text)
    );
  }

  if (audience === "marketers") {
    if (isBackend) return false;
    return (
      matchesToolWorkflow(tool, "marketers") ||
      tool.categories.includes("Marketing & growth") ||
      MARKETER_INTENT_RE.test(text)
    );
  }

  return false;
}

function isHnLaunchItem(item: RadarItem): boolean {
  const title = item.title.trim();
  if (/^show hn\b/i.test(title)) return true;
  return Boolean(item.external_url?.includes("github.com/") || item.url.includes("github.com/"));
}

/**
 * Filters items to those matching the selected audience perspective.
 */
export function matchesAudience(item: RadarItem, audience: AudienceFilter): boolean {
  if (audience === "all") return true;

  const cats = getItemCategories(item).map((c) => c.toLowerCase());
  const isHN = cats.some((c) => c.includes("hacker news"));
  const isHF = cats.some((c) => c.includes("hugging face"));
  const isNewOrEmerging = cats.some((c) => c.includes("new ai") || c.includes("emerging"));
  const isEstablishedOrActive = cats.some(
    (c) => c.includes("established") || c.includes("recently active"),
  );

  if (audience === "developers") {
    if (isHN || isHF) {
      return Boolean(item.external_url?.includes("github.com") || item.url.includes("github.com"));
    }
    return true;
  }

  if (audience === "founders") {
    if (isSecurityItem(item) || isCuratedList(item)) return false;
    if (isHN) return isHnLaunchItem(item);
    if (isNewOrEmerging || isHF) return true;
    if (isAgentItem(item)) {
      const types = getItemAgentTypes(item);
      return types.some(
        (t) =>
          t === "Agent frameworks" ||
          t === "Agent evaluation & observability" ||
          t === "Agent tools & integrations",
      );
    }
    return Boolean(item.homepage && isEstablishedOrActive);
  }

  if (audience === "creators") {
    if (isSecurityItem(item) || isCuratedList(item)) return false;
    if (isHF || isHN || isNewOrEmerging) return true;
    if (typeof item.latest_release_age_days === "number" && item.latest_release_age_days <= 7) {
      return true;
    }
    return Boolean(item.homepage && isEstablishedOrActive);
  }

  const text = buildRadarItemText(item);
  if (audience === "researchers" && isAgentItem(item)) {
    const types = getItemAgentTypes(item);
    if (
      types.includes("Agent memory & retrieval") ||
      types.includes("Agent evaluation & observability")
    ) {
      return true;
    }
  }

  return matchesExtendedRole(text, audience, {
    isSecurity: isSecurityItem(item),
    isList: isCuratedList(item),
  });
}

export function audienceSignalValue(item: RadarItem, audience: AudienceFilter): number {
  const base = item.breakout_score ?? item.score ?? -1;
  const cat = item.category.toLowerCase();

  if (audience === "creators") {
    if (cat.includes("hugging face")) return 70 + Math.min(20, (item.likes ?? 0) / 5);
    if (cat.includes("hacker news")) {
      const engagement = (item.points ?? 0) + 2 * (item.comments ?? 0);
      return 48 + Math.min(24, Math.round(engagement / 10));
    }
    const creatorMediaMatch =
      /\b(video|audio|voice|image|ui|figma|design|studio|browser|demo|coding\s+agent)\b/i.test(
        `${item.title} ${item.description ?? ""}`,
      );
    const releaseBonus =
      typeof item.latest_release_age_days === "number" && item.latest_release_age_days <= 7 ? 8 : 0;
    const demoBonus = item.homepage && creatorMediaMatch ? 10 : 0;
    if (cat.includes("new ai")) return Math.max(base, 55) + releaseBonus + demoBonus;
    return base + releaseBonus + demoBonus;
  }

  if (audience === "founders") {
    if (cat.includes("hacker news")) {
      const engagement = (item.points ?? 0) + 2 * (item.comments ?? 0);
      return 44 + Math.min(22, Math.round(engagement / 10));
    }
    if (cat.includes("new ai")) return Math.max(base, 58);
    if (cat.includes("emerging")) return Math.max(base, 54);
    if (cat.includes("hugging face")) return 52 + Math.min(15, (item.likes ?? 0) / 10);
  }

  if (audience === "researchers") {
    if (cat.includes("hugging face")) return 62 + Math.min(20, (item.likes ?? 0) / 8);
  }

  return base;
}

const ROLE_KEYS: readonly AudienceKey[] = [
  "developers",
  "founders",
  "creators",
  "researchers",
  "designers",
  "marketers",
];

export type RoleCountsMap = Record<
  AudienceKey,
  {
    repos: number;
    apps: number;
    sampleRepos: string[];
    sampleApps: string[];
  }
>;

export function computeRoleCounts(
  items: RadarItem[],
  tools: DiscoveredTool[],
): RoleCountsMap {
  const counts = {} as RoleCountsMap;
  for (const role of ROLE_KEYS) {
    const matchedRepos = items
      .filter((item) => matchesAudience(item, role))
      .sort((a, b) => audienceSignalValue(b, role) - audienceSignalValue(a, role));
    const matchedApps = tools.filter((tool) => matchesToolAudience(tool, role));
    counts[role] = {
      repos: matchedRepos.length,
      apps: matchedApps.length,
      sampleRepos: matchedRepos.slice(0, 2).map((item) => item.title),
      sampleApps: matchedApps.slice(0, 2).map((tool) => tool.name),
    };
  }
  return counts;
}

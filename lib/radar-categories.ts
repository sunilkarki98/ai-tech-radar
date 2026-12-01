import type { AudienceFilter, RadarItem } from "@/types/radar";

export const CORE_CATEGORIES = [
  "New AI projects",
  "Emerging AI projects (1–500 stars)",
  "Established AI projects",
  "Recently active projects",
  "Hacker News discussions",
  "Hugging Face AI demos",
] as const;

export const AGENT_CATEGORY = "AI agent ecosystem";
export const SECURITY_CATEGORY = "Security & Ethical Hacking";

export const AGENT_SUBCATEGORIES = [
  "Agent skills",
  "Agent frameworks",
  "Agent tools & integrations",
  "MCP servers & integrations",
  "Agent memory & retrieval",
  "Agent evaluation & observability",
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

export function matchesCategory(item: RadarItem, category: string): boolean {
  if (category === "all") return true;
  if (category === AGENT_CATEGORY) return isAgentItem(item);
  if (category === SECURITY_CATEGORY) return isSecurityItem(item);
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

/**
 * Filters items to those matching the selected audience perspective.
 * - all: every collected discovery
 * - developers: code repositories, SDKs, MCP servers, and security/engineering tools
 * - founders: new capabilities, productized workflows, launches, and discussions (excludes offensive security & curated lists)
 * - creators: live AI demos, community discussions, new launches, and recent releases to test and cover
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
    if (isNewOrEmerging || isHN || isHF) return true;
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

  return true;
}

export function audienceSignalValue(item: RadarItem, audience: AudienceFilter): number {
  const base = item.score ?? -1;
  const cat = item.category.toLowerCase();

  if (audience === "creators") {
    if (cat.includes("hugging face")) return 70 + Math.min(20, (item.likes ?? 0) / 5);
    if (cat.includes("hacker news")) return 68 + Math.min(20, (item.points ?? 0) / 10);
    if (cat.includes("new ai")) return Math.max(base, 55);
  }

  if (audience === "founders") {
    if (cat.includes("hacker news")) return 66 + Math.min(20, (item.points ?? 0) / 10);
    if (cat.includes("new ai")) return Math.max(base, 58);
    if (cat.includes("emerging")) return Math.max(base, 54);
    if (cat.includes("hugging face")) return 52 + Math.min(15, (item.likes ?? 0) / 10);
  }

  return base;
}

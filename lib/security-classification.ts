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

export type SecurityCategory = (typeof SECURITY_CATEGORIES)[number];

export interface SecurityClassificationInput {
  title?: string | null;
  description?: string | null;
  topics?: unknown;
  security_ecosystem?: boolean;
  security_type?: string | null;
  security_types?: string[] | null;
}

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

const SECURITY_RULES: Record<SecurityCategory, [readonly string[], readonly string[]]> = {
  "Recon & OSINT": [
    ["osint", "attack surface", "subdomain enumeration", "asset discovery", "reconnaissance", "recon tool", "dns enumeration", "domain discovery"],
    ["security", "domain", "subdomain", "asset", "recon", "intelligence", "internet"],
  ],
  "Practice labs & sandboxes": [
    ["intentionally vulnerable", "deliberately vulnerable", "vulnerable web application", "vulnerable application", "penetration testing lab", "security lab", "ctf platform", "training platform"],
    ["lab", "training", "ctf", "practice", "web application", "kubernetes"],
  ],
  "Password & authentication auditing": [
    ["password auditing", "password audit", "password recovery", "password hash", "password cracking", "password strength", "hashcat", "john the ripper"],
    ["password", "hash", "authentication", "security", "audit", "recovery"],
  ],
  "Web & API security": [
    ["web application security", "web app security", "web application scanner", "web app scanner", "web application", "web app", "api security", "dast", "intercepting proxy", "web vulnerability", "web proxy"],
    ["security", "vulnerabilit", "penetration", "scanner", "proxy", "dast", "application security", "api security"],
  ],
  "Penetration testing frameworks": [
    ["penetration testing", "penetration test", "pentest", "offensive security", "red team", "exploitation framework", "automated penetration"],
    ["security", "testing", "framework", "recon", "exploit", "assessment"],
  ],
  "Network discovery & analysis": [
    ["network discovery", "network scanner", "packet capture", "packet analyzer", "network protocol analyzer", "network monitoring", "network analysis", "intrusion detection"],
    ["network", "packet", "traffic", "protocol", "security"],
  ],
  "Wireless & device security": [
    ["wireless security", "wifi security", "wireless assessment", "wireless auditing", "wifi auditing", "wireless penetration testing", "wifi penetration testing"],
    ["wireless", "wifi", "wi fi", "802.11"],
  ],
  "Cloud & container security": [
    ["cloud security", "container security", "kubernetes security", "cloud misconfiguration", "container scanner", "image scanning", "infrastructure as code", "iac security"],
    ["cloud", "container", "kubernetes", "misconfiguration", "image", "iac"],
  ],
  "Code & dependency security": [
    ["static application security testing", "static analysis", "sast", "secret scanning", "secrets detection", "dependency scanning", "software composition analysis", "supply chain security", "sbom", "code security"],
    ["security", "code", "dependency", "secret", "vulnerability", "supply chain", "software"],
  ],
  "Digital forensics & reverse engineering": [
    ["digital forensics", "memory forensics", "reverse engineering", "decompiler", "binary analysis", "malware analysis", "incident response"],
    ["forensics", "binary", "memory", "malware", "reverse engineering", "decompilation", "disassembly"],
  ],
  "Threat detection & monitoring": [
    ["intrusion detection", "security monitoring", "siem", "xdr", "threat hunting", "endpoint detection", "network security monitoring", "detection rules", "security telemetry"],
    ["security", "threat", "intrusion", "network", "endpoint", "log", "detection"],
  ],
  "Vulnerability assessment": [
    ["vulnerability scanner", "vulnerability scanning", "vulnerability assessment", "security scanner", "vulnerability detection", "misconfiguration scanner"],
    ["vulnerability", "security", "scanner", "network", "application", "template"],
  ],
};

function securitySearchPrimary(item: SecurityClassificationInput): string {
  // Match on repository name + description only; free-form topics are noisy
  // (for example "reverse-engineering" on video tooling or "osint" on social search).
  const title = String(item.title ?? "").toLowerCase().replace(/[-_/]+/g, " ");
  const description = String(item.description ?? "").toLowerCase();
  return [title, description].filter(Boolean).join(" ");
}

function isBlockedSecurityDiscovery(item: SecurityClassificationInput, primary: string): boolean {
  const title = String(item.title ?? "").toLowerCase().replace(/[-_]/g, " ");
  const slug = title.split("/").pop()?.trim() ?? "";
  const isAwesomeDirectory = slug.includes("awesome");
  const isRoadmapOrGuide = slug.includes("roadmap") || slug.includes("study-plan") || slug.includes("guide");
  const isGameModding =
    primary.includes("game") &&
    ["modder", "modding", "mod almost", "mod pc"].some((term) => primary.includes(term));

  return (
    isAwesomeDirectory ||
    isRoadmapOrGuide ||
    isGameModding ||
    SECURITY_RESOURCE_ONLY_MARKERS.some((marker) => primary.includes(marker)) ||
    SECURITY_PROHIBITED_MARKERS.some((marker) => primary.includes(marker)) ||
    SECURITY_RESEARCH_ONLY_MARKERS.some((marker) => primary.includes(marker))
  );
}

/** Keep security discoveries tied to concrete security engineering tooling, not lists/malware. */
export function isSecurityCategoryRelevant(
  item: SecurityClassificationInput,
  category: string,
): boolean {
  const rule = SECURITY_RULES[category as SecurityCategory];
  if (!rule) return false;

  const primary = securitySearchPrimary(item);
  if (isBlockedSecurityDiscovery(item, primary)) return false;

  const [required, context] = rule;
  return required.some((term) => primary.includes(term)) && context.some((term) => primary.includes(term));
}

/** All matching security subcategories for an item, in taxonomy order. */
export function matchSecurityTypes(item: SecurityClassificationInput): SecurityCategory[] {
  const primary = securitySearchPrimary(item);
  if (!primary || isBlockedSecurityDiscovery(item, primary)) return [];

  const matched: SecurityCategory[] = [];
  for (const category of SECURITY_CATEGORIES) {
    const rule = SECURITY_RULES[category];
    const [required, context] = rule;
    if (
      required.some((term) => primary.includes(term)) &&
      context.some((term) => primary.includes(term))
    ) {
      matched.push(category);
    }
  }
  return matched;
}

/**
 * Returns an item with security tags filled in from its title, description, and topics.
 * Existing curator/collector tags are preserved; items without security signals are unchanged.
 */
export function withInferredSecurity<T extends SecurityClassificationInput>(item: T): T {
  const existingTypes = Array.isArray(item.security_types)
    ? item.security_types.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    : [];
  if (item.security_ecosystem && (existingTypes.length > 0 || item.security_type)) return item;

  const inferred = existingTypes.length > 0
    ? existingTypes
    : item.security_type
      ? [item.security_type]
      : matchSecurityTypes(item);

  if (inferred.length === 0) return item;

  return {
    ...item,
    security_ecosystem: true,
    security_type: item.security_type ?? inferred[0],
    security_types: existingTypes.length > 0 ? existingTypes : inferred,
  };
}

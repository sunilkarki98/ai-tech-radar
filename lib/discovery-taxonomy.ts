export interface DiscoveryCategory {
  id: string;
  slug: string;
  label: string;
  description: string;
  aliases: readonly string[];
}

export const DISCOVERY_CATEGORIES = [
  {
    id: "agents-automation",
    slug: "agent-tools-integrations",
    label: "Agents & automation",
    description: "AI agents, MCP integrations, orchestration and automated workflows.",
    aliases: ["Agent tools & integrations", "Automation & integrations", "AI agent ecosystem", "Agent frameworks", "MCP servers & integrations"],
  },
  {
    id: "models-inference",
    slug: "model-apis-inference",
    label: "Models & inference",
    description: "Model APIs, inference engines, model routing and serving infrastructure.",
    aliases: ["Model APIs & inference", "Models & inference"],
  },
  {
    id: "developer-infrastructure",
    slug: "developer-tools-infrastructure",
    label: "Developer tools & infrastructure",
    description: "Libraries, SDKs, coding tools and infrastructure for building software.",
    aliases: ["Developer tools & infrastructure", "Developer tools"],
  },
  {
    id: "generative-media",
    slug: "generative-media",
    label: "Generative media",
    description: "AI image, video, audio and 3D creation or editing tools.",
    aliases: ["Generative media", "Speech & audio", "Media creation", "Video & audio tools"],
  },
  {
    id: "design-creativity",
    slug: "design-ui-ux",
    label: "Design & creativity",
    description: "Design systems, UI/UX, prototyping and creative production tools.",
    aliases: ["Design & UI/UX", "Design & creativity", "Design tools"],
  },
  {
    id: "business-marketing",
    slug: "marketing-growth",
    label: "Business & marketing",
    description: "Marketing, sales, SEO, outreach and business productivity tools.",
    aliases: ["Marketing & growth", "Business & marketing", "Automation for business"],
  },
  {
    id: "research-science",
    slug: "research-science",
    label: "Research & science",
    description: "Research papers, evaluations, benchmarks and scientific workflows.",
    aliases: ["Research & science", "Hugging Face AI papers", "Papers & benchmarks", "Research tools"],
  },
] as const satisfies readonly DiscoveryCategory[];

export type DiscoveryCategoryId = (typeof DISCOVERY_CATEGORIES)[number]["id"];

const CATEGORY_BY_ID = new Map<string, (typeof DISCOVERY_CATEGORIES)[number]>(
  DISCOVERY_CATEGORIES.map((category) => [category.id, category] as const),
);

function normalizeLabel(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Map legacy collector labels onto the stable, user-facing taxonomy. */
export function normalizeDiscoveryCategory(value: unknown): (typeof DISCOVERY_CATEGORIES)[number] | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const normalized = normalizeLabel(value);
  return DISCOVERY_CATEGORIES.find((category) =>
    category.id === value ||
    normalizeLabel(category.label) === normalized ||
    category.aliases.some((alias) => normalizeLabel(alias) === normalized),
  ) ?? null;
}

function hasAny(text: string, phrases: readonly string[]): boolean {
  return phrases.some((phrase) => text.includes(phrase));
}

/**
 * Assign one practical primary topic from product/project evidence.
 * Collection lanes such as "New AI projects" are intentionally not inputs.
 */
export function inferDiscoveryCategory(value: string | null | undefined): (typeof DISCOVERY_CATEGORIES)[number] | null {
  const text = normalizeLabel(String(value ?? ""));
  if (!text) return null;

  if (hasAny(text, [
    "image generation", "text to image", "image editing", "image to video",
    "video generation", "video editor", "video editing", "audio generation",
    "music generation", "speech recognition", "speech synthesis", "text to speech",
    "voice generation", "voice cloning", "generative media", "3d generation",
    "face swap", "outpaint",
  ])) {
    return CATEGORY_BY_ID.get("generative-media")!;
  }

  if (hasAny(text, [
    "figma", "wireframe", "design system", "ui builder", "ui component",
    "ui ux", "prototyping", "prototype", "canvas editor", "presentation",
    "diagram editor", "website builder", "design tool",
  ])) {
    return CATEGORY_BY_ID.get("design-creativity")!;
  }

  if (hasAny(text, [
    "seo", "copywriting", "email campaign", "landing page", "lead generation",
    "marketing", "marketing automation", "social media", "growth analytics", "newsletter",
    "outreach", "crm", "sales automation", "customer support", "stock analysis",
    "business analytics", "campaign management",
  ])) {
    return CATEGORY_BY_ID.get("business-marketing")!;
  }

  if (hasAny(text, [
    "agentic", "ai agent", "ai agents", "agent", "agents", "agent framework", "agent runtime",
    "agent orchestration", "agent workflow", "agent tool", "agent integration",
    "multi agent", "mcp", "model context protocol", "tool calling",
    "function calling", "browser use", "computer use", "workflow automation",
    "automation platform", "n8n",
  ])) {
    return CATEGORY_BY_ID.get("agents-automation")!;
  }

  if (hasAny(text, [
    "research paper", "arxiv", "benchmark", "evaluation", "evals", "dataset",
    "scientific", "literature review", "academic research", "research workflow",
  ])) {
    return CATEGORY_BY_ID.get("research-science")!;
  }

  if (hasAny(text, [
    "model inference", "inference engine", "inference api", "model api",
    "llm api", "model serving", "model router", "model routing", "api gateway",
    "inference gateway", "ollama", "vllm", "openvino", "gguf", "quantization",
    "embedding model", "vector search",
  ])) {
    return CATEGORY_BY_ID.get("models-inference")!;
  }

  return null;
}

/** Keep a deterministic generic fallback for records with insufficient evidence. */
export function classifyDiscoveryCategory(value: string | null | undefined): (typeof DISCOVERY_CATEGORIES)[number] {
  return inferDiscoveryCategory(value) ?? CATEGORY_BY_ID.get("developer-infrastructure")!;
}

/** For discovered apps, prefer explicit capability evidence, then legacy metadata. */
export function resolveProductDiscoveryCategory(
  legacyCategory: unknown,
  evidenceText?: string | null,
): (typeof DISCOVERY_CATEGORIES)[number] {
  const legacyCandidates = Array.isArray(legacyCategory) ? legacyCategory : [legacyCategory];
  const legacyMatch = legacyCandidates
    .map(normalizeDiscoveryCategory)
    .find((category) => category !== null);

  return inferDiscoveryCategory(evidenceText)
    ?? legacyMatch
    ?? CATEGORY_BY_ID.get("developer-infrastructure")!;
}

export function resolveDiscoveryCategory(
  explicitCategory: unknown,
  evidenceText?: string | null,
): (typeof DISCOVERY_CATEGORIES)[number] {
  return normalizeDiscoveryCategory(explicitCategory) ?? classifyDiscoveryCategory(evidenceText);
}

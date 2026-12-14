import type { AudienceFilter, DiscoveredTool, RadarItem } from "../types/radar.ts";

export const RADAR_INTERESTS = [
  {
    id: "agents-mcp",
    label: "AI agents & MCP",
    description: "Agent frameworks, tool use and MCP servers",
    keywords: ["agent", "agents", "mcp", "tool calling", "openclaw", "orchestration"],
  },
  {
    id: "ai-coding",
    label: "AI coding tools",
    description: "Coding assistants, code agents and developer workflows",
    keywords: ["coding", "code assistant", "code editor", "copilot", "software engineering", "autogpt"],
  },
  {
    id: "local-llms",
    label: "Local AI & LLMs",
    description: "Run models locally, inference engines and quantization",
    keywords: ["local llm", "local model", "inference", "ollama", "gguf", "llama", "quantization", "cpu-only"],
  },
  {
    id: "rag-search",
    label: "RAG & search",
    description: "Retrieval, embeddings, vector databases and knowledge systems",
    keywords: ["rag", "retrieval", "vector database", "embedding", "semantic search", "knowledge base"],
  },
  {
    id: "automation",
    label: "Automation & workflows",
    description: "Workflow builders, integrations and business automation",
    keywords: ["automation", "workflow", "n8n", "integration", "orchestration"],
  },
  {
    id: "models-inference",
    label: "Models & inference",
    description: "Open models, model serving and AI infrastructure",
    keywords: ["model", "llm", "inference", "model serving", "transformer", "hugging face"],
  },
  {
    id: "developer-tools",
    label: "Developer tools",
    description: "Libraries, frameworks, APIs and open-source infrastructure",
    keywords: ["developer tool", "sdk", "library", "framework", "api", "typescript", "python", "open source"],
  },
  {
    id: "ai-apps",
    label: "AI apps & demos",
    description: "Useful AI applications and things you can try",
    keywords: ["demo", "space", "ai app", "image generation", "speech", "text generation", "text-to"],
  },
  {
    id: "marketing-growth",
    label: "Marketing & growth",
    description: "SEO, copywriting, landing pages, outreach and campaign workflows",
    keywords: ["seo", "copywriting", "landing page", "marketing", "lead generation", "newsletter", "outreach", "growth"],
  },
  {
    id: "design-media",
    label: "Design & visual AI",
    description: "Figma, UI builders, prototyping, image/video editing and 3D studios",
    keywords: ["figma", "wireframe", "design system", "ui builder", "ui/ux", "design-tools", "image editing", "video editor", "3d", "generative media"],
  },
  {
    id: "research-papers",
    label: "Papers & benchmarks",
    description: "Hugging Face Daily Papers, evaluations, datasets and scientific workflows",
    keywords: ["paper", "arxiv", "benchmark", "evaluation", "dataset", "research", "scientific", "literature", "reasoning"],
  },
  {
    id: "ai-security",
    label: "AI security & guardrails",
    description: "Prompt injection defense, guardrails, red-teaming and agent safety",
    keywords: ["llm security", "ai security", "agent security", "prompt injection", "guardrail", "guardrails", "red team", "jailbreak", "ai firewall"],
  },
] as const;

export type RadarInterestId = (typeof RADAR_INTERESTS)[number]["id"];

export const ROLE_DEFAULT_INTERESTS: Record<AudienceFilter, RadarInterestId[]> = {
  all: ["agents-mcp", "ai-apps", "ai-coding"],
  developers: ["agents-mcp", "ai-coding", "developer-tools", "ai-security"],
  founders: ["ai-apps", "automation", "agents-mcp", "marketing-growth"],
  creators: ["design-media", "ai-apps", "agents-mcp"],
  researchers: ["research-papers", "models-inference", "rag-search"],
  designers: ["design-media", "ai-apps"],
  marketers: ["marketing-growth", "automation", "ai-apps"],
};

export function resolveEffectiveInterests(options: {
  preferencesSet: boolean;
  savedInterests: RadarInterestId[];
  audience: AudienceFilter;
}): RadarInterestId[] {
  if (options.preferencesSet) return options.savedInterests;
  if (options.audience === "all") return options.savedInterests;
  return ROLE_DEFAULT_INTERESTS[options.audience] ?? [];
}

export function getMatchingInterestLabels(
  searchable: string,
  interests: RadarInterestId[],
): string[] {
  if (interests.length === 0) return [];
  const normalized = searchable.toLowerCase();
  return RADAR_INTERESTS
    .filter((interest) =>
      interests.includes(interest.id) &&
      interest.keywords.some((keyword) => normalized.includes(keyword)),
    )
    .map((interest) => interest.label);
}

function matchesSearchableText(searchable: string, interests: RadarInterestId[]): boolean {
  if (interests.length === 0) return true;
  return getMatchingInterestLabels(searchable, interests).length > 0;
}

export function matchesRadarInterests(item: RadarItem, interests: RadarInterestId[]): boolean {
  if (interests.length === 0) return true;

  const searchable = [
    item.title,
    item.description,
    item.readme_summary,
    item.category,
    ...(item.categories ?? []),
    item.agent_type,
    ...(item.agent_types ?? []),
    item.security_type,
    ...(item.security_types ?? []),
    item.language,
    item.license,
    ...(item.topics ?? []),
    ...(item.tags ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return matchesSearchableText(searchable, interests);
}

export function matchesToolInterests(tool: DiscoveredTool, interests: RadarInterestId[]): boolean {
  if (interests.length === 0) return true;

  const searchable = [
    tool.name,
    tool.description,
    ...(tool.categories ?? []),
    ...(tool.signals?.topics ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return matchesSearchableText(searchable, interests);
}

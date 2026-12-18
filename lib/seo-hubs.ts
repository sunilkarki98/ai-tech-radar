import type { DiscoveredTool, ToolDiscoverySourceType } from "@/types/radar";

export type SeoHubDefinition = {
  slug: string;
  label: string;
  description: string;
  itemCount: number;
};

export type SourceHubDefinition = SeoHubDefinition & {
  sourceType: Exclude<ToolDiscoverySourceType, "web">;
};

type CategoryDefinition = Omit<SeoHubDefinition, "itemCount">;

const CATEGORY_DEFINITIONS: CategoryDefinition[] = [
  {
    slug: "developer-tools-infrastructure",
    label: "Developer tools & infrastructure",
    description: "AI developer tools, agent infrastructure, and services for building and operating software.",
  },
  {
    slug: "generative-media",
    label: "Generative media",
    description: "AI apps for creating or editing images, video, audio, and other digital media.",
  },
  {
    slug: "design-ui-ux",
    label: "Design & UI/UX",
    description: "AI products for interface design, wireframes, prototyping, and visual editing workflows.",
  },
  {
    slug: "agent-tools-integrations",
    label: "Agent tools & integrations",
    description: "Frameworks, integrations, and skills that let AI agents use tools and complete workflows.",
  },
  {
    slug: "model-apis-inference",
    label: "Model APIs & inference",
    description: "APIs and inference services for accessing and running AI models.",
  },
  {
    slug: "marketing-growth",
    label: "Marketing & growth",
    description: "AI products for campaign planning, content creation, audience research, and growth work.",
  },
];

const MIN_CATEGORY_TOOLS = 3;
const MIN_SOURCE_TOOLS = 5;

const SOURCE_DEFINITIONS: Omit<SourceHubDefinition, "itemCount">[] = [
  {
    slug: "github",
    label: "GitHub",
    sourceType: "github",
    description: "Public repositories, release history, and project metadata collected from GitHub.",
  },
  {
    slug: "huggingface",
    label: "Hugging Face",
    sourceType: "huggingface",
    description: "Public Hugging Face Spaces and related records you can open and inspect directly.",
  },
  {
    slug: "hacker-news",
    label: "Hacker News",
    sourceType: "hacker_news",
    description: "Show HN launches and discussions. Discussion activity is context, not a quality rating.",
  },
  {
    slug: "product-hunt",
    label: "Product Hunt",
    sourceType: "product_hunt",
    description: "Public Product Hunt launch listings. Inclusion does not imply endorsement.",
  },
];

function toolIdentity(tool: DiscoveredTool): string {
  try {
    const url = new URL(tool.url);
    url.hash = "";
    // Remove trailing slash from pathname for canonical URL comparison
    if (url.pathname.endsWith("/") && url.pathname !== "/") {
      url.pathname = url.pathname.slice(0, -1);
    }
    return url.toString();
  } catch {
    return tool.url.trim();
  }
}

function uniqueTools(tools: DiscoveredTool[]): DiscoveredTool[] {
  const byUrl = new Map<string, DiscoveredTool>();
  for (const tool of tools) {
    if (!byUrl.has(toolIdentity(tool))) byUrl.set(toolIdentity(tool), tool);
  }
  return [...byUrl.values()];
}

function toolsForCategory(tools: DiscoveredTool[], category: string): DiscoveredTool[] {
  return uniqueTools(tools).filter((tool) => tool.categories.includes(category));
}

export function getEligibleToolCategories(tools: DiscoveredTool[]): SeoHubDefinition[] {
  return CATEGORY_DEFINITIONS.flatMap((definition) => {
    const itemCount = toolsForCategory(tools, definition.label).length;
    if (itemCount < MIN_CATEGORY_TOOLS) return [];

    return [{
      ...definition,
      itemCount,
    }];
  });
}

export function getCategoryTools(
  tools: DiscoveredTool[],
  slug: string,
): DiscoveredTool[] | null {
  const definition = CATEGORY_DEFINITIONS.find((entry) => entry.slug === slug);
  if (!definition) return null;

  const matches = toolsForCategory(tools, definition.label);
  return matches.length >= MIN_CATEGORY_TOOLS ? matches : null;
}

function toolsForSource(tools: DiscoveredTool[], sourceType: ToolDiscoverySourceType): DiscoveredTool[] {
  return uniqueTools(tools).filter((tool) =>
    tool.discovery_sources.some((source) => source.type === sourceType),
  );
}

export function getEligibleToolSources(tools: DiscoveredTool[]): SourceHubDefinition[] {
  return SOURCE_DEFINITIONS.flatMap((definition) => {
    const itemCount = toolsForSource(tools, definition.sourceType).length;
    if (itemCount < MIN_SOURCE_TOOLS) return [];

    return [{ ...definition, itemCount }];
  });
}

export function getSourceTools(tools: DiscoveredTool[], slug: string): DiscoveredTool[] | null {
  const definition = SOURCE_DEFINITIONS.find((entry) => entry.slug === slug);
  if (!definition) return null;

  const matches = toolsForSource(tools, definition.sourceType);
  return matches.length >= MIN_SOURCE_TOOLS ? matches : null;
}

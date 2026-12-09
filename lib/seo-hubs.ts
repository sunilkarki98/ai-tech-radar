import type { DiscoveredTool, ToolDiscoverySourceType } from "../types/radar.ts";
import {
  DISCOVERY_CATEGORIES,
  classifyDiscoveryCategory,
  normalizeDiscoveryCategory,
  type DiscoveryCategory,
} from "./discovery-taxonomy.ts";

export type SeoHubDefinition = {
  slug: string;
  label: string;
  description: string;
  itemCount: number;
};

export type SourceHubDefinition = SeoHubDefinition & {
  sourceType: Exclude<ToolDiscoverySourceType, "web">;
};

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

/** Prefer product evidence over a potentially stale legacy category label. */
export function getToolDiscoveryCategory(tool: DiscoveredTool): DiscoveryCategory {
  const evidence = [
    tool.name,
    tool.description,
    ...(tool.signals?.topics ?? []),
  ].join(" ");
  const classified = classifyDiscoveryCategory(evidence);
  const hasEvidence = Boolean(evidence.trim());
  if (hasEvidence) return classified;

  for (const value of tool.categories) {
    const normalized = normalizeDiscoveryCategory(value);
    if (normalized) return normalized;
  }
  return DISCOVERY_CATEGORIES[2];
}

function toolsForCategory(tools: DiscoveredTool[], category: DiscoveryCategory): DiscoveredTool[] {
  return uniqueTools(tools).filter((tool) => getToolDiscoveryCategory(tool).id === category.id);
}

export function getEligibleToolCategories(tools: DiscoveredTool[]): SeoHubDefinition[] {
  return DISCOVERY_CATEGORIES.flatMap((category) => {
    const itemCount = toolsForCategory(tools, category).length;
    if (itemCount < MIN_CATEGORY_TOOLS) return [];

    return [{
      slug: category.slug,
      label: category.label,
      description: category.description,
      itemCount,
    }];
  });
}

export function getCategoryTools(
  tools: DiscoveredTool[],
  slug: string,
): DiscoveredTool[] | null {
  const category = DISCOVERY_CATEGORIES.find((entry) => entry.slug === slug);
  if (!category) return null;

  const matches = toolsForCategory(tools, category);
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

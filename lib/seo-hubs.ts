import { CATEGORIES, CATEGORY_BY_SLUG, type CategoryId } from "./categories.ts";
import type { CatalogEntity } from "./entities.ts";
import type { DiscoveredTool, ToolDiscoverySourceType } from "@/types/radar";

export type SeoHubDefinition = {
  slug: string;
  label: string;
  description: string;
  itemCount: number;
};

export type CategoryHubDefinition = SeoHubDefinition & { id: CategoryId };

export type SourceHubDefinition = SeoHubDefinition & {
  sourceType: Exclude<ToolDiscoverySourceType, "web">;
};

/** Minimum members for a category hub to enter the sitemap. The page
 * itself always works (all 10 categories), even when still small. */
export const MIN_CATEGORY_TOOLS = 3;
const MIN_SOURCE_TOOLS = 5;

/** Pre-migration hub slugs → new category slug, for redirects. */
export const LEGACY_CATEGORY_SLUGS: Record<string, string> = {
  "developer-tools-infrastructure": "coding-developer-tools",
  "generative-media": "images-design",
  "design-ui-ux": "images-design",
  "agent-tools-integrations": "ai-agents-automation",
  "model-apis-inference": "coding-developer-tools",
  "marketing-growth": "writing-marketing",
};

function entitySignal(entity: CatalogEntity): number {
  return Math.max(
    entity.stars ?? 0,
    entity.downloadsAllTime ?? entity.downloads ?? 0,
    (entity.likes ?? 0) * 10,
    (entity.points ?? 0) * 10,
  );
}

/** All 10 visitor categories with real catalog counts (apps+repos+models). */
export function getCategoryHubs(entities: readonly CatalogEntity[]): CategoryHubDefinition[] {
  return CATEGORIES.map((category) => ({
    id: category.id,
    slug: category.slug,
    label: category.label,
    description: category.description,
    itemCount: entities.filter((entity) => entity.categories.includes(category.id)).length,
  }));
}

/** Category hubs with enough members to index (sitemap / hub directory). */
export function getEligibleCategories(
  entities: readonly CatalogEntity[],
): CategoryHubDefinition[] {
  return getCategoryHubs(entities).filter((hub) => hub.itemCount >= MIN_CATEGORY_TOOLS);
}

/** Entities in a category, strongest signal first. Null for unknown slug. */
export function getCategoryEntities(
  entities: readonly CatalogEntity[],
  slug: string,
): CatalogEntity[] | null {
  const category = CATEGORY_BY_SLUG.get(slug);
  if (!category) return null;
  return entities
    .filter((entity) => entity.categories.includes(category.id))
    .sort((a, b) => entitySignal(b) - entitySignal(a));
}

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

import type { DiscoveredTool, RadarItem } from "@/types/radar";

export type TaskCategoryId =
  | "video-production"
  | "image-design"
  | "ui-design"
  | "audio-voice"
  | "agents-mcp"
  | "local-ai"
  | "automation"
  | "app-dev"
  | "research-docs"
  | "marketing-content"
  | "security-testing";

export type CostTier =
  | "open_source_free"
  | "free_tier"
  | "freemium"
  | "paid"
  | "unknown";

export interface TaskDefinition {
  id: TaskCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  capabilities: string[];
  keywords: string[];
}

export declare const TASK_DEFINITIONS: readonly TaskDefinition[];
export declare const COST_TIER_LABELS: Record<CostTier, string>;

export declare function classifyEntityTasks(options: {
  title: string;
  description: string;
  category: string;
  tags?: string[];
  tool?: DiscoveredTool;
  radarItem?: RadarItem;
}): { tasks: TaskCategoryId[]; capabilities: string[] };

export type CoreHeroRole = "developers" | "founders" | "creators";
export type ExtendedAudienceKey = "researchers" | "designers" | "marketers";
export type AudienceKey = CoreHeroRole | ExtendedAudienceKey;
export type AudienceFilter = "all" | AudienceKey;

export interface AudienceEvidence {
  developers?: string[];
  founders?: string[];
  creators?: string[];
  researchers?: string[];
  designers?: string[];
  marketers?: string[];
}

export interface RadarTrendObservation {
  date: string;
  stars: number | null;
  forks: number | null;
}

export interface RadarTrendMetricChange {
  start: number;
  end: number;
  delta: number;
}

export interface RadarTrendWindow {
  from_date: string;
  to_date: string;
  elapsed_days: number;
  stars: RadarTrendMetricChange | null;
  forks: RadarTrendMetricChange | null;
}

export interface RadarProjectTrend {
  title: string;
  url: string;
  first_observed: string;
  latest_observed: string;
  observations: RadarTrendObservation[];
  change_7d: RadarTrendWindow | null;
  change_30d: RadarTrendWindow | null;
}

export interface DemoTrendObservation {
  date: string;
  likes: number | null;
}

export interface DemoTrendWindow {
  from_date: string;
  to_date: string;
  elapsed_days: number;
  likes: RadarTrendMetricChange | null;
}

export interface DemoTrendRecord {
  name: string;
  url: string;
  category: string;
  first_observed: string;
  latest_observed: string;
  observations: DemoTrendObservation[];
  change_7d: DemoTrendWindow | null;
  change_30d: DemoTrendWindow | null;
}

export type AppTrendMetric = "likes" | "points" | "stars";

export interface AppTrendObservation {
  date: string;
  likes: number | null;
  points: number | null;
  stars: number | null;
}

export interface AppTrendWindow {
  from_date: string;
  to_date: string;
  elapsed_days: number;
  likes: RadarTrendMetricChange | null;
  points: RadarTrendMetricChange | null;
  stars: RadarTrendMetricChange | null;
}

export interface AppTrendRecord {
  name: string;
  url: string;
  category: string;
  description: string;
  metric: AppTrendMetric;
  source_types: string[];
  first_observed: string;
  latest_observed: string;
  observations: AppTrendObservation[];
  change_7d: AppTrendWindow | null;
  change_30d: AppTrendWindow | null;
}

export interface ModelTrendObservation {
  date: string;
  downloads: number | null;
}

export interface ModelTrendWindow {
  from_date: string;
  to_date: string;
  elapsed_days: number;
  downloads: RadarTrendMetricChange | null;
}

export interface ModelTrendRecord {
  name: string;
  url: string;
  pipeline_tag: string | null;
  description: string | null;
  downloads_30d: number | null;
  likes: number | null;
  tags: string[];
  first_observed: string;
  latest_observed: string;
  observations: ModelTrendObservation[];
  change_7d: ModelTrendWindow | null;
  change_30d: ModelTrendWindow | null;
}

export type OpenRouterTrendPeriod = "day" | "week" | "month";
export type OpenRouterTrendStatus = "available" | "partial" | "unavailable" | "unconfigured";

export interface OpenRouterUsageRow {
  id: string;
  name: string;
  url: string;
  rank: number;
  total_tokens: string;
  total_requests?: number;
  previous_total_tokens?: string;
  delta_tokens?: string;
  growth_percent?: number;
}

export interface OpenRouterPeriodData {
  start_date: string;
  end_date: string;
  comparison_start_date?: string;
  comparison_end_date?: string;
  as_of: string | null;
  rows: OpenRouterUsageRow[];
}

export interface OpenRouterTrendsReport {
  schema_version: number;
  generated_at: string;
  status: OpenRouterTrendStatus;
  as_of: string | null;
  errors: string[];
  apps: Partial<Record<OpenRouterTrendPeriod, OpenRouterPeriodData>>;
  models: Partial<Record<OpenRouterTrendPeriod, OpenRouterPeriodData>>;
  app_attribution: string | null;
  model_attribution: string | null;
}

export interface RadarTrendsReport {
  schema_version: number;
  generated_at: string;
  coverage: {
    snapshot_days: number;
    start_date: string | null;
    end_date: string | null;
    retention_days: number;
    repositories_tracked: number;
  };
  minimum_window_days: {
    "7d": number;
    "30d": number;
  };
  projects: RadarProjectTrend[];
  demo_trends?: {
    snapshot_days: number;
    start_date: string | null;
    end_date: string | null;
    demos_tracked: number;
    demos: DemoTrendRecord[];
  };
  app_trends?: {
    snapshot_days: number;
    start_date: string | null;
    end_date: string | null;
    apps_tracked: number;
    apps: AppTrendRecord[];
  };
  model_trends?: {
    snapshot_days: number;
    start_date: string | null;
    end_date: string | null;
    models_tracked: number;
    models: ModelTrendRecord[];
  };
  openrouter_trends?: OpenRouterTrendsReport;
}

export interface DuplicateReview {
  group: string;
  reason: string;
  related_repositories: string[];
}

export interface RadarItem {
  title: string;
  url: string;
  category: string;
  /** Semantic product/project topic; distinct from the collector section label. */
  technology_category?: string;
  description?: string;
  /** Opening overview extracted from the project's own README. */
  readme_summary?: string;
  score?: number | null;
  breakout_score?: number | null;
  cross_source_signals?: string[];
  stars?: number;
  forks?: number;
  watchers?: number;
  language?: string;
  license?: string;
  topics?: string[];
  tags?: string[];
  created?: string;
  updated?: string;
  pushed_at?: string;
  published_at?: string;
  points?: number;
  comments?: number;
  likes?: number;
  meta?: string;
  signals?: string[];
  discussion_url?: string;
  external_url?: string;
  homepage?: string;
  latest_release_tag?: string;
  latest_release_published_at?: string;
  latest_release_age_days?: number;
  latest_release_url?: string;
  latest_release_prerelease?: boolean;
  release_lookup_status?: "found" | "no_published_release" | "unavailable";
  sdk?: string;
  runtime_stage?: string;
  filter_tags?: string[];
  audience_evidence?: AudienceEvidence;
  categories?: string[];
  agent_ecosystem?: boolean;
  agent_type?: string;
  agent_types?: string[];
  security_ecosystem?: boolean;
  security_type?: string;
  security_types?: string[];
  maintenance_status?: "Recently active" | "Low recent activity" | "Stale (1y+)" | "Unknown" | "Archived";
  maintenance_days?: number | null;
  duplicate_review?: DuplicateReview;
}

export interface RadarSection {
  name: string;
  items: RadarItem[];
}

export interface RadarReport {
  schema_version?: number;
  date: string;
  collected_at: string;
  total: number;
  score_max: number;
  score_note?: string;
  sources_unavailable: string[];
  top_discoveries: RadarItem[];
  sections: RadarSection[];
  items: RadarItem[];
  trends?: RadarTrendsReport | null;
}

export type ToolDiscoverySourceType =
  | "github"
  | "hacker_news"
  | "huggingface"
  | "product_hunt"
  | "web";

export interface ToolDiscoverySource {
  type: ToolDiscoverySourceType;
  url?: string | null;
  published_at?: string;
  repository_created_at?: string;
}

export interface DiscoveredTool {
  name: string;
  description: string;
  url: string;
  /** Locally cached app icon, refreshed by the daily tool collector. */
  icon_url?: string;
  categories: string[];
  published_at?: string | null;
  repository_created_at?: string | null;
  discovery_sources: ToolDiscoverySource[];
  source_urls?: string[];
  signals?: {
    stars?: number;
    forks?: number;
    points?: number;
    comments?: number;
    likes?: number;
    updated_at?: string;
    latest_update?: string;
    latest_update_url?: string;
    topics?: string[];
  };
  verification: {
    status: "verified";
    method: string;
    verified_at: string;
  };
}

export interface ToolDiscoveryReport {
  schema_version: number;
  generated_at: string;
  total: number;
  sources: {
    name: string;
    status: "available" | "partial";
  }[];
  sources_unavailable: string[];
  verification_note: string;
  items: DiscoveredTool[];
}

export type NewsCategory = "AI Labs" | "Engineering" | "Industry News" | "Community";

export interface NewsArticle {
  id: string;
  title: string;
  url: string;
  summary: string;
  published_at: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  category: NewsCategory;
  author?: string;
  points?: number;
  comments?: number;
  discussionUrl?: string;
}

export interface NewsReport {
  schema_version: number;
  generated_at: string;
  total: number;
  sources: {
    id: string;
    name: string;
    category: NewsCategory;
    url: string;
    status: "available" | "unavailable";
  }[];
  sources_unavailable: string[];
  items: NewsArticle[];
}

export interface RadarDispatchItem {
  title: string;
  summary: string;
  sourceHref: string;
  externalUrl: string;
  kind: "repo" | "paper" | "discussion";
  categoryLabel: string;
  releaseTag?: string;
  stars?: number;
  likes?: number;
  points?: number;
}

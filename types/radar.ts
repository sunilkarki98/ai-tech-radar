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

export interface OpenRouterModelMetadata {
  id: string;
  canonical_slug?: string | null;
  name?: string | null;
  description?: string | null;
  context_length?: number | null;
  architecture?: {
    modality?: string | null;
    input_modalities?: string[];
    output_modalities?: string[];
    tokenizer?: string | null;
  } | null;
  pricing?: {
    prompt?: string | null;
    completion?: string | null;
    input_cache_read?: string | null;
  } | null;
  top_provider?: {
    context_length?: number | null;
    max_completion_tokens?: number | null;
    is_moderated?: boolean | null;
  } | null;
  supported_parameters?: string[];
  is_open_weight?: boolean;
  hugging_face_id?: string | null;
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
  /** Public catalogue metadata for models present in the usage rankings. */
  model_metadata?: OpenRouterModelMetadata[];
  model_metadata_fetched_at?: string | null;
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
  | "openrouter"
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

export type NewsCategory =
  | "AI Labs"
  | "Engineering"
  | "Industry News"
  | "Community"
  | "Research Papers";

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

// ============================================================================
// My Toolkit Types
// ============================================================================

/** User-facing status for any saved entry in My Toolkit. */
export type ToolkitStatus = "Considering" | "Testing" | "Using" | "Integrated";

/** Result of checking a model for updates (HF revision or OpenRouter metrics). */
export interface ModelCheckResult {
  checkedAt: string;
  // For Hugging Face: revision changed, new metadata
  revisionChanged?: boolean;
  currentRevision?: string;
  previousRevision?: string;
  // For OpenRouter: usage metrics from latest report
  tokenUsage?: number;
  asOf?: string; // Report generated_at
  // Common
  error?: string;

  // Extended fields used by watchlist checker for all target types
  targetKind?: "github" | "huggingface_space" | "huggingface_model" | "openrouter_model" | "web_app";
  targetId?: string;
  canonicalUrl?: string;
  hasUpdate?: boolean;
  updateType?: "none" | "new_release" | "new_commits" | "content_changed" | "model_updated";
  currentSha?: string | null;
  previousSha?: string | null;
  latestReleaseTag?: string | null;
  latestReleaseUrl?: string | null;
  latestReleasePublishedAt?: string | null;
  latestCommitDate?: string | null;
  summary?: string;
  raw?: Record<string, unknown>;
}

/** A saved AI model entry (Hugging Face or OpenRouter) in My Toolkit. */
export interface SavedModel {
  id: string; // e.g., "hf:Qwen/Qwen3-32B" or "openrouter:openai/gpt-4o"
  type: "huggingface" | "openrouter";
  modelId: string; // HF repo ID or OpenRouter model slug
  name: string;
  description?: string;
  url: string; // Canonical URL (HF or OpenRouter)
  icon_url?: string;
  tags?: string[]; // Model tags/categories
  // Toolkit metadata
  status: ToolkitStatus;
  purpose?: string; // User's note: why they saved it
  integrationLocation?: string; // Where it's used (e.g., "home lab", "production API")
  addedAt: string; // ISO timestamp
  lastCheckedAt?: string; // Last update check
  lastCheckResult?: ModelCheckResult; // Latest check result
}

/** Extended saved item with toolkit metadata (apps/repos). */
export interface SavedRadarItem extends RadarItem {
  status: ToolkitStatus;
  purpose?: string;
  integrationLocation?: string;
  addedAt: string;
  lastCheckedAt?: string;
  lastCheckResult?: {
    checkedAt: string;
    hasUpdate?: boolean;
    releaseTag?: string;
    releaseUrl?: string;
    activitySummary?: string;
    error?: string;
  };
}

/** Extended saved tool with toolkit metadata. */
export interface SavedDiscoveredTool extends DiscoveredTool {
  status: ToolkitStatus;
  purpose?: string;
  integrationLocation?: string;
  addedAt: string;
  lastCheckedAt?: string;
  lastCheckResult?: {
    checkedAt: string;
    hasUpdate?: boolean;
    updateSummary?: string;
    error?: string;
  };
}

/** Saved workflow entry in My Toolkit. */
export interface SavedWorkflowEntry {
  slug: string;
  status: ToolkitStatus;
  purpose?: string;
  integrationLocation?: string;
  addedAt: string;
}

/** Custom user-defined collection in My Toolkit. */
export interface ToolkitCollection {
  id: string;
  name: string;
  createdAt: string;
}

/** Union of all savable entry types in My Toolkit. */
export type ToolkitEntry = SavedRadarItem | SavedDiscoveredTool | SavedModel;

/** Type filter for My Toolkit views. */
export type ToolkitTypeFilter = "all" | "apps" | "repositories" | "models" | "workflows";

/** Status filter for My Toolkit views. */
export type ToolkitStatusFilter = "all" | ToolkitStatus;

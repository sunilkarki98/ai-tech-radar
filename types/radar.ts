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
  detailHref: string;
  externalUrl: string;
  kind: "repo" | "paper" | "discussion";
  categoryLabel: string;
  releaseTag?: string;
  stars?: number;
  likes?: number;
  points?: number;
}

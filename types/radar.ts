export type AudienceKey = "developers" | "founders" | "creators";
export type AudienceFilter = "all" | AudienceKey;

export interface AudienceEvidence {
  developers?: string[];
  founders?: string[];
  creators?: string[];
}

export interface RadarItem {
  title: string;
  url: string;
  category: string;
  description?: string;
  /** Opening overview extracted from the project's own README. */
  readme_summary?: string;
  score?: number | null;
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
}
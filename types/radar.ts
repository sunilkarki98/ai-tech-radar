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
  score?: number | null;
  stars?: number;
  forks?: number;
  language?: string;
  license?: string;
  topics?: string[];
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
  audience_evidence?: AudienceEvidence;
  categories?: string[];
}

export interface RadarSection {
  name: string;
  items: RadarItem[];
}

export interface RadarReport {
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
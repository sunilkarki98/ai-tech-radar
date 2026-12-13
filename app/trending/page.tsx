import { Suspense } from "react";
import type { Metadata } from "next";
import { TrendingPageClient } from "@/components/trending/TrendingPageClient";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import type { RadarReport, RadarItem, RadarTrendsReport, RadarSection } from "@/types/radar";
import type { ToolDiscoveryReport } from "@/types/radar";

interface TrendingRadarData {
  trends: RadarTrendsReport | null;
  items: Array<{
    id: string;
    title: string;
    description: string;
    url: string;
    category: string;
    language?: string;
    license?: string;
    stars: number;
    forks: number;
    lastPush: string;
    topics: string[];
    readme?: string;
    source: string;
    sourceUrl: string;
    collectedAt: string;
    score?: number;
    deltaStars?: number;
    growthPercent?: number;
    breakoutScore?: number;
    releaseTag?: string;
    releaseAgeDays?: number;
    releaseDate?: string;
    releaseUrl?: string;
    primary_category?: string;
    audience?: string[];
    is_new?: boolean;
    is_updated?: boolean;
    watchers?: number;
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
    audience_evidence?: Record<string, string[]>;
    categories?: string[];
    agent_ecosystem?: boolean;
    agent_type?: string;
    agent_types?: string[];
    security_ecosystem?: boolean;
    security_type?: string;
    security_types?: string[];
    maintenance_status?: "Recently active" | "Low recent activity" | "Stale (1y+)" | "Unknown" | "Archived";
    maintenance_days?: number | null;
  }>;
  toolsReport: ToolDiscoveryReport | null;
}

function convertToRadarReport(data: TrendingRadarData): RadarReport {
  return {
    schema_version: data.trends?.schema_version ?? 1,
    date: new Date().toISOString().split("T")[0],
    collected_at: data.trends?.generated_at ?? new Date().toISOString(),
    total: data.items.length,
    score_max: 0,
    sources_unavailable: [],
    top_discoveries: [],
    sections: data.trends ? [
      {
        name: "Trending",
        items: data.trends.projects.map((p) => ({
          id: p.url,
          title: p.title,
          url: p.url,
          category: "Trending",
          description: "",
        })),
      },
    ] : [],
    items: data.items.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      url: item.url,
      category: item.category,
      language: item.language,
      license: item.license,
      stars: item.stars,
      forks: item.forks,
      last_push: item.lastPush,
      topics: item.topics,
      readme: item.readme,
      source: item.source,
      source_url: item.sourceUrl,
      collected_at: item.collectedAt,
      score: item.score ?? 0,
      delta_stars: item.deltaStars ?? null,
      growth_percent: item.growthPercent ?? null,
      breakout_score: item.breakoutScore ?? null,
      latest_release_tag: item.releaseTag ?? undefined,
      latest_release_age_days: item.releaseAgeDays ?? undefined,
      latest_release_date: item.releaseDate ?? null,
      latest_release_url: item.releaseUrl ?? undefined,
      primary_category: item.primary_category ?? item.category,
      audience: item.audience ?? [],
      is_new: item.is_new ?? false,
      is_updated: item.is_updated ?? false,
      watchers: item.watchers,
      created: item.created,
      updated: item.updated,
      pushed_at: item.pushed_at,
      published_at: item.published_at,
      points: item.points,
      comments: item.comments,
      likes: item.likes,
      meta: item.meta,
      signals: item.signals,
      discussion_url: item.discussion_url,
      external_url: item.external_url,
      homepage: item.homepage,
      latest_release_published_at: item.latest_release_published_at,
      latest_release_prerelease: item.latest_release_prerelease,
      release_lookup_status: item.release_lookup_status,
      sdk: item.sdk,
      runtime_stage: item.runtime_stage,
      filter_tags: item.filter_tags,
      audience_evidence: item.audience_evidence,
      categories: item.categories,
      agent_ecosystem: item.agent_ecosystem,
      agent_type: item.agent_type,
      agent_types: item.agent_types,
      security_ecosystem: item.security_ecosystem,
      security_type: item.security_type,
      security_types: item.security_types,
      maintenance_status: item.maintenance_status,
      maintenance_days: item.maintenance_days,
    })),
    trends: data.trends
      ? {
          schema_version: data.trends.schema_version,
          generated_at: data.trends.generated_at,
          coverage: data.trends.coverage,
          minimum_window_days: data.trends.minimum_window_days,
          projects: data.trends.projects.map((p) => ({
            ...p,
            observations: p.observations.slice(-30),
          })),
          model_trends: data.trends.model_trends
            ? {
                ...data.trends.model_trends,
                models: data.trends.model_trends.models.map((model) => ({
                  ...model,
                  observations: model.observations.slice(-30),
                })),
              }
            : undefined,
          openrouter_trends: data.trends.openrouter_trends,
        }
      : undefined,
  };
}

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Trending Apps, Repos & AI Models",
  description:
    "See which apps, GitHub repositories, and Hugging Face models are gaining attention today, this week, and this month.",
  alternates: { canonical: "/trending" },
  openGraph: {
    title: "AI Tech Radar — Trending Apps, Repos & Models",
    description: "Apps, GitHub repositories, and Hugging Face models ranked by recent growth.",
    url: "/trending",
    type: "website",
  },
};

async function fetchTrendingData(): Promise<TrendingRadarData | null> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  try {
    const response = await fetch(`${baseUrl}/api/radar/trending`, {
      next: { revalidate: 300 },
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
}

export default async function TrendingPage() {
  const data = await fetchTrendingData();

  if (!data) {
    return (
      <Suspense fallback={<WorkspaceLoading title="Trending in AI" status="Loading trend data…" activePage="trending" />}>
        <TrendingPageClient radarReport={null} toolsReport={null} />
      </Suspense>
    );
  }

  const radarReport = convertToRadarReport(data);

  return (
    <Suspense fallback={<WorkspaceLoading title="Trending in AI" status="Loading trend data…" activePage="trending" />}>
      <TrendingPageClient radarReport={radarReport} toolsReport={data.toolsReport} />
    </Suspense>
  );
}
import { Suspense } from "react";
import type { Metadata } from "next";
import { TrendingPageView } from "@/components/trending/trending-page";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import type { RouteSearchParams } from "@/lib/route-search-params";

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

export default async function TrendingPage({
  searchParams,
}: {
  searchParams: Promise<RouteSearchParams>;
}) {
  const [radarReport, toolsReport, resolvedSearchParams] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
    searchParams,
  ]);

  return (
    <Suspense fallback={<WorkspaceLoading title="Trending in AI" status="Loading trend data…" activePage="trending" />}>
      <TrendingPageView
        radarReport={radarReport}
        toolsReport={toolsReport}
        initialSearchParams={resolvedSearchParams}
      />
    </Suspense>
  );
}

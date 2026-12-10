import { Suspense } from "react";
import type { Metadata } from "next";
import { TrendingPageView } from "@/components/trending/trending-page";
import { getRadarReport, slimRadarReportForClient } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";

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

export default async function TrendingPage() {
  const [radarReport, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);

  return (
    <Suspense fallback={<WorkspaceLoading title="Trending in AI" status="Loading trend data…" activePage="trending" />}>
      <TrendingPageView
        radarReport={slimRadarReportForClient(radarReport, { includeFullTrends: true })}
        toolsReport={toolsReport}
      />
    </Suspense>
  );
}

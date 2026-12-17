import { Suspense } from "react";
import type { Metadata } from "next";
import { ExplorePageView } from "@/components/explore/explore-page";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import { getRadarReport, slimRadarReportForClient } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Search the Radar — AI Apps, Repos & Models",
  description:
    "Search source-checked AI apps, open-source repositories, and Hugging Face & OpenRouter models — ranked by relevance or all-time popularity.",
  alternates: { canonical: "/explore" },
  openGraph: {
    title: "Search the Radar — AI Apps, Repos & Models — AI Tech Radar",
    description:
      "Search source-checked AI apps, open-source repositories, and Hugging Face & OpenRouter models — ranked by relevance or all-time popularity.",
    url: "/explore",
    type: "website",
  },
};

export default async function ExplorePage() {
  const [radarReport, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);

  return (
    <Suspense fallback={<WorkspaceLoading title="Search the radar" status="Loading the index…" activePage="explore" />}>
      <ExplorePageView
        radarReport={slimRadarReportForClient(radarReport, { includeFullTrends: true })}
        toolsReport={toolsReport}
      />
    </Suspense>
  );
}

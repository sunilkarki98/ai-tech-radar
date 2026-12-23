import { Suspense } from "react";
import type { Metadata } from "next";
import { ExplorePageView } from "@/components/explore/explore-page";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import { getRadarReport, slimRadarReportForClient } from "@/lib/radar";
import { buildShareMetadata } from "@/lib/sharing";
import { getToolsReport } from "@/lib/tool-discovery";
import type { RouteSearchParams } from "@/lib/route-search-params";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Search the Radar — AI Apps, Repos & Models",
  description:
    "Search source-checked AI apps, open-source repositories, and Hugging Face & OpenRouter models — ranked by relevance or all-time popularity.",
  alternates: { canonical: "/explore" },
  ...buildShareMetadata({
    title: "Search the Radar — AI Apps, Repos & Models — AI Tech Radar",
    description:
      "Search source-checked AI apps, open-source repositories, and Hugging Face & OpenRouter models — ranked by relevance or all-time popularity.",
    url: "/explore",
  }),
};

type ExplorePageProps = {
  searchParams: Promise<RouteSearchParams>;
};

export default async function ExplorePage({ searchParams }: ExplorePageProps) {
  const [radarReport, toolsReport, resolvedSearchParams] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
    searchParams,
  ]);

  return (
    <Suspense fallback={<WorkspaceLoading title="Search the radar" status="Loading the index…" activePage="explore" />}>
      <ExplorePageView
        radarReport={slimRadarReportForClient(radarReport, { includeFullTrends: true })}
        toolsReport={toolsReport}
        initialSearchParams={resolvedSearchParams}
      />
    </Suspense>
  );
}

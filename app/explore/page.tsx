import { Suspense } from "react";
import type { Metadata } from "next";
import { ExplorePageView } from "@/components/explore/explore-page";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import type { RouteSearchParams } from "@/lib/route-search-params";

export const metadata: Metadata = {
  title: "Explore AI Apps, Projects & Papers",
  description:
    "Search source-checked AI apps, open-source projects, and research papers in one source-linked discovery feed.",
  alternates: { canonical: "/explore" },
  openGraph: {
    title: "Explore AI Apps, Projects & Papers — AI Tech Radar",
    description:
      "Search source-checked AI apps, open-source projects, and research papers in one source-linked discovery feed.",
    url: "/explore",
    type: "website",
  },
};

export default async function ExplorePage({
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
    <Suspense fallback={<WorkspaceLoading title="Explore apps, projects, and papers" status="Loading discoveries…" activePage="explore" />}>
      <ExplorePageView
        radarReport={radarReport}
        toolsReport={toolsReport}
        initialSearchParams={resolvedSearchParams}
      />
    </Suspense>
  );
}

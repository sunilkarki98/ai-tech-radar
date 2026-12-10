import { Suspense } from "react";
import type { Metadata } from "next";
import { ExplorePageView } from "@/components/explore/explore-page";
import { getRadarReport, slimRadarReportForClient } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Explore AI Apps, Repos & Models",
  description:
    "Search source-checked AI apps, open-source repositories, and Hugging Face & OpenRouter AI models in one discovery catalog.",
  alternates: { canonical: "/explore" },
  openGraph: {
    title: "Explore AI Apps, Repos & Models — AI Tech Radar",
    description:
      "Search source-checked AI apps, open-source repositories, and Hugging Face & OpenRouter AI models in one discovery catalog.",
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
    <Suspense fallback={<WorkspaceLoading title="Explore apps, repos, and models" status="Loading discoveries…" activePage="explore" />}>
      <ExplorePageView
        radarReport={slimRadarReportForClient(radarReport, { includeExploreModels: true })}
        toolsReport={toolsReport}
      />
    </Suspense>
  );
}

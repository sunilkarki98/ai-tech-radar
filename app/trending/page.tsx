import { Suspense } from "react";
import type { Metadata } from "next";
import { TrendingPageView } from "@/components/trending/trending-page";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import { getRadarReport, slimRadarReportForClient } from "@/lib/radar";
import { buildShareMetadata } from "@/lib/sharing";
import { getToolsReport } from "@/lib/tool-discovery";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Trending AI Apps, Repos & Models",
  description:
    "What’s moving now: observed growth and platform usage for AI apps, open-source repositories, and Hugging Face & OpenRouter models.",
  alternates: { canonical: "/trending" },
  ...buildShareMetadata({
    title: "Trending AI Apps, Repos & Models — AI Tech Radar",
    description:
      "Compare observed growth and platform usage for AI apps, open-source repositories, and Hugging Face & OpenRouter models.",
    url: "/trending",
  }),
};

export default async function TrendingPage() {
  const [radarReport, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);

  return (
    <Suspense
      fallback={
        <WorkspaceLoading
          title="What’s moving now?"
          status="Loading momentum rankings…"
          activePage="trending"
        />
      }
    >
      <TrendingPageView
        radarReport={slimRadarReportForClient(radarReport, { trendScope: "leaderboards" })}
        toolsReport={toolsReport}
      />
    </Suspense>
  );
}

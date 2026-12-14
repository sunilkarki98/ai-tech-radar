import { Suspense } from "react";
import type { Metadata } from "next";
import { ExplorePageView } from "@/components/explore/explore-page";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import { getRadarReport, slimRadarReportForClient } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Explore AI Apps, Repos & Models",
  description:
    "Search source-checked AI apps, open-source repositories, momentum rankings, and Hugging Face & OpenRouter AI models in one discovery catalog.",
  alternates: { canonical: "/explore" },
  openGraph: {
    title: "Explore AI Apps, Repos & Models — AI Tech Radar",
    description:
      "Search source-checked AI apps, open-source repositories, momentum rankings, and Hugging Face & OpenRouter AI models in one discovery catalog.",
    url: "/explore",
    type: "website",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Explore AI Apps, Repos & Models — AI Tech Radar" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Explore AI Apps, Repos & Models — AI Tech Radar",
    description:
      "Search source-checked AI apps, open-source repositories, momentum rankings, and Hugging Face & OpenRouter AI models in one discovery catalog.",
    images: ["/opengraph-image"],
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
        radarReport={slimRadarReportForClient(radarReport, { includeFullTrends: true })}
        toolsReport={toolsReport}
      />
    </Suspense>
  );
}

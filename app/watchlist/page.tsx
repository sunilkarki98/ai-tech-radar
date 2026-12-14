import { Suspense } from "react";
import type { Metadata } from "next";
import { ToolkitWorkspace } from "@/components/toolkit/toolkit-workspace";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import { getRadarReport, slimRadarReportForClient } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Watchlist",
  description:
    "Save AI apps, open-source repositories, and models. Organize your toolkit with status notes and custom collections, and check app and repository updates.",
  alternates: { canonical: "/watchlist" },
  openGraph: {
    title: "Watchlist — AI Tech Radar",
    description:
      "Save AI apps, open-source repositories, and models. Organize your toolkit with status notes and custom collections, and check app and repository updates.",
    url: "/watchlist",
    type: "website",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Watchlist — AI Tech Radar" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Watchlist — AI Tech Radar",
    description:
      "Save AI apps, open-source repositories, and models. Organize your toolkit with status notes and custom collections, and check app and repository updates.",
    images: ["/opengraph-image"],
  },
  robots: { index: false, follow: false },
};

export default async function WatchlistPage() {
  const [radarReport, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);

  return (
    <Suspense
      fallback={
        <WorkspaceLoading
          title="Watchlist"
          status="Loading your saved apps, repositories, and models…"
          activePage="watchlist"
        />
      }
    >
      <ToolkitWorkspace
        radarReport={slimRadarReportForClient(radarReport, { includeExploreModels: true })}
        toolsReport={toolsReport}
      />
    </Suspense>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import { RadarDashboard } from "@/components/dashboard/radar-dashboard";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import { getRadarReport, slimRadarReportForClient } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Watchlist",
  description: "Follow saved AI apps and open-source projects and review their latest changes.",
  alternates: { canonical: "/watchlist" },
  robots: { index: false, follow: false },
};

export default async function WatchlistPage() {
  const [report, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);
  return (
    <Suspense fallback={<WorkspaceLoading title="Watchlist" status="Loading your saved apps and projects…" activePage="watchlist" />}>
      <RadarDashboard
        initialReport={slimRadarReportForClient(report, { includeTopDiscoveries: true })}
        initialToolsReport={toolsReport}
        isWatchlistRoute
      />
    </Suspense>
  );
}

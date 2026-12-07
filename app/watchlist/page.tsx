import { Suspense } from "react";
import type { Metadata } from "next";
import { RadarDashboard } from "@/components/dashboard/radar-dashboard";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";
import type { RouteSearchParams } from "@/lib/route-search-params";

export const metadata: Metadata = {
  title: "Watchlist",
  description: "Follow saved AI apps and open-source projects and review their latest changes.",
  alternates: { canonical: "/watchlist" },
  robots: { index: false, follow: false },
};

export default async function WatchlistPage({
  searchParams,
}: {
  searchParams: Promise<RouteSearchParams>;
}) {
  const [report, toolsReport, resolvedSearchParams] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
    searchParams,
  ]);
  return (
    <Suspense fallback={<WorkspaceLoading title="Watchlist" status="Loading your saved apps and projects…" activePage="watchlist" />}>
      <RadarDashboard
        initialReport={report}
        initialToolsReport={toolsReport}
        initialSearchParams={resolvedSearchParams}
        isWatchlistRoute
      />
    </Suspense>
  );
}

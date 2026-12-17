import { Suspense } from "react";
import type { Metadata } from "next";
import { ToolkitWorkspace } from "@/components/toolkit/toolkit-workspace";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import { getRadarReport, slimRadarReportForClient } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "My Toolkit — Saved AI Tools, Repositories & Models",
  description:
    "My Toolkit: saved AI tools, open-source repositories, and AI models with status notes and custom collections.",
  alternates: { canonical: "/watchlist" },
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
          title="My Toolkit"
          status="Loading your saved tools, models, and repositories…"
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

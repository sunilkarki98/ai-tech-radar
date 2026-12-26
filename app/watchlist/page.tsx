import { Suspense } from "react";
import type { Metadata } from "next";
import { ToolkitWorkspace } from "@/components/toolkit/toolkit-workspace";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import { buildCatalogEntities } from "@/lib/entities";
import { getRadarReport, slimRadarReportForClient } from "@/lib/radar";
import { buildSinceCandidates } from "@/lib/since-candidates";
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

  const catalogEntities = buildCatalogEntities({
    tools: toolsReport?.items ?? [],
    items: radarReport?.items ?? [],
    modelTrends: radarReport?.trends?.model_trends?.models ?? [],
    openRouterTrends: radarReport?.trends?.openrouter_trends,
    includeCuratedApps: true,
  });
  const sinceCandidates = buildSinceCandidates(catalogEntities, radarReport?.trends);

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
        radarReport={slimRadarReportForClient(radarReport, { trendScope: "catalog" })}
        toolsReport={toolsReport}
        sinceCandidates={sinceCandidates.newCandidates}
        savedSignals={sinceCandidates.savedSignals}
      />
    </Suspense>
  );
}

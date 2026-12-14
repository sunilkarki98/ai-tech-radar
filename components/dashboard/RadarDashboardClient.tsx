"use client";

import dynamic from "next/dynamic";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import type { RadarReport } from "@/types/radar";
import type { ToolDiscoveryReport } from "@/types/radar";

type RadarDashboardProps = {
  initialReport: RadarReport | null;
  initialToolsReport: ToolDiscoveryReport | null;
  isWatchlistRoute: boolean;
};

export const RadarDashboardClient = dynamic<
  RadarDashboardProps
>(
  () => import("@/components/dashboard/radar-dashboard").then((m) => m.RadarDashboard),
  {
    ssr: false,
    loading: () => (
      <WorkspaceLoading title="Watchlist" status="Loading your saved apps and projects…" activePage="watchlist" />
    ),
  },
);
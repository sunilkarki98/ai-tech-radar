"use client";

import dynamic from "next/dynamic";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import type { RadarReport } from "@/types/radar";
import type { ToolDiscoveryReport } from "@/types/radar";

type TrendingPageViewProps = {
  radarReport: RadarReport | null;
  toolsReport: ToolDiscoveryReport | null;
};

export const TrendingPageClient = dynamic<
  TrendingPageViewProps
>(
  () => import("@/components/trending/trending-page").then((m) => m.TrendingPageView),
  {
    ssr: false,
    loading: () => (
      <WorkspaceLoading title="Trending in AI" status="Loading trend data…" activePage="trending" />
    ),
  },
);
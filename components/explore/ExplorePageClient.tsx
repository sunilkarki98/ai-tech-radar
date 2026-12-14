"use client";

import dynamic from "next/dynamic";
import { WorkspaceLoading } from "@/components/ui/workspace-loading";
import type { RadarReport } from "@/types/radar";
import type { ToolDiscoveryReport } from "@/types/radar";

type ExplorePageViewProps = {
  radarReport: RadarReport | null;
  toolsReport: ToolDiscoveryReport | null;
};

export const ExplorePageClient = dynamic<
  ExplorePageViewProps
>(
  () => import("@/components/explore/explore-page").then((m) => m.ExplorePageView),
  {
    ssr: false,
    loading: () => (
      <WorkspaceLoading title="Explore apps, repos, and models" status="Loading discoveries…" activePage="explore" />
    ),
  },
);
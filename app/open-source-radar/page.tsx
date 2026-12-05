import { Suspense } from "react";
import type { Metadata } from "next";
import OpenSourceRadarLoading from "@/app/open-source-radar/loading";
import { RadarDashboard } from "@/components/dashboard/radar-dashboard";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";

export const metadata: Metadata = {
  title: "Open-Source Radar — AI repositories and research papers",
  description:
    "Explore open-source AI repositories, recent releases, MCP servers, agent security projects, and daily papers with source-backed engineering signals.",
  alternates: {
    canonical: "/open-source-radar",
  },
  openGraph: {
    title: "AI Tech Radar — Open-Source Radar",
    description:
      "Explore open-source AI repositories, releases, repo-linked discussions, and daily research papers from their original sources.",
    url: "/open-source-radar",
    type: "website",
  },
};

export default async function DashboardPage() {
  const [report, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);

  return (
    <Suspense fallback={<OpenSourceRadarLoading />}>
      <RadarDashboard initialReport={report} initialToolsReport={toolsReport} />
    </Suspense>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import DashboardLoading from "@/app/dashboard/loading";
import { RadarDashboard } from "@/components/dashboard/radar-dashboard";
import { getRadarReport } from "@/lib/radar";

export const metadata: Metadata = {
  title: "AI tools and open-source project discovery",
  description:
    "Explore useful AI tools, open-source projects, recent releases, technical discussions and live demos. Compare source-backed signals for developers, founders and creators.",
  alternates: {
    canonical: "/dashboard",
  },
  openGraph: {
    title: "AI Tech Radar — Discovery workspace",
    description:
      "Explore AI tools, open-source projects, releases, technical discussions and demos from their original sources.",
    url: "/dashboard",
    type: "website",
  },
};

export default async function DashboardPage() {
  const report = await getRadarReport();

  return (
    <Suspense fallback={<DashboardLoading />}>
      <RadarDashboard initialReport={report} />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { RadarDashboard } from "@/components/dashboard/radar-dashboard";
import { getRadarReport } from "@/lib/radar";

export const metadata: Metadata = {
  title: "Discovery workspace",
  description:
    "Explore AI tools, open-source projects, technical discussions and demos through developer, founder and creator perspectives.",
};

export default async function DashboardPage() {
  const report = await getRadarReport();

  return <RadarDashboard initialReport={report} />;
}
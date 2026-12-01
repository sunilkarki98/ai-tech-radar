import { RadarDashboard } from "@/components/dashboard/radar-dashboard";
import { getRadarReport } from "@/lib/radar";

export default async function HomePage() {
  const report = await getRadarReport();

  return <RadarDashboard initialReport={report} />;
}
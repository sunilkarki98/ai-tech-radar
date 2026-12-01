import type { Metadata } from "next";
import { RadarTrendsPage } from "@/components/trends/radar-trends-page";
import { getRadarReport } from "@/lib/radar";

export const metadata: Metadata = {
  title: "Historical AI project trends",
  description: "Track GitHub star and fork changes from real daily snapshots. Explore project momentum without confusing popularity with quality.",
  alternates: { canonical: "/trends" },
  openGraph: {
    title: "Historical project trends — AI Tech Radar",
    description: "Compare public GitHub project activity across daily observations.",
    url: "/trends",
    type: "website",
  },
};

export default async function TrendsPage() {
  const report = await getRadarReport();
  return <RadarTrendsPage trends={report?.trends ?? null} />;
}

import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";
import { selectFrontPageHighlights } from "@/lib/front-page";
import { buildHeroShippedFeed } from "@/lib/hero-launches";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";
import { getNewsReport } from "@/lib/news";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Previous homepage",
  robots: { index: false, follow: false },
};

export default async function LegacyHomePage() {
  const [report, toolsReport, newsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
    getNewsReport(),
  ]);
  const highlights = selectFrontPageHighlights(report, toolsReport, 8);
  const shippedFeed = buildHeroShippedFeed(report, toolsReport);

  return (
    <LandingPage
      highlights={highlights}
      shippedFeed={shippedFeed}
      radarItems={report?.items ?? []}
      newsItems={newsReport?.items ?? []}
      newsGeneratedAt={newsReport?.generated_at ?? null}
    />
  );
}

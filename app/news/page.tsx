import type { Metadata } from "next";
import { NewsPageView } from "@/components/news/news-page";
import { getNewsReport, mergeNewsAndPapers } from "@/lib/news";
import { getRadarReport } from "@/lib/radar";
import { buildShareMetadata } from "@/lib/sharing";

export const revalidate = 900;

export const metadata: Metadata = {
  title: "AI Research, Papers, Engineering & Tech News",
  description:
    "The Briefing: AI lab announcements, daily research papers, engineering write-ups, tech reporting, and developer discussions, linked to their original sources.",
  alternates: {
    canonical: "/news",
  },
  ...buildShareMetadata({
    title: "AI Research, Papers, Engineering & Tech News — AI Tech Radar",
    description:
      "The Briefing: AI lab announcements, daily research papers, engineering write-ups, tech reporting, and developer discussions, linked to their original sources.",
    url: "/news",
  }),
};

export default async function NewsPage() {
  const [rawNewsReport, radarReport] = await Promise.all([
    getNewsReport(),
    getRadarReport(),
  ]);
  const newsReport = mergeNewsAndPapers(rawNewsReport, radarReport);
  const generatedAt = newsReport ? Date.parse(newsReport.generated_at) : NaN;
  // The page is ISR-cached for 15 minutes, so this request-time check stays stable for visitors.
  // eslint-disable-next-line react-hooks/purity -- report staleness requires the current request time.
  const isStale = Number.isFinite(generatedAt) && Date.now() - generatedAt > 24 * 60 * 60 * 1000;

  return <NewsPageView report={newsReport} isStale={isStale} />;
}

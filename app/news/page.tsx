import type { Metadata } from "next";
import { NewsPageView } from "@/components/news/news-page";
import { buildRadarDispatch, getNewsReport } from "@/lib/news";
import { getRadarReport } from "@/lib/radar";

export const revalidate = 900;

export const metadata: Metadata = {
  title: "AI News & Engineering Blog — AI Tech Radar",
  description:
    "Standalone AI newsroom and engineering blog aggregating OpenAI News, Hugging Face Blog, TechCrunch AI, Simon Willison, Hacker News, and daily open-source release dispatches.",
  alternates: {
    canonical: "/news",
  },
  openGraph: {
    title: "AI Tech Radar — News & Release Briefs",
    description:
      "Read AI lab announcements, engineering write-ups, community threads, and open-source breakout release briefs in one clean feed.",
    url: "/news",
    type: "website",
  },
};

export default async function NewsPage() {
  const [newsReport, radarReport] = await Promise.all([getNewsReport(), getRadarReport()]);
  const dispatch = buildRadarDispatch(radarReport, 6);

  return (
    <NewsPageView
      report={newsReport}
      dispatch={dispatch}
      radarDate={radarReport?.date ?? null}
    />
  );
}

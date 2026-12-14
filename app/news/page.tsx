import type { Metadata } from "next";
import { NewsPageView } from "@/components/news/news-page";
import { getNewsReport, mergeNewsAndPapers } from "@/lib/news";
import { getRadarReport } from "@/lib/radar";

export const revalidate = 900;

export const metadata: Metadata = {
  title: "AI & Tech News and Upcoming Events",
  description:
    "Current AI and technology news, research, and engineering updates, alongside upcoming events, with links to original sources.",
  alternates: {
    canonical: "/news",
  },
  openGraph: {
    title: "AI & Tech News and Upcoming Events — AI Tech Radar",
    description:
      "Current AI and technology news, research, and engineering updates, alongside upcoming events, with links to original sources.",
    url: "/news",
    type: "website",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "AI & Tech News and Upcoming Events — AI Tech Radar" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "AI & Tech News and Upcoming Events — AI Tech Radar",
    description:
      "Current AI and technology news, research, and engineering updates, alongside upcoming events, with links to original sources.",
    images: ["/opengraph-image"],
  },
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

import type { Metadata } from "next";
import { NewsPageView } from "@/components/news/news-page";
import { getNewsReport } from "@/lib/news";

export const revalidate = 900;

export const metadata: Metadata = {
  title: "AI Research, Engineering & Tech News",
  description:
    "AI lab announcements, engineering write-ups, tech reporting, and developer discussions, linked to their original sources.",
  alternates: {
    canonical: "/news",
  },
  openGraph: {
    title: "AI Research, Engineering & Tech News — AI Tech Radar",
    description:
      "AI lab announcements, engineering write-ups, tech reporting, and developer discussions, linked to their original sources.",
    url: "/news",
    type: "website",
  },
};

export default async function NewsPage() {
  const newsReport = await getNewsReport();
  const generatedAt = newsReport ? Date.parse(newsReport.generated_at) : NaN;
  // The page is ISR-cached for 15 minutes, so this request-time check stays stable for visitors.
  // eslint-disable-next-line react-hooks/purity -- report staleness requires the current request time.
  const isStale = Number.isFinite(generatedAt) && Date.now() - generatedAt > 24 * 60 * 60 * 1000;

  return <NewsPageView report={newsReport} isStale={isStale} />;
}

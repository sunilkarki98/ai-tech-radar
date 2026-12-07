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

  return <NewsPageView report={newsReport} />;
}

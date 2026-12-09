import { HomepageV2 } from "@/components/landing/homepage-v2";
import { selectFrontPageHighlights } from "@/lib/front-page";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";
import { getNewsReport } from "@/lib/news";

export const revalidate = 300;

export default async function HomePage() {
  const [report, toolsReport, newsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
    getNewsReport(),
  ]);
  const highlights = selectFrontPageHighlights(report, toolsReport, 8);

  return <HomepageV2 highlights={highlights} newsItems={newsReport?.items ?? []} />;
}

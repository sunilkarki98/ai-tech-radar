import { LandingPage } from "@/components/landing/landing-page";
import { selectFrontPageHighlights } from "@/lib/front-page";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";

export const revalidate = 300;

export default async function HomePage() {
  const [report, toolsReport] = await Promise.all([getRadarReport(), getToolsReport()]);
  const highlights = selectFrontPageHighlights(report, toolsReport, 8);
  return <LandingPage highlights={highlights} />;
}
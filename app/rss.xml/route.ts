import { getRadarReport } from "@/lib/radar";
import { buildRssFeedXml } from "@/lib/rss";

export const revalidate = 300;

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://ai-tech-radar-murex.vercel.app";

/** Public RSS 2.0 feed of top breakout discoveries (supports ?lane= and ?category=). */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");
  const lane = searchParams.get("lane");
  const report = await getRadarReport();
  const xml = buildRssFeedXml(report, { siteUrl, category, lane });

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}

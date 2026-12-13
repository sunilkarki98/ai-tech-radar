import { getRadarReport } from "@/lib/radar";
import { buildRssFeedXml } from "@/lib/rss";
import { siteUrl } from "@/lib/site-url";

export const revalidate = 300;

/** Public RSS 2.0 feed of top breakout discoveries (supports ?lane= and ?category=). */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");
  const lane = searchParams.get("lane");
  const report = await getRadarReport();

  if (!report) {
    return new Response("Radar report unavailable", {
      status: 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  const xml = buildRssFeedXml(report, { siteUrl, category, lane });

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}

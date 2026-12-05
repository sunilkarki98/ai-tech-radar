import { renderBadgeSvg, resolveBadgeModel } from "@/lib/badge";
import { getRadarReport, getTrendsReport } from "@/lib/radar";

export const revalidate = 300;

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const [report, trends] = await Promise.all([getRadarReport(), getTrendsReport()]);
  const model = resolveBadgeModel(slug, report, trends);
  const svg = renderBadgeSvg(model);

  return new Response(svg, {
    status: model.found ? 200 : 404,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": model.found
        ? "public, s-maxage=300, stale-while-revalidate=3600"
        : "public, s-maxage=60",
    },
  });
}

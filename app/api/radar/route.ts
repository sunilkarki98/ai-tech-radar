import { getRadarReport } from "@/lib/radar";

export const revalidate = 300;

/**
 * Public read-only JSON endpoint for the latest report.
 * The collector remains responsible for discovering and publishing the data.
 */
export async function GET() {
  const report = await getRadarReport();

  if (!report) {
    return Response.json(
      { error: "The latest radar report is temporarily unavailable." },
      {
        status: 503,
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
          "X-Robots-Tag": "noindex, nofollow",
        },
      },
    );
  }

  return Response.json(report, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

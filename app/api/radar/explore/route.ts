import { NextResponse } from "next/server";
import { parseExplorePagination } from "@/lib/explore-pagination";
import { getExploreRadarData } from "@/lib/radar-slim";

export const revalidate = 300;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const { page, pageSize } = parseExplorePagination(searchParams);

  const data = await getExploreRadarData(page, pageSize);

  if (!data) {
    return NextResponse.json(
      { error: "Radar report unavailable" },
      { status: 503, headers: { "Cache-Control": "s-maxage=60, stale-while-revalidate=120" } },
    );
  }

  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      "X-Robots-Tag": "noindex",
    },
  });
}
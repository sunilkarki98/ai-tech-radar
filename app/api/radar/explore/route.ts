import { NextResponse } from "next/server";
import { getExploreRadarData } from "@/lib/radar-slim";

export const revalidate = 300;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10));
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(searchParams.get("pageSize") ?? "50", 10)));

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
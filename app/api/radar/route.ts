import { getRadarReport } from "@/lib/radar";
import {
  CATEGORIES,
  assignCategoriesForRadarItem,
  categoryLabel,
  primaryCategoryLabel,
} from "@/lib/categories";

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

  // Publish the visitor category vocabulary; the collector lane stays
  // available as source_lane for transparency.
  const items = report.items.map((item) => {
    const categories = assignCategoriesForRadarItem(item);
    return {
      ...item,
      category: primaryCategoryLabel(categories),
      categories: categories.map(categoryLabel),
      category_ids: categories,
      source_lane: item.category,
    };
  });

  return Response.json(
    {
      ...report,
      items,
      category_definitions: CATEGORIES.map(({ id, slug, label, description }) => ({
        id,
        slug,
        label,
        description,
      })),
    },
    {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
  );
}

import { LandingPage, type HomeSpotlight } from "@/components/landing/landing-page";
import { selectFrontPageHighlights } from "@/lib/front-page";
import { formatCompactCount } from "@/lib/format";
import { getNewsReport, mergeNewsAndPapers } from "@/lib/news";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";

export const revalidate = 300;

function formatCompactTokens(value: string): string {
  try {
    return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(BigInt(value));
  } catch {
    return value;
  }
}

export default async function HomePage() {
  const [report, toolsReport, newsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
    getNewsReport(),
  ]);

  const highlights = selectFrontPageHighlights(report, toolsReport, 3);
  const spotlights: HomeSpotlight[] = [];

  const topRepo = highlights.trendingRepos[0];
  if (topRepo) {
    spotlights.push({
      kind: "repository",
      title: topRepo.title,
      description: topRepo.description,
      url: topRepo.url,
      category: topRepo.category,
      language: topRepo.language,
      tags: [
        { label: "Rising repository" },
        { label: topRepo.category },
        ...(typeof topRepo.deltaStars === "number" && topRepo.deltaStars > 0
          ? [{ label: `+${formatCompactCount(topRepo.deltaStars)} stars`, accent: true }]
          : []),
      ],
      metric: typeof topRepo.stars === "number"
        ? {
            kind: "stars",
            value: formatCompactCount(topRepo.stars) ?? String(topRepo.stars),
            title: `${topRepo.stars.toLocaleString()} GitHub stars`,
          }
        : undefined,
    });
  }

  const topApp = highlights.trendingApps[0];
  if (topApp) {
    const metric: HomeSpotlight["metric"] =
      typeof topApp.likes === "number"
        ? { kind: "likes", value: formatCompactCount(topApp.likes) ?? String(topApp.likes), title: `${topApp.likes.toLocaleString()} Hugging Face likes` }
        : typeof topApp.points === "number"
          ? { kind: "points", value: formatCompactCount(topApp.points) ?? String(topApp.points), title: `${topApp.points.toLocaleString()} points` }
          : typeof topApp.stars === "number"
            ? { kind: "stars", value: formatCompactCount(topApp.stars) ?? String(topApp.stars), title: `${topApp.stars.toLocaleString()} stars` }
            : undefined;
    spotlights.push({
      kind: "app",
      title: topApp.name,
      description: topApp.description,
      url: topApp.liveUrl,
      iconUrl: topApp.iconUrl,
      category: topApp.category,
      sourceTypes: topApp.sourceTypes,
      tags: [
        { label: topApp.surfaceLabel },
        { label: topApp.category },
      ],
      metric,
    });
  }

  const orModel = report?.trends?.openrouter_trends?.models?.day?.rows?.[0];
  const hfModel = report?.trends?.model_trends?.models?.[0];
  if (orModel) {
    const provider = orModel.id.includes("/") ? orModel.id.split("/")[0] : "openrouter";
    const growthLabel = typeof orModel.growth_percent === "number"
      ? `+${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(orModel.growth_percent)}%`
      : null;
    spotlights.push({
      kind: "generic",
      title: orModel.name,
      description: `${provider} API model routed on OpenRouter with rising token volume.`,
      url: orModel.url,
      category: "OpenRouter model",
      tags: [
        { label: "AI model" },
        { label: "OpenRouter" },
        ...(growthLabel ? [{ label: growthLabel, accent: true }] : []),
      ],
      metric: {
        kind: "tokens",
        value: formatCompactTokens(orModel.total_tokens),
        title: `${formatCompactTokens(orModel.total_tokens)} tokens routed`,
      },
    });
  } else if (hfModel) {
    spotlights.push({
      kind: "generic",
      title: hfModel.name,
      description: hfModel.description || `${hfModel.pipeline_tag ?? "Open"} model on Hugging Face.`,
      url: hfModel.url,
      category: "Hugging Face model",
      sourceTypes: ["huggingface"],
      tags: [
        { label: "AI model" },
        { label: hfModel.pipeline_tag ?? "Hugging Face" },
      ],
      metric: typeof hfModel.downloads_30d === "number"
        ? {
            kind: "downloads",
            value: formatCompactCount(hfModel.downloads_30d) ?? String(hfModel.downloads_30d),
            title: `${hfModel.downloads_30d.toLocaleString()} downloads (30d)`,
          }
        : undefined,
    });
  }

  const openRouterModelIds = new Set<string>();
  for (const period of ["day", "week", "month"] as const) {
    for (const row of report?.trends?.openrouter_trends?.models?.[period]?.rows ?? []) {
      if (row?.id) openRouterModelIds.add(row.id);
    }
  }
  const totalModels =
    (report?.trends?.model_trends?.models.length ?? 0) + openRouterModelIds.size;
  const totalRepos = (report?.items ?? []).filter(
    (item) => !item.url.includes("huggingface.co/papers/") && item.url.includes("github.com/"),
  ).length;

  const mergedBriefing = mergeNewsAndPapers(newsReport, report);
  const headlines = (mergedBriefing?.items ?? []).slice(0, 4);

  return (
    <LandingPage
      stats={{
        updatedDate: highlights.updatedDate,
        totalApps: highlights.totalApps,
        totalRepos,
        totalModels,
      }}
      spotlights={spotlights}
      headlines={headlines}
    />
  );
}

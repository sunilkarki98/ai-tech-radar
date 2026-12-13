import { LandingPage, type HomeSpotlight } from "@/components/landing/landing-page";
import { formatCompactCount } from "@/lib/format";
import { formatCompactTokens } from "@/lib/format";
import type { NewsCategory } from "@/types/radar";

interface OpenRouterTopModel {
  id: string;
  name: string;
  url: string;
  growth_percent?: number;
  total_tokens: string;
  pipeline_tag?: string;
  downloads_30d?: number;
  description?: string;
}

interface HFTopModel {
  id: string;
  name: string;
  url: string;
  pipeline_tag?: string;
  downloads_30d?: number;
  description?: string;
}

interface Highlights {
  updatedDate: string | null;
  totalRepos: number;
  totalApps: number;
  trackedTrends: number;
  trendingRepos: Array<{
    title: string;
    description: string;
    url: string;
    category: string;
    language?: string;
    license?: string;
    stars?: number;
    deltaStars: number | null;
    growthPercent: number | null;
    breakoutScore: number | null;
  }>;
  trendingApps: Array<{
    name: string;
    description: string;
    liveUrl: string;
    iconUrl?: string;
    category: string;
    surfaceLabel: "Open-Source App" | "HF Space" | "SaaS / Web App";
    sourceTypes: string[];
    stars?: number;
    likes?: number;
    points?: number;
    deltaStars: number | null;
  }>;
  featuredRepo: unknown;
}

interface LandingRadarData {
  highlights: Highlights;
  openRouterTopModel: OpenRouterTopModel | null;
  hfTopModel: HFTopModel | null;
  totalRepos: number;
  totalModels: number;
  headlines: Array<{
    id: string;
    title: string;
    url: string;
    summary: string;
    published_at: string;
    sourceId: string;
    sourceName: string;
    sourceUrl: string;
    category: NewsCategory;
    author?: string;
    points?: number;
    comments?: number;
    discussionUrl?: string;
  }>;
}

export const revalidate = 300;

async function fetchLandingData(): Promise<LandingRadarData | null> {
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/radar/landing`, {
      next: { revalidate: 300 },
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const data = await fetchLandingData();

  if (!data) {
    return <LandingPage stats={{ updatedDate: null, totalApps: 0, totalRepos: 0, totalModels: 0 }} spotlights={[]} headlines={[]} />;
  }

  const { highlights, openRouterTopModel, hfTopModel, totalRepos, totalModels, headlines } = data;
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

  if (openRouterTopModel) {
    const provider = openRouterTopModel.id.includes("/") ? openRouterTopModel.id.split("/")[0] : "openrouter";
    const growthLabel = typeof openRouterTopModel.growth_percent === "number"
      ? `+${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(openRouterTopModel.growth_percent)}%`
      : null;
    spotlights.push({
      kind: "generic",
      title: openRouterTopModel.name,
      description: `${provider} API model routed on OpenRouter with rising token volume.`,
      url: openRouterTopModel.url,
      category: "OpenRouter model",
      tags: [
        { label: "AI model" },
        { label: "OpenRouter" },
        ...(growthLabel ? [{ label: growthLabel, accent: true }] : []),
      ],
      metric: {
        kind: "tokens",
        value: formatCompactTokens(openRouterTopModel.total_tokens),
        title: `${formatCompactTokens(openRouterTopModel.total_tokens)} tokens routed`,
      },
    });
  } else if (hfTopModel) {
    spotlights.push({
      kind: "generic",
      title: hfTopModel.name,
      description: hfTopModel.description || `${hfTopModel.pipeline_tag ?? "Open"} model on Hugging Face.`,
      url: hfTopModel.url,
      category: "Hugging Face model",
      sourceTypes: ["huggingface"],
      tags: [
        { label: "AI model" },
        { label: hfTopModel.pipeline_tag ?? "Hugging Face" },
      ],
      metric: typeof hfTopModel.downloads_30d === "number"
        ? {
            kind: "downloads",
            value: formatCompactCount(hfTopModel.downloads_30d) ?? String(hfTopModel.downloads_30d),
            title: `${hfTopModel.downloads_30d.toLocaleString()} downloads (30d)`,
          }
        : undefined,
    });
  }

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
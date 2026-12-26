import { LandingPage, type HomeSpotlight } from "@/components/landing/landing-page";
import { buildCatalogEntities, catalogEntityToSavedModel } from "@/lib/entities";
import { formatCompactCount, formatCompactTokens } from "@/lib/format";
import { formatContextWindow, formatModelPricing, isFreeModelPricing } from "@/lib/model-pricing";
import { normalizeWatchlistUrl } from "@/lib/personal-radar-updates";
import { getProjectSlug } from "@/lib/project-slug";
import { getRadarReport } from "@/lib/radar";
import { getLandingRadarData } from "@/lib/radar-slim";
import { getToolsReport } from "@/lib/tool-discovery";
import { buildSinceCandidates } from "@/lib/since-candidates";
import { risingLabel, topRising } from "@/lib/rising";
import { assignCategories, primaryCategoryLabel } from "@/lib/categories";

export const revalidate = 300;

export default async function HomePage() {
  const [data, radarReport, toolsReport] = await Promise.all([
    getLandingRadarData(),
    getRadarReport(),
    getToolsReport(),
  ]);

  const catalogEntities = buildCatalogEntities({
    tools: toolsReport?.items ?? [],
    items: radarReport?.items ?? [],
    modelTrends: radarReport?.trends?.model_trends?.models ?? [],
    openRouterTrends: radarReport?.trends?.openrouter_trends,
    includeCuratedApps: true,
    trends: radarReport?.trends,
  });

  const risingEntity = topRising(catalogEntities);
  const risingToday = risingEntity?.rising
    ? { title: risingEntity.title, slug: risingEntity.slug, label: risingLabel(risingEntity.rising) }
    : undefined;

  const { newCandidates } = buildSinceCandidates(catalogEntities, radarReport?.trends);
  // Homepage only needs the count: ship slug + date, not full candidates.
  const sinceCandidates = newCandidates.map((candidate) => ({
    slug: candidate.slug,
    firstObserved: candidate.firstObserved,
  }));

  const entityByUrl = new Map(
    catalogEntities.map((entity) => [normalizeWatchlistUrl(entity.sourceHref), entity]),
  );

  if (!data) {
    return (
      <LandingPage
        stats={{ updatedDate: null, totalApps: 0, totalRepos: 0, totalModels: 0 }}
        spotlights={[]}
        headlines={[]}
        sinceCandidates={sinceCandidates}
        risingToday={risingToday}
      />
    );
  }

  const {
    highlights,
    openRouterTopModels,
    hfTopModels,
    totalRepos,
    totalModels,
    headlines,
  } = data;

  const repoSpotlights: HomeSpotlight[] = highlights.trendingRepos.map((repo) => {
    const matched = entityByUrl.get(normalizeWatchlistUrl(repo.url));
    const saveTarget: HomeSpotlight["saveTarget"] = matched?.radarItem
      ? { kind: "repo", item: matched.radarItem }
      : {
          kind: "repo",
          item: {
            title: repo.title,
            description: repo.description,
            url: repo.url,
            category: repo.category,
            stars: repo.stars,
            language: repo.language,
            license: repo.license,
          },
        };
    return {
      kind: "repository",
      title: repo.title,
      description: repo.description,
      url: repo.url,
      profileSlug: matched?.slug ?? getProjectSlug(repo.title),
      category: matched?.category ?? primaryCategoryLabel(assignCategories({
        title: repo.title, description: repo.description,
        internalCategory: repo.category, kinds: ["repos"],
      })),
      language: repo.language,
      tags: [
        { label: "Rising repository" },
        { label: matched?.category ?? primaryCategoryLabel(assignCategories({
          title: repo.title, description: repo.description,
          internalCategory: repo.category, kinds: ["repos"],
        })) },
        ...(typeof repo.deltaStars === "number" && repo.deltaStars > 0
          ? [{ label: `+${formatCompactCount(repo.deltaStars)} gained`, accent: true }]
          : []),
      ],
      metric: typeof repo.stars === "number"
        ? {
            kind: "stars",
            value: formatCompactCount(repo.stars) ?? String(repo.stars),
            title: `${repo.stars.toLocaleString()} total GitHub stars`,
          }
        : undefined,
      saveTarget,
    };
  });

  const appSpotlights: HomeSpotlight[] = highlights.trendingApps.map((app) => {
    const matched = entityByUrl.get(normalizeWatchlistUrl(app.liveUrl));
    const metric: HomeSpotlight["metric"] =
      typeof app.likes === "number"
        ? { kind: "likes", value: formatCompactCount(app.likes) ?? String(app.likes), title: `${app.likes.toLocaleString()} Hugging Face likes` }
        : typeof app.points === "number"
          ? { kind: "points", value: formatCompactCount(app.points) ?? String(app.points), title: `${app.points.toLocaleString()} points` }
          : typeof app.stars === "number"
            ? { kind: "stars", value: formatCompactCount(app.stars) ?? String(app.stars), title: `${app.stars.toLocaleString()} total GitHub stars` }
            : undefined;
    const saveTarget: HomeSpotlight["saveTarget"] | undefined = matched?.tool
      ? { kind: "app", tool: matched.tool }
      : undefined;

    return {
      kind: "app",
      title: app.name,
      description: app.description,
      url: app.liveUrl,
      profileSlug: matched?.slug ?? getProjectSlug(app.name),
      iconUrl: app.iconUrl,
      category: matched?.category ?? primaryCategoryLabel(assignCategories({
        title: app.name, description: app.description,
        internalCategory: app.category, kinds: ["apps"],
      })),
      sourceTypes: app.sourceTypes,
      tags: [
        { label: app.surfaceLabel },
        { label: matched?.category ?? primaryCategoryLabel(assignCategories({
          title: app.name, description: app.description,
          internalCategory: app.category, kinds: ["apps"],
        })) },
        ...(typeof app.deltaStars === "number" && app.deltaStars > 0
          ? [{ label: `+${formatCompactCount(app.deltaStars)} gained`, accent: true }]
          : []),
      ],
      metric,
      saveTarget,
    };
  });

  const modelSpotlights: HomeSpotlight[] = [];
  for (const model of openRouterTopModels) {
    const matched = entityByUrl.get(normalizeWatchlistUrl(model.url));
    const savedModel = matched ? catalogEntityToSavedModel(matched) : null;
    const provider = model.id.includes("/") ? model.id.split("/")[0] : "openrouter";
    const growthLabel = typeof model.growth_percent === "number"
      ? `+${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(model.growth_percent)}% usage`
      : null;
    const contextLabel = formatContextWindow(model.context_length);
    const pricingLabel = formatModelPricing(model.pricing);
    modelSpotlights.push({
      kind: "generic",
      title: model.name,
      description: model.description || `${provider} API model routed on OpenRouter with rising token volume.`,
      url: model.url,
      profileSlug: matched?.slug ?? getProjectSlug(model.name),
      iconUrl: savedModel?.icon_url ?? matched?.iconUrl,
      category: matched?.category ?? "Models",
      tags: [
        { label: "AI model" },
        { label: "OpenRouter" },
        ...(contextLabel ? [{ label: `${contextLabel} context` }] : []),
        ...(pricingLabel ? [{ label: pricingLabel, accent: isFreeModelPricing(model.pricing) }] : []),
        ...(growthLabel ? [{ label: growthLabel, accent: true }] : []),
      ],
      metric: {
        kind: "tokens",
        value: formatCompactTokens(model.total_tokens),
        title: `${formatCompactTokens(model.total_tokens)} tokens routed`,
      },
      ...(savedModel ? { saveTarget: { kind: "model", model: savedModel } } : {}),
    });
  }
  for (const model of hfTopModels) {
    const matched = entityByUrl.get(normalizeWatchlistUrl(model.url));
    const savedModel = matched ? catalogEntityToSavedModel(matched) : null;
    modelSpotlights.push({
      kind: "generic",
      title: model.name,
      description: model.description || `${model.pipeline_tag ?? "Open"} model on Hugging Face.`,
      url: model.url,
      profileSlug: matched?.slug ?? getProjectSlug(model.name),
      iconUrl: model.icon_url,
      category: matched?.category ?? "Models",
      sourceTypes: ["huggingface"],
      tags: [
        { label: "AI model" },
        { label: model.pipeline_tag ?? "Hugging Face" },
      ],
      metric: typeof model.downloads_30d === "number"
        ? {
            kind: "downloads",
            value: formatCompactCount(model.downloads_30d) ?? String(model.downloads_30d),
            title: `${model.downloads_30d.toLocaleString()} downloads (30d)`,
          }
        : undefined,
      ...(savedModel ? { saveTarget: { kind: "model", model: savedModel } } : {}),
    });
  }

  // Interleave repos, apps, and models cleanly up to 10 movers.
  const spotlights: HomeSpotlight[] = [];
  const seenUrls = new Set<string>();
  const maxLanes = Math.max(repoSpotlights.length, appSpotlights.length, modelSpotlights.length);
  for (let idx = 0; idx < maxLanes && spotlights.length < 10; idx += 1) {
    for (const candidate of [repoSpotlights[idx], appSpotlights[idx], modelSpotlights[idx]]) {
      if (!candidate || spotlights.length >= 10) continue;
      const key = normalizeWatchlistUrl(candidate.url);
      if (seenUrls.has(key)) continue;
      seenUrls.add(key);
      spotlights.push(candidate);
    }
  }

  return (
    <LandingPage
      stats={{
        updatedDate: highlights.updatedDate,
        totalApps: catalogEntities.filter((entity) => entity.kinds.includes("apps")).length,
        totalRepos,
        totalModels,
      }}
      spotlights={spotlights}
      headlines={headlines}
      sinceCandidates={sinceCandidates}
      risingToday={risingToday}
    />
  );
}

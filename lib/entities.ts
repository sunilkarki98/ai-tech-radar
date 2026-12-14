import { getProjectSlug } from "./project-slug.mjs";
import {
  COST_TIER_LABELS,
  classifyEntityTasks,
  type CostTier,
  type TaskCategoryId,
} from "./taxonomy.mjs";
import {
  findVerifiedEnrichment,
  type VerifiedEntityEnrichment,
} from "../data/verified-enrichment.mjs";
import type {
  DiscoveredTool,
  ModelTrendRecord,
  OpenRouterTrendsReport,
  OpenRouterUsageRow,
  OpenRouterModelMetadata,
  RadarItem,
  SavedModel,
} from "../types/radar.ts";

export type CatalogEntityKind = "apps" | "repos" | "models";
export type EntityLicenseStatus = "open_source" | "unknown";
export type EntityHostingMode = "cloud" | "self_hosted" | "api";

const VERIFIED_FOSS_LICENSE_RE = /\b(mit|apache|bsd|isc|mpl|gpl|agpl|lgpl|unlicense|cc0|zlib|boost)\b/i;

export interface CatalogEntity {
  id: string;
  slug: string;
  title: string;
  /** Optional human-readable label; title remains stable for canonical route slugs. */
  displayTitle?: string;
  description: string;
  kinds: CatalogEntityKind[];
  category: string;
  sourceHref: string;
  repoSourceHref?: string;
  updatedAt: string;
  stars?: number;
  downloads?: number;
  likes?: number;
  points?: number;
  tokens?: string;
  growthPercent?: number;
  tags?: string[];
  modelSource?: "huggingface" | "openrouter";
  openRouterMetadata?: OpenRouterModelMetadata;
  licenseStatus: EntityLicenseStatus;
  hostingModes: EntityHostingMode[];
  costTier: CostTier;
  costLabel: string;
  tasks: TaskCategoryId[];
  capabilities: string[];
  enrichment?: VerifiedEntityEnrichment;
  tool?: DiscoveredTool;
  radarItem?: RadarItem;
}

function formatCompactCount(value: number): string {
  if (value < 1000) return String(value);
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function canonicalGithubUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (url.hostname.toLowerCase().replace(/^www\./, "") !== "github.com") return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, "");
    return owner && repo ? `https://github.com/${owner}/${repo}`.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function formatCompactTokens(value: string): string {
  try {
    return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(BigInt(value));
  } catch {
    return value;
  }
}

export function isRadarPaper(item: RadarItem): boolean {
  return item.url.includes("huggingface.co/papers/") || item.category.toLowerCase().includes("paper");
}

function compactUrl(value: string): string {
  try {
    const url = new URL(value);
    return `${url.hostname.toLowerCase().replace(/^www\./, "")}${url.pathname.replace(/\/$/, "")}`;
  } catch {
    return value.trim().toLowerCase();
  }
}

function parseIsoMs(value?: string | null): number {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

function stableHashSuffix(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return (hash >>> 0).toString(36);
}

function assignCanonicalSlugs(entities: CatalogEntity[]): CatalogEntity[] {
  const claimed = new Set<string>();
  const baseGroups = new Map<string, CatalogEntity[]>();

  for (const entity of entities) {
    const base = getProjectSlug(entity.title) || stableHashSuffix(entity.id);
    const list = baseGroups.get(base) ?? [];
    list.push(entity);
    baseGroups.set(base, list);
  }

  for (const [base, group] of baseGroups) {
    if (group.length === 1) {
      let candidate = base;
      if (claimed.has(candidate)) {
        candidate = `${base}--${stableHashSuffix(group[0].id)}`;
      }
      claimed.add(candidate);
      group[0].slug = candidate;
      continue;
    }

    const sorted = [...group].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    sorted.forEach((entity, index) => {
      let candidate = index === 0 ? base : `${base}--${stableHashSuffix(entity.id)}`;
      let suffix = 2;
      while (claimed.has(candidate)) {
        candidate = `${base}--${stableHashSuffix(entity.id)}-${suffix}`;
        suffix += 1;
      }
      claimed.add(candidate);
      entity.slug = candidate;
    });
  }

  return entities;
}

function inferToolHostingModes(tool: DiscoveredTool): EntityHostingMode[] {
  const modes = new Set<EntityHostingMode>();
  if (tool.discovery_sources.some((src) => src.type === "huggingface" || src.type === "product_hunt" || src.type === "hacker_news" || src.type === "web")) {
    modes.add("cloud");
  }
  if (tool.discovery_sources.some((src) => src.type === "github") || tool.source_urls?.some((u) => Boolean(canonicalGithubUrl(u)))) {
    modes.add("self_hosted");
  }
  return [...modes];
}

function enrichEntityIntelligence(entity: CatalogEntity): CatalogEntity {
  const enrichment = findVerifiedEnrichment([
    entity.sourceHref,
    entity.repoSourceHref,
    ...(entity.tool?.source_urls ?? []),
  ]);

  // Keep source-derived pricing tiers (for example OpenRouter API rates) unless
  // a curated verified enrichment record provides a stronger pricing classification.
  let costTier: CostTier = entity.costTier;
  if (enrichment) {
    costTier = enrichment.pricingTier;
  } else if (entity.radarItem?.license && VERIFIED_FOSS_LICENSE_RE.test(entity.radarItem.license)) {
    costTier = "open_source_free";
  } else if (entity.tool?.discovery_sources.some((src) => src.type === "huggingface")) {
    costTier = "open_source_free";
  } else if (entity.modelSource === "huggingface") {
    costTier = "open_source_free";
  }

  const classified = classifyEntityTasks({
    title: entity.title,
    description: entity.description,
    category: entity.category,
    tags: entity.tags,
    tool: entity.tool,
    radarItem: entity.radarItem,
  });

  const mergedTasks = enrichment?.taskOverrides
    ? [...new Set([...enrichment.taskOverrides, ...classified.tasks])]
    : classified.tasks;

  return {
    ...entity,
    costTier,
    costLabel: COST_TIER_LABELS[costTier],
    tasks: mergedTasks,
    capabilities: classified.capabilities,
    ...(enrichment ? { enrichment } : {}),
  };
}

function appToEntity(tool: DiscoveredTool): CatalogEntity {
  const sourceRepo = tool.source_urls?.find((url) => canonicalGithubUrl(url)) ?? undefined;
  const updatedAt = tool.signals?.updated_at ?? tool.published_at ?? tool.repository_created_at ?? "";
  return {
    id: `app:${tool.url}`,
    slug: "",
    title: tool.name,
    description: tool.description,
    kinds: ["apps"],
    category: tool.categories[0] ?? "AI app",
    sourceHref: tool.url,
    ...(sourceRepo ? { repoSourceHref: sourceRepo } : {}),
    updatedAt,
    stars: tool.signals?.stars,
    likes: tool.signals?.likes,
    points: tool.signals?.points,
    licenseStatus: sourceRepo ? "open_source" : "unknown",
    hostingModes: inferToolHostingModes(tool),
    costTier: "unknown",
    costLabel: COST_TIER_LABELS.unknown,
    tasks: [],
    capabilities: [],
    tool,
  };
}

function repoToEntity(item: RadarItem): CatalogEntity {
  return {
    id: `repo:${item.url}`,
    slug: "",
    title: item.title,
    description: item.description || item.readme_summary || "Open the original source for details.",
    kinds: ["repos"],
    category: item.category,
    sourceHref: item.url,
    updatedAt: item.pushed_at ?? item.latest_release_published_at ?? item.updated ?? "",
    stars: item.stars,
    likes: item.likes,
    points: item.points,
    licenseStatus: "open_source",
    hostingModes: ["self_hosted"],
    costTier: "unknown",
    costLabel: COST_TIER_LABELS.unknown,
    tasks: [],
    capabilities: [],
    radarItem: item,
  };
}

function openRouterModelToEntity(
  row: OpenRouterUsageRow,
  updatedAt: string,
  metadata?: OpenRouterModelMetadata,
): CatalogEntity {
  const provider = row.id.includes("/") ? row.id.split("/")[0] : "openrouter";
  const inputModalities = metadata?.architecture?.input_modalities ?? [];
  const outputModalities = metadata?.architecture?.output_modalities ?? [];
  const parameters = metadata?.supported_parameters ?? [];
  const promptPrice = metadata?.pricing?.prompt === undefined || metadata?.pricing?.prompt === null
    ? NaN
    : Number(metadata.pricing.prompt);
  const completionPrice = metadata?.pricing?.completion === undefined || metadata?.pricing?.completion === null
    ? NaN
    : Number(metadata.pricing.completion);
  const hasListedPrices = Number.isFinite(promptPrice) && Number.isFinite(completionPrice) &&
    promptPrice >= 0 && completionPrice >= 0;
  const costTier: CostTier = hasListedPrices
    ? promptPrice === 0 && completionPrice === 0 ? "free_tier" : "paid"
    : "unknown";
  const capabilityTags = [
    ...(parameters.includes("tools") || parameters.includes("tool_choice") ? ["tool calling"] : []),
    ...(parameters.includes("reasoning") || parameters.includes("include_reasoning") ? ["reasoning"] : []),
    ...(parameters.includes("structured_outputs") || parameters.includes("response_format") ? ["structured outputs"] : []),
    ...(inputModalities.includes("image") ? ["vision", "image input"] : []),
    ...(inputModalities.includes("audio") ? ["audio input"] : []),
    ...(inputModalities.includes("video") ? ["video input"] : []),
    ...(outputModalities.includes("image") ? ["image generation"] : []),
    ...(outputModalities.includes("audio") ? ["audio generation", "speech generation"] : []),
    ...(metadata?.is_open_weight ? ["open weights"] : []),
  ];
  return {
    id: `model:or:${row.id}`,
    slug: "",
    // Keep the usage-dataset label as the slug source to avoid breaking existing detail URLs.
    title: row.name,
    ...(metadata?.name ? { displayTitle: metadata.name } : {}),
    description: metadata?.description?.trim() || `API model by ${provider} routed on OpenRouter.`,
    kinds: ["models"],
    category: "OpenRouter model",
    sourceHref: row.url,
    updatedAt,
    tokens: row.total_tokens,
    growthPercent: row.growth_percent,
    tags: [...new Set(["openrouter", "llm", "api", provider, ...inputModalities, ...outputModalities, ...capabilityTags])],
    modelSource: "openrouter",
    ...(metadata ? { openRouterMetadata: metadata } : {}),
    licenseStatus: "unknown",
    hostingModes: ["api"],
    costTier,
    costLabel: COST_TIER_LABELS[costTier],
    tasks: [],
    capabilities: [],
  };
}

function hfModelToEntity(model: ModelTrendRecord): CatalogEntity {
  const taskLabel = model.pipeline_tag ? model.pipeline_tag.replace(/[-_]+/g, " ") : "Open model";
  const downloadsLabel = typeof model.downloads_30d === "number"
    ? `${formatCompactCount(model.downloads_30d)} downloads in the last 30 days.`
    : "Model tracked on Hugging Face.";
  return {
    id: `model:hf:${model.url}`,
    slug: "",
    title: model.name,
    description: model.description || `${taskLabel} model on Hugging Face · ${downloadsLabel}`,
    kinds: ["models"],
    category: taskLabel,
    sourceHref: model.url,
    updatedAt: model.latest_observed,
    downloads: model.downloads_30d ?? undefined,
    likes: model.likes ?? undefined,
    tags: model.tags,
    modelSource: "huggingface",
    licenseStatus: "unknown",
    hostingModes: ["self_hosted", "cloud"],
    costTier: "unknown",
    costLabel: COST_TIER_LABELS.unknown,
    tasks: [],
    capabilities: [],
  };
}

/**
 * Normalizes apps, GitHub repositories, Hugging Face models, and OpenRouter models into one
 * canonical entity catalog, deduplicating App+Repo overlaps and assigning collision-safe slugs.
 */
export function buildCatalogEntities(options: {
  tools?: DiscoveredTool[];
  items?: RadarItem[];
  modelTrends?: ModelTrendRecord[];
  openRouterTrends?: OpenRouterTrendsReport | null;
}): CatalogEntity[] {
  const tools = options.tools ?? [];
  const items = options.items ?? [];
  const modelTrends = options.modelTrends ?? [];
  const openRouterTrends = options.openRouterTrends ?? null;

  const entries = new Map<string, CatalogEntity>();
  const appsByGithubRepo = new Map<string, CatalogEntity[]>();
  const appsByCompactUrl = new Map<string, CatalogEntity[]>();

  for (const tool of tools) {
    const entity = appToEntity(tool);
    const compact = compactUrl(tool.url);
    entries.set(compact, entity);

    const byCompact = appsByCompactUrl.get(compact) ?? [];
    byCompact.push(entity);
    appsByCompactUrl.set(compact, byCompact);

    const githubIdentity = tool.source_urls?.map(canonicalGithubUrl).find(Boolean);
    if (githubIdentity) {
      const existing = appsByGithubRepo.get(githubIdentity) ?? [];
      existing.push(entity);
      appsByGithubRepo.set(githubIdentity, existing);
    }
  }

  for (const item of items) {
    if (isRadarPaper(item)) continue;
    const identity = canonicalGithubUrl(item.url);
    if (!identity) continue;

    const entity = repoToEntity(item);
    const matchedByRepo = appsByGithubRepo.get(identity);
    const homepageCompact = item.homepage ? compactUrl(item.homepage) : "";
    const matchedByHomepage = homepageCompact ? appsByCompactUrl.get(homepageCompact) : undefined;
    const matchingApps = matchedByRepo && matchedByRepo.length > 0
      ? matchedByRepo
      : matchedByHomepage;

    if (matchingApps && matchingApps.length > 0) {
      for (const existing of matchingApps) {
        if (!existing.kinds.includes("repos")) existing.kinds = ["apps", "repos"];
        existing.repoSourceHref = entity.sourceHref;
        existing.radarItem = item;
        existing.licenseStatus = "open_source";
        if (!existing.hostingModes.includes("self_hosted")) {
          existing.hostingModes = [...existing.hostingModes, "self_hosted"];
        }
        existing.stars ??= entity.stars;
        existing.updatedAt = [existing.updatedAt, entity.updatedAt]
          .filter(Boolean)
          .sort((a, b) => parseIsoMs(b) - parseIsoMs(a))[0] ?? "";
      }
      continue;
    }

    entries.set(identity, entity);
  }

  const seenOpenRouterIds = new Set<string>();
  for (const period of ["day", "week", "month"] as const) {
    const periodData = openRouterTrends?.models?.[period];
    if (!periodData?.rows?.length) continue;
    const updatedAt = periodData.as_of ?? periodData.end_date ?? openRouterTrends?.as_of ?? openRouterTrends?.generated_at ?? "";
    for (const row of periodData.rows) {
      if (!row?.id || seenOpenRouterIds.has(row.id)) continue;
      seenOpenRouterIds.add(row.id);
      const metadata = (openRouterTrends?.model_metadata ?? []).find((model) => model.id === row.id)
        ?? (openRouterTrends?.model_metadata ?? []).find((model) => model.canonical_slug === row.id);
      const entity = openRouterModelToEntity(row, updatedAt, metadata);
      entries.set(entity.id, entity);
    }
  }

  for (const model of modelTrends) {
    if (!model?.url || !model?.name) continue;
    const entity = hfModelToEntity(model);
    if (!entries.has(entity.id)) {
      entries.set(entity.id, entity);
    }
  }

  const sorted = [...entries.values()].sort((a, b) => {
    const timeDiff = parseIsoMs(b.updatedAt) - parseIsoMs(a.updatedAt);
    if (timeDiff !== 0) return timeDiff;
    if (a.kinds.includes("models") && b.kinds.includes("models")) {
      return (b.downloads ?? b.growthPercent ?? 0) - (a.downloads ?? a.growthPercent ?? 0);
    }
    return 0;
  });

  return assignCanonicalSlugs(sorted).map(enrichEntityIntelligence);
}

/** Convert a validated model catalog entity into the compact local toolkit record. */
export function catalogEntityToSavedModel(entity: CatalogEntity): SavedModel | null {
  if (!entity.kinds.includes("models") || !entity.modelSource || !entity.sourceHref || !entity.title.trim()) return null;

  try {
    const sourceUrl = new URL(entity.sourceHref);
    const host = sourceUrl.hostname.toLowerCase().replace(/^www\./, "");
    const expectedHost = entity.modelSource === "huggingface" ? "huggingface.co" : "openrouter.ai";
    if (sourceUrl.protocol !== "https:" || sourceUrl.port || host !== expectedHost) return null;

    const segments = sourceUrl.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    if (segments.length !== 2) return null;
    const [owner, modelName] = segments;
    const segmentPattern = entity.modelSource === "huggingface"
      ? /^[A-Za-z0-9._-]+$/
      : /^[A-Za-z0-9._:-]+$/;
    if (!owner || !modelName || owner.length > 100 || modelName.length > 100 || !segmentPattern.test(owner) || !segmentPattern.test(modelName)) return null;

    const type = entity.modelSource;
    const modelId = `${owner}/${modelName}`;
    if (entity.modelSource === "openrouter" && entity.id.startsWith("model:or:") && entity.id.slice("model:or:".length) !== modelId) {
      return null;
    }
    const url = `https://${expectedHost}/${owner}/${modelName}`;
    const tags = [...new Set((entity.tags ?? []).filter((tag) => typeof tag === "string").map((tag) => tag.trim()).filter(Boolean))]
      .slice(0, 40)
      .map((tag) => tag.slice(0, 80));

    return {
      id: `${type === "huggingface" ? "hf" : "openrouter"}:${modelId}`,
      type,
      modelId,
      name: (entity.displayTitle ?? entity.title).trim().slice(0, 180),
      description: entity.description.trim().slice(0, 500) || undefined,
      url,
      tags,
      status: "Considering",
      addedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function findCatalogEntityBySlug(
  entities: readonly CatalogEntity[],
  slug: string,
): CatalogEntity | null {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return null;
  return entities.find((entity) => entity.slug.toLowerCase() === normalized) ?? null;
}

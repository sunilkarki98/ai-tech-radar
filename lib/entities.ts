import { getProjectSlug } from "./project-slug.mjs";
import { isManagedAppIconUrl } from "./app-icon-url.ts";
import { inferCost } from "./cost-inference.ts";
import { withInferredSecurity } from "./security-classification.ts";
import { isAccountResaleListing } from "./trust-filter.ts";
import { risingFromTrend, risingScore, type RisingSignal } from "./rising.ts";
import {
  assignCategories,
  primaryCategoryLabel,
  type CategoryId,
} from "./categories.ts";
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
import { CURATED_APPS, type CuratedApp } from "../data/curated-apps.mjs";
import type {
  DiscoveredTool,
  ModelTrendRecord,
  OpenRouterTrendsReport,
  OpenRouterUsageRow,
  ModelTokenPricing,
  RadarItem,
  RadarTrendsReport,
  SavedModel,
} from "../types/radar.ts";

export type CatalogEntityKind = "apps" | "repos" | "models";
export type EntityLicenseStatus = "open_source" | "unknown";
export type EntityHostingMode = "cloud" | "self_hosted" | "api";

export interface CatalogEntity {
  id: string;
  slug: string;
  title: string;
  description: string;
  kinds: CatalogEntityKind[];
  /** Primary visitor category label (one of the 10 in lib/categories). */
  category: string;
  /** All visitor categories, strongest first, max 3. Empty = uncategorized. */
  categories: CategoryId[];
  /** Internal collector lane / pipeline tag / old app category. Never shown. */
  sourceCategory?: string;
  sourceHref: string;
  repoSourceHref?: string;
  iconUrl?: string;
  updatedAt: string;
  stars?: number;
  downloads?: number;
  /** Lifetime Hugging Face downloads from the latest observation, when tracked. */
  downloadsAllTime?: number;
  likes?: number;
  points?: number;
  tokens?: string;
  growthPercent?: number;
  /** Observed recent gain from collector trend history, when positive. */
  rising?: RisingSignal;
  tags?: string[];
  modelSource?: "huggingface" | "openrouter";
  contextLength?: number;
  pricing?: ModelTokenPricing;
  licenseStatus: EntityLicenseStatus;
  hostingModes: EntityHostingMode[];
  costTier: CostTier;
  costLabel: string;
  tasks: TaskCategoryId[];
  capabilities: string[];
  usability?: "ready_web" | "ready_app" | "needs_setup" | "code_required";
  curatedSteps?: string[];
  pricingVerifiedAt?: string;
  pricingUrl?: string;
  pricingNote?: string;
  freeLimitNote?: string;
  signupRequired?: boolean;
  cardRequiredToTry?: boolean | null;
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

  // Trust Pack 2: cost tier/label from observed evidence only
  // (lib/cost-inference.ts) — never an invented price.
  const inferredCost = inferCost({
    enrichmentTier: enrichment?.pricingTier ?? null,
    modelSource: entity.modelSource,
    pricing: entity.pricing,
    modelId: entity.modelSource === "openrouter" ? entity.id.replace(/^model:or:/, "") : null,
    license: entity.radarItem?.license ?? null,
    sourceHref: entity.sourceHref,
    repoSourceHref: entity.repoSourceHref ?? null,
    discoverySourceTypes: entity.tool?.discovery_sources.map((src) => src.type),
    tags: entity.tags,
  });
  const costTier: CostTier = entity.pricingVerifiedAt && entity.pricingNote
    ? (entity.costTier as CostTier)
    : inferredCost.tier;

  const classified = classifyEntityTasks({
    title: entity.title,
    description: entity.description,
    category: entity.sourceCategory ?? entity.category,
    tags: entity.tags,
    tool: entity.tool,
    radarItem: entity.radarItem,
  });

  const categories = assignCategories({
    title: entity.title,
    description: entity.description,
    tags: [
      ...(entity.tags ?? []),
      ...(entity.tool?.signals?.topics ?? []),
      ...(entity.radarItem?.topics ?? []),
      ...(entity.radarItem?.tags ?? []),
    ],
    internalCategory: entity.sourceCategory,
    internalCategories: [
      ...(entity.tool?.categories ?? []),
      ...(entity.radarItem?.categories ?? []),
    ],
    kinds: entity.kinds,
    pipelineTag: entity.modelSource === "huggingface" ? entity.sourceCategory : null,
    agentEcosystem: Boolean(entity.radarItem?.agent_ecosystem),
    securityEcosystem: Boolean(entity.radarItem?.security_ecosystem),
  });

  const mergedTasks = [...new Set([
    ...(enrichment?.taskOverrides ?? []),
    ...(entity.curatedSteps ? entity.tasks : []),
    ...classified.tasks,
  ])];

  return {
    ...entity,
    categories,
    category: primaryCategoryLabel(categories),
    costTier,
    costLabel: entity.pricingVerifiedAt ? COST_TIER_LABELS[costTier] : inferredCost.label,
    tasks: mergedTasks,
    capabilities: classified.capabilities,
    usability: entity.usability ?? (entity.kinds.includes("apps") ? "ready_web" : entity.kinds.includes("repos") ? "code_required" : "needs_setup"),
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
    category: "Uncategorized",
    categories: [],
    sourceCategory: tool.categories[0] ?? "AI app",
    sourceHref: tool.url,
    ...(sourceRepo ? { repoSourceHref: sourceRepo } : {}),
    ...(isManagedAppIconUrl(tool.icon_url) ? { iconUrl: tool.icon_url } : {}),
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
  const radarItem = withInferredSecurity(item);
  return {
    id: `repo:${item.url}`,
    slug: "",
    title: item.title,
    description: item.description || item.readme_summary || "Open the original source for details.",
    kinds: ["repos"],
    category: "Uncategorized",
    categories: [],
    sourceCategory: radarItem.security_ecosystem ? "Security & Ethical Hacking" : item.category,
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
    radarItem,
  };
}

function openRouterModelToEntity(row: OpenRouterUsageRow, updatedAt: string): CatalogEntity {
  const provider = row.id.includes("/") ? row.id.split("/")[0] : "openrouter";
  return {
    id: `model:or:${row.id}`,
    slug: "",
    title: row.name,
    description: row.description || `API model by ${provider} routed on OpenRouter.`,
    kinds: ["models"],
    category: "Uncategorized",
    categories: [],
    sourceCategory: "OpenRouter model",
    sourceHref: row.url,
    updatedAt,
    tokens: row.total_tokens,
    growthPercent: row.growth_percent,
    tags: ["openrouter", "llm", "api", provider],
    modelSource: "openrouter",
    ...(typeof row.context_length === "number" ? { contextLength: row.context_length } : {}),
    ...(row.pricing ? { pricing: row.pricing } : {}),
    licenseStatus: "unknown",
    hostingModes: ["api"],
    costTier: "unknown",
    costLabel: COST_TIER_LABELS.unknown,
    tasks: [],
    capabilities: [],
  };
}

function latestModelDownloadsAllTime(model: ModelTrendRecord): number | undefined {
  const observations = model.observations;
  if (!Array.isArray(observations)) return undefined;
  for (let index = observations.length - 1; index >= 0; index -= 1) {
    const value = observations[index]?.downloads;
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
  }
  return undefined;
}

function hfModelToEntity(model: ModelTrendRecord): CatalogEntity {
  const taskLabel = model.pipeline_tag ? model.pipeline_tag.replace(/[-_]+/g, " ") : "Open model";
  const downloadsLabel = typeof model.downloads_30d === "number"
    ? `${formatCompactCount(model.downloads_30d)} downloads in the last 30 days.`
    : "Model tracked on Hugging Face.";
  const downloadsAllTime = latestModelDownloadsAllTime(model);
  return {
    id: `model:hf:${model.url}`,
    slug: "",
    title: model.name,
    description: model.description || `${taskLabel} model on Hugging Face · ${downloadsLabel}`,
    kinds: ["models"],
    category: "Uncategorized",
    categories: [],
    sourceCategory: model.pipeline_tag ?? taskLabel,
    sourceHref: model.url,
    ...(isManagedAppIconUrl(model.icon_url) ? { iconUrl: model.icon_url } : {}),
    updatedAt: model.latest_observed,
    downloads: model.downloads_30d ?? undefined,
    ...(downloadsAllTime !== undefined ? { downloadsAllTime } : {}),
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


function normalizedTitleKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function descriptionTokens(description: string): Set<string> {
  return new Set(
    description.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ")
      .filter((token) => token.length > 2),
  );
}

/**
 * Duplicate app listings (same name, near-identical description, different
 * URLs — e.g. three "Chotu TTS" Spaces) collapse to the strongest-signal
 * listing. Same name alone is not enough: descriptions must overlap, so
 * two different tools that share a generic name both survive.
 */
export function dedupeDuplicateApps(entities: CatalogEntity[]): CatalogEntity[] {
  const byTitle = new Map<string, CatalogEntity[]>();
  for (const entity of entities) {
    if (!entity.kinds.includes("apps") || entity.kinds.includes("repos")) continue;
    const key = normalizedTitleKey(entity.title);
    if (!key) continue;
    const group = byTitle.get(key) ?? [];
    group.push(entity);
    byTitle.set(key, group);
  }
  const removed = new Set<CatalogEntity>();
  const signal = (e: CatalogEntity) => (e.likes ?? 0) + (e.stars ?? 0) + (e.points ?? 0);
  for (const group of byTitle.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => signal(b) - signal(a));
    const kept: CatalogEntity[] = [];
    for (const candidate of sorted) {
      const candidateTokens = descriptionTokens(candidate.description);
      const isDuplicate = kept.some((existing) => {
        const existingTokens = descriptionTokens(existing.description);
        if (candidateTokens.size === 0 || existingTokens.size === 0) return false;
        const overlap = [...candidateTokens].filter((t) => existingTokens.has(t)).length;
        if (overlap / Math.min(candidateTokens.size, existingTokens.size) >= 0.4) return true;
        const candidateTopics = new Set(candidate.tool?.signals?.topics ?? []);
        const topicOverlap = (existing.tool?.signals?.topics ?? [])
          .filter((topic) => candidateTopics.has(topic)).length;
        return topicOverlap >= 3;
      });
      if (isDuplicate) removed.add(candidate);
      else kept.push(candidate);
    }
  }
  return entities.filter((entity) => !removed.has(entity));
}


const CURATED_STEP_TASKS: Record<string, TaskCategoryId[]> = {
  "marketing/copy": ["marketing-content"],
  "marketing/social": ["marketing-content"],
  "marketing/visuals": ["image-design", "marketing-content"],
  "marketing/video": ["video-production", "marketing-content"],
  "marketing/automation": ["automation", "marketing-content"],
  "small-business/website": ["app-dev", "image-design"],
  "small-business/content": ["marketing-content", "image-design"],
  "small-business/automation": ["automation"],
  "small-business/agents": ["agents-mcp", "automation"],
  "small-business/private": ["automation", "research-docs"],
  "content-creation/video": ["video-production"],
  "content-creation/voice": ["audio-voice"],
  "content-creation/visuals": ["image-design"],
  "content-creation/writing": ["marketing-content"],
  "content-creation/music": ["audio-voice"],
};
function curatedDomain(url: string): string {
  // Host + path: Adobe Express and Adobe Firefly share a domain but are
  // different products; title matching below catches true duplicates.
  try {
    const parsed = new URL(url);
    return `${parsed.hostname.toLowerCase().replace(/^www\./, "")}${parsed.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch { return url.toLowerCase(); }
}
function curatedToEntity(app: CuratedApp): CatalogEntity {
  const tasks = [...new Set(app.steps.flatMap((step) => CURATED_STEP_TASKS[step] ?? []))];
  const tool: DiscoveredTool = {
    name: app.name,
    description: app.description,
    url: app.url,
    categories: ["Ready app"],
    discovery_sources: [{ type: "web", url: app.pricingUrl }],
    source_urls: [app.url, app.pricingUrl],
    signals: { updated_at: app.pricingVerifiedAt, topics: app.steps },
    verification: { status: "verified", method: "curated official-site pricing check", verified_at: app.pricingVerifiedAt },
  };
  return {
    id: `curated:${app.url}`,
    slug: "",
    title: app.name,
    description: app.description,
    kinds: ["apps"],
    category: "Uncategorized",
    categories: [],
    sourceCategory: "Ready app",
    sourceHref: app.url,
    updatedAt: app.pricingVerifiedAt,
    tags: [...app.steps, app.audience, "easy to use", "no code"],
    licenseStatus: "unknown",
    hostingModes: ["cloud"],
    costTier: app.pricingTier,
    costLabel: COST_TIER_LABELS[app.pricingTier],
    tasks,
    capabilities: [],
    usability: app.usability,
    curatedSteps: app.steps,
    pricingVerifiedAt: app.pricingVerifiedAt,
    pricingUrl: app.pricingUrl,
    pricingNote: app.pricingNote,
    ...(app.freeLimitNote ? { freeLimitNote: app.freeLimitNote } : {}),
    signupRequired: app.signupRequired,
    cardRequiredToTry: app.cardRequiredToTry,
    tool,
  };
}

/**
 * Normalizes apps, GitHub repositories, Hugging Face models, and OpenRouter models into one
 * canonical entity catalog, deduplicating App+Repo overlaps and assigning collision-safe slugs.
 */
/**
 * Attach observed recent-growth signals from collector trend history.
 * Matched by canonical GitHub repo (stars), app/demo URL (likes/points/
 * stars) and Hugging Face model URL (downloads). Only positive observed
 * deltas attach — no signal means no "+X" anywhere downstream.
 */
function attachRisingSignals(
  entities: CatalogEntity[],
  trends: RadarTrendsReport | null | undefined,
): CatalogEntity[] {
  if (!trends) return entities;
  const byGithub = new Map<string, RisingSignal>();
  for (const project of trends.projects ?? []) {
    const key = canonicalGithubUrl(project.url);
    const signal = risingFromTrend(project, "stars");
    if (key && signal) byGithub.set(key, signal);
  }
  const byUrl = new Map<string, RisingSignal>();
  const addUrl = (url: string, signal: RisingSignal | null) => {
    if (!signal) return;
    const key = compactUrl(url);
    const existing = byUrl.get(key);
    if (!existing || risingScore(signal) > risingScore(existing)) byUrl.set(key, signal);
  };
  for (const app of trends.app_trends?.apps ?? []) {
    addUrl(app.url, risingFromTrend(app, app.metric));
  }
  for (const demo of trends.demo_trends?.demos ?? []) {
    addUrl(demo.url, risingFromTrend(demo, "likes"));
  }
  for (const model of trends.model_trends?.models ?? []) {
    addUrl(model.url, risingFromTrend(model, "downloads"));
  }

  for (const entity of entities) {
    const candidates: RisingSignal[] = [];
    const githubKeys = [
      canonicalGithubUrl(entity.repoSourceHref),
      canonicalGithubUrl(entity.sourceHref),
      ...(entity.tool?.source_urls ?? []).map(canonicalGithubUrl),
    ];
    for (const key of githubKeys) {
      const signal = key ? byGithub.get(key) : undefined;
      if (signal) candidates.push(signal);
    }
    const urlSignal = byUrl.get(compactUrl(entity.sourceHref));
    if (urlSignal) candidates.push(urlSignal);
    if (candidates.length > 0) {
      entity.rising = candidates.sort((a, b) => risingScore(b) - risingScore(a))[0];
    }
  }
  return entities;
}

export function buildCatalogEntities(options: {
  tools?: DiscoveredTool[];
  items?: RadarItem[];
  modelTrends?: ModelTrendRecord[];
  openRouterTrends?: OpenRouterTrendsReport | null;
  trends?: RadarTrendsReport | null;
  includeCuratedApps?: boolean;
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
        existing.radarItem = withInferredSecurity(item);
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
      const entity = openRouterModelToEntity(row, updatedAt);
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

  if (options.includeCuratedApps) {
    const existingDomains = new Set([...entries.values()].map((e) => curatedDomain(e.sourceHref)));
    const existingTitles = new Set([...entries.values()].map((e) => normalizedTitleKey(e.title)));
    for (const app of CURATED_APPS) {
      const domain = curatedDomain(app.url);
      const titleKey = normalizedTitleKey(app.name);
      if (existingDomains.has(domain) || existingTitles.has(titleKey)) {
        // Domain/title dedupe: enrich the existing listing instead of duplicating.
        const existing = [...entries.values()].find(
          (e) => curatedDomain(e.sourceHref) === domain || normalizedTitleKey(e.title) === titleKey,
        );
        if (existing && !existing.curatedSteps) {
          const curated = curatedToEntity(app);
          existing.usability = curated.usability;
          existing.curatedSteps = curated.curatedSteps;
          existing.pricingVerifiedAt = curated.pricingVerifiedAt;
          existing.pricingUrl = curated.pricingUrl;
          existing.pricingNote = curated.pricingNote;
          existing.freeLimitNote = curated.freeLimitNote;
          existing.signupRequired = curated.signupRequired;
          existing.cardRequiredToTry = curated.cardRequiredToTry;
          existing.costTier = curated.costTier;
          existing.costLabel = curated.costLabel;
          if (!existing.kinds.includes("apps")) existing.kinds = ["apps", ...existing.kinds];
          existing.description = curated.description;
          existing.tool ??= curated.tool;
        }
        continue;
      }
      existingDomains.add(domain);
      existingTitles.add(titleKey);
      entries.set(`curated:${app.url}`, curatedToEntity(app));
    }
  }

  // Trust Pack: never surface account-resale listings in the catalog, even
  // when a caller passes already-collected raw data. Judged on the merged
  // entity (app + repo halves together) so a resale repo cannot hide behind
  // a clean app listing, or vice versa. This single filter keeps Explore
  // search/facet counts, tool profiles (resale slug -> not found), sitemap
  // and toolkit suggestions consistent with each other.
  const trusted = dedupeDuplicateApps([...entries.values()]).filter(
    (entity) =>
      !isAccountResaleListing({
        title: entity.title,
        description: [
          entity.description,
          entity.tool?.name,
          entity.tool?.description,
          entity.radarItem?.title,
          entity.radarItem?.description,
        ]
          .filter(Boolean)
          .join("\n"),
        url: entity.sourceHref,
        homepage: entity.radarItem?.homepage ?? entity.repoSourceHref,
        topics: entity.radarItem?.topics,
        tags: entity.tags,
      }),
  );

  const sorted = trusted.sort((a, b) => {
    const timeDiff = parseIsoMs(b.updatedAt) - parseIsoMs(a.updatedAt);
    if (timeDiff !== 0) return timeDiff;
    if (a.kinds.includes("models") && b.kinds.includes("models")) {
      return (b.downloads ?? b.growthPercent ?? 0) - (a.downloads ?? a.growthPercent ?? 0);
    }
    return 0;
  });

  return attachRisingSignals(
    assignCanonicalSlugs(sorted).map(enrichEntityIntelligence),
    options.trends,
  );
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
    // Preserve the source path's encoding so saved URLs keep matching the
    // catalog entry (for example OpenRouter ids ending in an encoded ":free").
    const url = `https://${expectedHost}${sourceUrl.pathname.replace(/\/+$/, "")}`;
    const tags = [...new Set((entity.tags ?? []).filter((tag) => typeof tag === "string").map((tag) => tag.trim()).filter(Boolean))]
      .slice(0, 40)
      .map((tag) => tag.slice(0, 80));

    return {
      id: `${type === "huggingface" ? "hf" : "openrouter"}:${modelId}`,
      type,
      modelId,
      name: entity.title.trim().slice(0, 180),
      description: entity.description.trim().slice(0, 500) || undefined,
      url,
      ...(isManagedAppIconUrl(entity.iconUrl) ? { icon_url: entity.iconUrl } : {}),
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

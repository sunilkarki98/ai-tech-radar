/**
 * Task-first recommendations: visitor picks a job ("I do content
 * creation"), the system recommends tools per workflow step from the
 * live catalog. Matching is evidence-based (taxonomy task + keywords in
 * title/description/tags); ranking uses observed signals only. Paid
 * placement never buys position — there is no paid input to this module.
 */

import { risingLabel, risingScore, type RisingSignal } from "./rising.ts";

export interface RecommendableEntity {
  slug: string;
  title: string;
  description: string;
  kinds: string[];
  category: string;
  costTier: string;
  costLabel: string;
  licenseStatus: string;
  tasks: string[];
  capabilities: string[];
  tags?: string[];
  stars?: number;
  downloads?: number;
  downloadsAllTime?: number;
  likes?: number;
  points?: number;
  tokens?: string;
  growthPercent?: number;
  rising?: RisingSignal;
  usability?: "ready_web" | "ready_app" | "needs_setup" | "code_required";
  curatedSteps?: string[];
  pricingVerifiedAt?: string;
  pricingNote?: string;
  freeLimitNote?: string;
  signupRequired?: boolean;
  cardRequiredToTry?: boolean | null;
  sourceHref?: string;
}

export interface TaskStepDefinition {
  id: string;
  label: string;
  hint: string;
  /** Taxonomy task ids (lib/taxonomy.mjs) that count as evidence. */
  taxonomyTasks: string[];
  /** Strong keywords; a hit in title/description/tags is evidence. */
  keywords: string[];
  /** Allow raw models as picks (image/video/voice/research steps). */
  allowModels?: boolean;
  /** Title/description phrases that disqualify a match for this step. */
  excludeKeywords?: string[];
}

export interface TaskGuideDefinition {
  id: string;
  label: string;
  plainLabel: string;
  emoji: string;
  headline: string;
  description: string;
  steps: TaskStepDefinition[];
}

export const TASK_GUIDES: TaskGuideDefinition[] = [
  {
    id: "content-creation",
    label: "Content creation",
    plainLabel: "I make videos",
    emoji: "🎬",
    headline: "Best AI tools for content creation",
    description:
      "Tools normal people can open and use for video, voice, images and scripts — free options first. Paid never buys position. Prices checked on the official site.",
    steps: [
      { id: "video", label: "Make & edit video", hint: "Generate clips, edit footage, render shorts", taxonomyTasks: ["video-production"], keywords: ["video", "shorts", "faceless", "remotion", "storyboard"], allowModels: true },
      { id: "voice", label: "Voice & captions", hint: "Voiceover, dubbing, transcription, subtitles", taxonomyTasks: ["audio-voice"], keywords: ["text-to-speech", "tts", "voiceover", "voice clone", "transcription", "subtitle", "dubbing", "speech", "voice"], allowModels: true },
      { id: "visuals", label: "Images & thumbnails", hint: "Thumbnails, covers, social visuals", taxonomyTasks: ["image-design"], keywords: ["image generation", "text-to-image", "thumbnail", "image editing", "graphic design", "poster", "diffusion"], allowModels: true },
      { id: "writing", label: "Ideas & scripts", hint: "Hooks, scripts, titles, descriptions", taxonomyTasks: ["marketing-content"], keywords: ["script", "screenplay", "storyboard", "copywriting", "content creation", "prompt library", "prompts", "writing assistant"], excludeKeywords: ["model router", "llm router", "router scores", "voice cloning"] },
      { id: "music", label: "Music & sound", hint: "Background music and audio for videos", taxonomyTasks: ["audio-voice"], keywords: ["music generation", "text-to-music", "song", "sound effect", "audio generation"], allowModels: true },
    ],
  },
  {
    id: "coding",
    label: "Coding",
    plainLabel: "I code",
    emoji: "💻",
    headline: "Best AI tools for coding",
    description:
      "Coding assistants, agents, local models and deployment tools — ranked by real signals, free options first. Paid never buys position.",
    steps: [
      { id: "assistant", label: "Coding assistant", hint: "Write and edit code with AI help", taxonomyTasks: ["app-dev"], keywords: ["coding", "code agent", "code completion", "pair programming", "claude code", "cursor", "developer tool"], excludeKeywords: ["interactive diagram", "diagram types", "architecture diagram"] },
      { id: "agents", label: "Agents & MCP", hint: "Multi-step agents and tool integrations", taxonomyTasks: ["agents-mcp"], keywords: ["mcp", "agent framework", "multi-agent", "tool calling", "agent orchestration"] },
      { id: "local-models", label: "Local coding models", hint: "Run models privately on your machine", taxonomyTasks: ["local-ai"], keywords: ["ollama", "llama.cpp", "gguf", "local llm", "self-host", "quantization"], allowModels: true },
      { id: "ship", label: "Build & ship apps", hint: "Websites, hosting, SDKs, deployment", taxonomyTasks: ["app-dev"], keywords: ["hosting", "deploy", "website builder", "app builder", "build apps", "web app"] },
      { id: "security", label: "Security & testing", hint: "Audit code and test AI systems", taxonomyTasks: ["security-testing"], keywords: ["penetration test", "vulnerability", "security scanner", "red team", "guardrail"] },
    ],
  },
  {
    id: "research",
    label: "Research & study",
    plainLabel: "I study",
    emoji: "🔬",
    headline: "Best AI tools for research & study",
    description:
      "Paper tracking, PDF analysis, search and private local research tools — ranked by real signals, free options first. Paid never buys position.",
    steps: [
      { id: "papers", label: "Find & read papers", hint: "Track new research and synthesize it", taxonomyTasks: ["research-docs"], keywords: ["paper", "arxiv", "literature", "zotero", "citation", "research agent", "research assistant"] },
      { id: "pdf-rag", label: "Ask your documents", hint: "Chat with PDFs, RAG, knowledge bases", taxonomyTasks: ["research-docs", "local-ai"], keywords: ["rag", "pdf", "knowledge graph", "document", "retrieval", "vector database"] },
      { id: "search-models", label: "Study help", hint: "Flashcards, quizzes and simple explanations", taxonomyTasks: ["research-docs"], keywords: ["flashcard", "quiz", "study", "homework", "tutor", "explain", "embedding", "semantic search"] },
      { id: "summarize", label: "Summarize & notes", hint: "Turn long material into clear notes", taxonomyTasks: ["research-docs", "marketing-content"], keywords: ["summariz", "meeting notes", "note taking"], excludeKeywords: ["voice cloning"] },
      { id: "private", label: "Private local research", hint: "Keep documents on your own machine", taxonomyTasks: ["local-ai"], keywords: ["local llm", "self-host", "ollama", "offline ai", "private ai", "run locally"], allowModels: true },
    ],
  },
  {
    id: "marketing",
    label: "Marketing",
    plainLabel: "I sell products",
    emoji: "📣",
    headline: "Best AI tools for marketing",
    description:
      "Tools normal people can open and use — free options first. Paid never buys position. Prices checked on the official site.",
    steps: [
      { id: "copy", label: "Copy & SEO", hint: "Ads, landing pages, blog and SEO content", taxonomyTasks: ["marketing-content"], keywords: ["copywriting", "seo", "landing page", "marketing", "campaign", "newsletter", "ad copy"] },
      { id: "social", label: "Social content", hint: "Posts, shorts and social workflows", taxonomyTasks: ["marketing-content", "video-production"], keywords: ["social media", "shorts", "content creation", "faceless", "instagram", "tiktok", "youtube"] },
      { id: "visuals", label: "Campaign visuals", hint: "Ad images, product shots, graphics", taxonomyTasks: ["image-design"], keywords: ["image generation", "text-to-image", "product shot", "graphic design", "poster", "diffusion"], allowModels: true },
      { id: "video", label: "Video ads & clips", hint: "Short video for campaigns", taxonomyTasks: ["video-production"], keywords: ["video generation", "text-to-video", "video editor", "shorts", "avatar"], allowModels: true },
      { id: "automation", label: "Marketing automation", hint: "Connect apps and automate follow-up", taxonomyTasks: ["automation"], keywords: ["workflow automation", "automation", "n8n", "integration", "crm"] },
    ],
  },
  {
    id: "small-business",
    label: "Small business",
    plainLabel: "I run a small business",
    emoji: "🏢",
    headline: "Best AI tools for small business",
    description:
      "Tools normal people can open and use for websites, customer chat, content and bookings — free options first. Paid never buys position. Prices checked on the official site.",
    steps: [
      { id: "automation", label: "Automate busywork", hint: "Connect apps, automate repetitive tasks", taxonomyTasks: ["automation"], keywords: ["workflow automation", "automation", "n8n", "integration", "browser automation"] },
      { id: "agents", label: "Customer chat & support", hint: "Answer customer questions on chat and your website", taxonomyTasks: ["agents-mcp", "automation"], keywords: ["chatbot", "customer support", "customer chat", "live chat", "help desk", "virtual assistant", "ai assistant", "support agent"], excludeKeywords: ["面试", "interview guide", "tutorial"] },
      { id: "website", label: "Website & online presence", hint: "Build and host your business site", taxonomyTasks: ["app-dev", "image-design"], keywords: ["website", "hosting", "landing page", "ui builder", "site builder"], excludeKeywords: ["daily digest", "safety news"] },
      { id: "content", label: "Content & marketing", hint: "Posts, copy and visuals that sell", taxonomyTasks: ["marketing-content", "image-design"], keywords: ["marketing", "social media", "copywriting", "content creation", "image generation", "newsletter"] },
      { id: "private", label: "Documents, invoices & bookings", hint: "Invoices, bookings, forms and everyday documents", taxonomyTasks: ["automation", "research-docs"], keywords: ["invoice", "booking", "appointment", "document", "pdf", "form", "contract", "scheduling", "receipt"] },
    ],
  },
  {
    id: "design",
    label: "Design & images",
    plainLabel: "I design",
    emoji: "🎨",
    headline: "Best AI tools for design & images",
    description:
      "Image generation, editing, UI design and 3D tools — ranked by real signals, free options first. Paid never buys position.",
    steps: [
      { id: "generate", label: "Generate images", hint: "Text-to-image models and studios", taxonomyTasks: ["image-design"], keywords: ["text-to-image", "image generation", "diffusion", "flux", "comfyui", "sdxl"], allowModels: true },
      { id: "edit", label: "Edit photos", hint: "Retouch, swap, relight, upscale", taxonomyTasks: ["image-design"], keywords: ["image editing", "image edit", "photo editing", "face swap", "relight", "inpaint", "upscale", "outfit swap", "background removal"], allowModels: true },
      { id: "ui", label: "UI & web design", hint: "Interfaces, wireframes, design systems", taxonomyTasks: ["image-design", "app-dev"], keywords: ["ui design", "figma", "wireframe", "design system", "ui builder", "interface design", "design tool"] },
      { id: "3d", label: "3D assets", hint: "Image-to-3D, meshes, scenes", taxonomyTasks: ["image-design"], keywords: ["image-to-3d", "3d model", "3d asset", "3d scene", "mesh"], allowModels: true },
      { id: "motion", label: "Motion & video", hint: "Animate designs and make clips", taxonomyTasks: ["video-production"], keywords: ["animation", "video generation", "motion", "animate", "text-to-video"], allowModels: true },
    ],
  },
];

export function getTaskGuide(id: string): TaskGuideDefinition | null {
  return TASK_GUIDES.find((guide) => guide.id === id) ?? null;
}

const EXCLUDED_TITLE = /(leaderboard|benchmark|arena|discussion|uncensored|jailbreak)/i;

function haystack(entity: RecommendableEntity): string {
  return [entity.title, entity.description, entity.category, ...(entity.tags ?? [])]
    .join(" ")
    .toLowerCase();
}

export function signalScore(entity: RecommendableEntity): number {
  const parts: Array<[number | undefined, number]> = [
    [entity.stars, 1],
    [entity.downloadsAllTime ?? entity.downloads, 0.7],
    [entity.likes, 0.8],
    [entity.points, 0.8],
  ];
  let score = 0;
  for (const [value, weight] of parts) {
    if (value && value > 0) score += Math.log10(value + 1) * weight;
  }
  if (entity.tokens) {
    const tokens = Number(entity.tokens);
    if (Number.isFinite(tokens) && tokens > 0) score += Math.log10(tokens) * 0.35;
  }
  if (entity.growthPercent && entity.growthPercent > 0) {
    score += Math.min(1.5, Math.log10(entity.growthPercent + 1) * 0.5);
  }
  return score;
}

export function matchScore(entity: RecommendableEntity, step: TaskStepDefinition, guideId?: string): number {
  if (EXCLUDED_TITLE.test(entity.title)) return -1;
  const isModelOnly = entity.kinds.length === 1 && entity.kinds[0] === "models";
  if (isModelOnly && !step.allowModels) return -1;
  const text = haystack(entity);
  if (step.excludeKeywords?.some((keyword) => text.includes(keyword))) return -1;
  if (guideId && entity.curatedSteps?.includes(`${guideId}/${step.id}`)) {
    const hits = step.keywords.filter((keyword) => text.includes(keyword)).length;
    const specialist = Math.max(0, 3 - Math.min(entity.curatedSteps.length, 3)) * 0.4;
    return 10 + hits + specialist;
  }
  const titleText = entity.title.toLowerCase();
  let score = 0;
  let keywordHits = 0;
  for (const keyword of step.keywords) {
    if (text.includes(keyword)) {
      keywordHits += 1;
      score += titleText.includes(keyword) ? 3 : 2;
    }
  }
  const taxonomyHit = step.taxonomyTasks.some((task) => entity.tasks.includes(task));
  if (taxonomyHit) score += 2;
  // Honest matching: a real keyword hit is required. Taxonomy alone is
  // too broad (it pulled generic agent frameworks into every step).
  if (keywordHits === 0) return -1;
  if (entity.kinds.includes("apps")) score += 0.5;
  if (entity.kinds.includes("repos")) score += 0.5;
  if (entity.description.trim().length < 20) score -= 1;
  return score;
}

function compact(value: number): string {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function whyLine(entity: RecommendableEntity): string {
  if (entity.pricingVerifiedAt) {
    const bits: string[] = [];
    if (entity.freeLimitNote) bits.push(entity.freeLimitNote);
    else if (entity.pricingNote) bits.push(entity.pricingNote);
    if (entity.cardRequiredToTry === false) bits.push("No card needed to try");
    if (entity.cardRequiredToTry === true) bits.push("Card needed to try");
    bits.push(`Price checked ${entity.pricingVerifiedAt}`);
    return bits.join(" · ");
  }
  const bits: string[] = [];
  if (entity.stars) bits.push(`${compact(entity.stars)} GitHub stars`);
  const downloads = entity.downloadsAllTime ?? entity.downloads;
  if (downloads) bits.push(`${compact(downloads)} downloads`);
  if (entity.likes) bits.push(`${compact(entity.likes)} likes`);
  if (entity.points) bits.push(`${compact(entity.points)} community points`);
  if (entity.growthPercent && entity.growthPercent >= 10) {
    bits.push(`usage up ${Math.round(entity.growthPercent)}%`);
  }
  if (bits.length === 0) return "Tracked daily on the radar";
  return bits.slice(0, 2).join(" · ");
}

export type PickLabel = "Best free" | "Best overall" | "Open-source" | "Easiest to start";

export interface TaskPick<E extends RecommendableEntity = RecommendableEntity> {
  label: PickLabel;
  entity: E;
  why: string;
  /** "🔥 Rising this week +X stars" when an observed gain exists. */
  risingLabel?: string;
}

export interface StepRecommendation<E extends RecommendableEntity = RecommendableEntity> {
  step: TaskStepDefinition;
  picks: TaskPick<E>[];
  matchCount: number;
  /**
   * Biggest all-time name for the step when it is not already a pick —
   * shown small/second so giants stay visible without winning daily.
   */
  allTimePopular?: { entity: E; why: string };
  advanced?: Array<{ entity: E; why: string }>;
  readyMatchCount: number;
  verifiedFreeCount: number;
}

export function isReadyApp(entity: RecommendableEntity): boolean {
  return entity.usability === "ready_web" || entity.usability === "ready_app" || entity.kinds.includes("apps");
}
function isDemoApp(entity: RecommendableEntity): boolean {
  return Boolean(entity.sourceHref && /huggingface\.co\/spaces\//i.test(entity.sourceHref));
}

// Best free = verified free plan / open-source free. Freemium (trial-led)
// and unknown never qualify.
const FREE_TIERS = new Set(["open_source_free", "free_tier"]);

export function recommendStep<E extends RecommendableEntity>(
  entities: readonly E[],
  step: TaskStepDefinition,
  guideId?: string,
): StepRecommendation<E> {
  const gated = Boolean(guideId && guideId !== "coding");
  const seenTitles = new Set<string>();
  const ranked = entities
    .map((entity) => ({ entity, match: matchScore(entity, step, guideId) }))
    .filter(({ match }) => match > 0)
    .sort((a, b) => {
      const score = (entry: { entity: E; match: number }) => {
        const curated = entry.entity.curatedSteps?.length ? 4 : 0;
        const verified = entry.entity.pricingVerifiedAt ? 1.5 : 0;
        const free = FREE_TIERS.has(entry.entity.costTier) ? 1 : 0;
        const easy = (entry.entity.cardRequiredToTry === false ? 0.5 : 0) +
          (entry.entity.signupRequired === false ? 0.5 : 0);
        const lowSignalPenalty = signalScore(entry.entity) < 1 && !entry.entity.curatedSteps?.length ? 3 : 0;
        return entry.match * 3 + curated + verified + (gated ? free + easy : 0) +
          risingScore(entry.entity.rising) + signalScore(entry.entity) * (gated ? 0.2 : 0.35) - lowSignalPenalty;
      };
      return score(b) - score(a);
    })
    .filter(({ entity }) => {
      const key = entity.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (seenTitles.has(key)) return false;
      seenTitles.add(key);
      return true;
    });

  const readyRanked = gated ? ranked.filter(({ entity }) => isReadyApp(entity)) : ranked;
  const picks: TaskPick<E>[] = [];
  const used = new Set<string>();
  let demoUsed = 0;
  const take = (label: PickLabel, predicate: (entity: E) => boolean) => {
    const found = readyRanked.find(({ entity }) =>
      !used.has(entity.slug) && predicate(entity) && (!gated || !isDemoApp(entity) || demoUsed < 1));
    if (found) {
      used.add(found.entity.slug);
      if (isDemoApp(found.entity)) demoUsed += 1;
      picks.push({
        label,
        entity: found.entity,
        why: whyLine(found.entity),
        ...(found.entity.rising ? { risingLabel: risingLabel(found.entity.rising) } : {}),
      });
    }
  };

  take("Best overall", () => true);
  // Unknown cost can never be Best free: FREE_TIERS excludes "unknown".
  take("Best free", (entity) => FREE_TIERS.has(entity.costTier));
  if (gated) {
    take("Easiest to start", (entity) =>
      entity.cardRequiredToTry === false && FREE_TIERS.has(entity.costTier));
    if (picks.length < 3) take("Easiest to start", (entity) =>
      entity.cardRequiredToTry !== true && FREE_TIERS.has(entity.costTier));
    if (picks.length < 3) take("Easiest to start", () => true);
  } else {
    take("Open-source", (entity) => entity.licenseStatus === "open_source" && entity.costTier === "open_source_free");
  }
  const order: PickLabel[] = gated
    ? ["Best free", "Easiest to start", "Best overall"]
    : ["Best free", "Best overall", "Open-source"];
  picks.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));

  const advanced = gated
    ? ranked.filter(({ entity }) => !isReadyApp(entity) && !used.has(entity.slug))
        .slice(0, 2)
        .map(({ entity }) => ({ entity, why: "needs setup" }))
    : [];
  const advancedSlugs = new Set(advanced.map((entry) => entry.entity.slug));
  const maxPickSignal = Math.max(0, ...picks.map((pick) => signalScore(pick.entity)));
  const giant = [...ranked]
    .filter(({ entity, match }) => !used.has(entity.slug) && !advancedSlugs.has(entity.slug) && match >= 4)
    .sort((a, b) => signalScore(b.entity) - signalScore(a.entity))[0];
  const allTimePopular =
    giant && signalScore(giant.entity) >= 4 && signalScore(giant.entity) > maxPickSignal + 0.5
      ? { entity: giant.entity, why: whyLine(giant.entity) }
      : undefined;

  return {
    step,
    picks,
    matchCount: ranked.length,
    readyMatchCount: readyRanked.length,
    verifiedFreeCount: readyRanked.filter(({ entity }) => FREE_TIERS.has(entity.costTier)).length,
    ...(advanced.length ? { advanced } : {}),
    ...(allTimePopular ? { allTimePopular } : {}),
  };
}

export function recommendTask<E extends RecommendableEntity>(
  entities: readonly E[],
  guide: TaskGuideDefinition,
): StepRecommendation<E>[] {
  return guide.steps.map((step) => recommendStep(entities, step, guide.id));
}

/**
 * The same tool can be the best pick in two steps of one guide. Flattening
 * step picks for "Save all" must dedupe by slug first: toggling a pick
 * twice would save then unsave it, and the button count would double-count
 * it. First occurrence wins so step order is preserved.
 */
export function dedupePicksBySlug<T extends { slug: string }>(
  picks: readonly T[],
): T[] {
  const seen = new Set<string>();
  const deduped: T[] = [];
  for (const pick of picks) {
    if (seen.has(pick.slug)) continue;
    seen.add(pick.slug);
    deduped.push(pick);
  }
  return deduped;
}

/**
 * Task guides this entity genuinely matches (keyword evidence in at
 * least one step) — used for profile → task internal links. Ordered
 * by strongest step match, capped so profiles link to at most 3 tasks.
 */
export function matchingTaskGuides(
  entity: RecommendableEntity,
  limit = 3,
): TaskGuideDefinition[] {
  return TASK_GUIDES.map((guide) => ({
    guide,
    best: Math.max(...guide.steps.map((step) => matchScore(entity, step, guide.id))),
  }))
    .filter(({ best }) => best > 0)
    .sort((a, b) => b.best - a.best)
    .slice(0, limit)
    .map(({ guide }) => guide);
}

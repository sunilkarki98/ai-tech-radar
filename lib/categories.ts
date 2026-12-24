/**
 * The one visitor-facing category set for AI Tech Radar.
 *
 * Every surface (Explore filter, cards, profiles, category hubs, search,
 * API/RSS, sitemap) reads categories from here. Collector lanes, Hugging
 * Face pipeline tags and old app categories are internal signals only:
 * they may hint at a category, but they are never shown to visitors.
 *
 * Assignment rules are purpose+context phrases (the pattern the agent and
 * security classifiers already used), scored by where the evidence sits:
 * title/tags/topics are strong, description is medium, internal labels are
 * weak hints. There is deliberately no default bucket: a tool with no
 * evidence is uncategorized (empty list) rather than dumped somewhere wrong.
 */

export type CategoryId =
  | "coding"
  | "agents-automation"
  | "video-audio"
  | "images-design"
  | "writing-marketing"
  | "research-documents"
  | "local-private"
  | "chat-assistants"
  | "security-safety"
  | "models";

export interface CategoryDefinition {
  id: CategoryId;
  slug: string;
  label: string;
  description: string;
  /** Visitor words that should find this category in search. */
  synonyms: string[];
}

export const CATEGORIES: CategoryDefinition[] = [
  {
    id: "coding",
    slug: "coding-developer-tools",
    label: "Coding & developer tools",
    description:
      "AI coding assistants, developer tools, SDKs, APIs and infrastructure for building and shipping software, ranked by real signals like stars and downloads.",
    synonyms: ["coding", "code", "developer", "developers", "programming", "sdk", "api", "inference", "ide", "software engineering"],
  },
  {
    id: "agents-automation",
    slug: "ai-agents-automation",
    label: "AI agents & automation",
    description:
      "AI agents, MCP tools and workflow automation that let software complete multi-step tasks for you, ranked by real signals like stars and downloads.",
    synonyms: ["agents", "agent", "automation", "workflow", "workflows", "mcp", "autonomous", "integrations"],
  },
  {
    id: "video-audio",
    slug: "video-audio",
    label: "Video & audio",
    description:
      "AI tools and models for video, voice, speech, music and audio — generation, editing, text-to-speech and transcription, ranked by real signals.",
    synonyms: ["video", "audio", "voice", "speech", "tts", "text to speech", "music", "transcription", "podcast"],
  },
  {
    id: "images-design",
    slug: "images-design",
    label: "Images & design",
    description:
      "AI tools and models for image generation and editing, design, UI/UX and 3D, ranked by real signals like stars, likes and downloads.",
    synonyms: ["images", "image", "design", "ui", "ux", "photo", "illustration", "3d", "figma"],
  },
  {
    id: "writing-marketing",
    slug: "writing-marketing",
    label: "Writing & marketing",
    description:
      "AI tools for writing, copywriting, SEO, social media and marketing campaigns, ranked by real signals like stars and downloads.",
    synonyms: ["writing", "copywriting", "copy", "seo", "marketing", "social media", "blog", "content", "campaigns", "prompts"],
  },
  {
    id: "research-documents",
    slug: "research-documents",
    label: "Research & documents",
    description:
      "AI tools for research, papers, documents, PDF chat, RAG, embeddings and knowledge search, ranked by real signals.",
    synonyms: ["research", "papers", "documents", "pdf", "rag", "embeddings", "knowledge", "notes", "search"],
  },
  {
    id: "local-private",
    slug: "local-private-ai",
    label: "Local & private AI",
    description:
      "Run AI locally and privately: local LLMs, self-hosting, quantization and on-device tools that keep your data on your own machine.",
    synonyms: ["local", "private", "self hosted", "self-hosted", "offline", "on device", "ollama", "gguf", "quantization"],
  },
  {
    id: "chat-assistants",
    slug: "chat-assistants",
    label: "Chat & assistants",
    description:
      "AI chatbots, chat interfaces, personal assistants and general-purpose language models you can talk to, ranked by real signals.",
    synonyms: ["chat", "chatbot", "assistant", "assistants", "conversational", "llm"],
  },
  {
    id: "security-safety",
    slug: "security-safety",
    label: "Security & safety",
    description:
      "AI security and safety tools: pentesting, vulnerability scanning, guardrails, red-teaming and agent firewalls, ranked by real signals.",
    synonyms: ["security", "safety", "pentest", "pentesting", "guardrails", "red team", "vulnerability", "hacking"],
  },
  {
    id: "models",
    slug: "models",
    label: "Models",
    description:
      "Open and API AI models — language, vision, speech, image, video and embedding models — ranked by downloads, likes and usage.",
    synonyms: ["models", "model", "open weights", "weights", "llm", "checkpoint"],
  },
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
export const CATEGORY_BY_SLUG = new Map(CATEGORIES.map((c) => [c.slug, c]));

export function categoryLabel(id: CategoryId): string {
  return CATEGORY_BY_ID.get(id)?.label ?? id;
}

export function isCategoryId(value: string | null | undefined): value is CategoryId {
  return Boolean(value && CATEGORY_BY_ID.has(value as CategoryId));
}

/** Old Explore audience/task URL params → nearest new category. */
const LEGACY_PARAM_MAP: Record<string, CategoryId> = {
  developers: "coding",
  marketers: "writing-marketing",
  marketing: "writing-marketing",
  founders: "agents-automation",
  creators: "video-audio",
  researchers: "research-documents",
  designers: "images-design",
  hackers: "security-safety",
  // Old taxonomy task ids
  agents: "agents-automation",
  "agents-mcp": "agents-automation",
  automation: "agents-automation",
  "local-ai": "local-private",
  "app-dev": "coding",
  coding: "coding",
  "research-docs": "research-documents",
  "audio-voice": "video-audio",
  video: "video-audio",
  "images-ui": "images-design",
  "marketing-copy": "writing-marketing",
  security: "security-safety",
};

export function categoryFromLegacyParam(value: string | null | undefined): CategoryId | null {
  if (!value) return null;
  if (isCategoryId(value)) return value;
  const bySlug = CATEGORY_BY_SLUG.get(value);
  if (bySlug) return bySlug.id;
  return LEGACY_PARAM_MAP[value.toLowerCase()] ?? null;
}

export interface CategoryAssignmentInput {
  title: string;
  description?: string | null;
  /** Tags/topics (GitHub topics, HF tags) — strong evidence. */
  tags?: readonly (string | null | undefined)[];
  /** Internal collector lane / old app category / pipeline tag — weak hint only. */
  internalCategory?: string | null;
  internalCategories?: readonly (string | null | undefined)[];
  kinds?: readonly string[];
  /** Hugging Face pipeline tag for models, e.g. "text-to-speech". */
  pipelineTag?: string | null;
  /** Collector already classified this as an agent/security tool. */
  agentEcosystem?: boolean;
  securityEcosystem?: boolean;
}

type Rule = { category: CategoryId; phrases: string[] };

/**
 * Purpose phrases. Deliberately specific: single broad words like "content",
 * "social", "local" or "agent" alone in a long description caused the old
 * taxonomy's false positives, so most rules need a purpose+context phrase.
 * Title/tag matches score higher than description matches (see below), which
 * is what lets a bare title word like "TTS" count while a passing mention
 * in a README summary does not.
 */
const RULES: Rule[] = [
  {
    category: "security-safety",
    phrases: [
      "pentest", "penetration test", "vulnerability scan", "vulnerability assessment",
      "red team", "red-team", "guardrail", "agent firewall", "ai firewall",
      "prompt injection defense", "prompt injection detection", "jailbreak detection", "firewall",
      "security scanner", "security audit", "threat detection", "malware",
      "ethical hacking", "offensive security", "security research", "ctf",
      "exploit", "sast", "dast", "fuzzing", "fuzzer", "safety filter",
      "content moderation", "ai safety", "security & ethical hacking", "cve",
      "ai security", "security tool", "security platform",
    ],
  },
  {
    category: "video-audio",
    phrases: [
      "text-to-speech", "text to speech", "speech-to-text", "speech to text",
      "tts", "asr", "automatic speech recognition", "speech recognition",
      "speech synthesis", "voice cloning", "voice clone", "voice generation",
      "voice assistant", "dictation", "transcription", "transcribe",
      "audio generation", "music generation", "generate music", "song generation",
      "vocals", "lipsync", "lip sync", "video generation", "generate video",
      "text-to-video", "text to video", "image-to-video", "image to video",
      "video editing", "video editor", "video creation", "short drama",
      "audio to audio", "audio classification", "text to audio", "audio model",
      "speech model", "voice model", "music model", "video model",
      "sound effect", "podcast", "subtitles", "captions", "dubbing", "video generator",
      "ai video", "novel to video", "animation studio", "ai animation",
      "suno", "elevenlabs", "whisper",
    ],
  },
  {
    category: "images-design",
    phrases: [
      "text-to-image", "text to image", "image generation", "generate images",
      "image editing", "image editor", "edit images", "face swap", "faceswap",
      "headswap", "image design", "design studio", "ui design", "ux design",
      "interface design", "wireframe", "prototyping", "figma", "illustration",
      "photo editing", "image classification", "image to 3d", "3d generation",
      "generate 3d", "image model", "vision model", "image-text-to-text",
      "image text to text", "zero shot image classification", "object detection",
      "image segmentation", "inpainting", "outpainting", "upscaling", "upscaler",
      "background removal", "logo generation", "design tool", "graphic design",
      "diffusion", "stable diffusion", "editable layers", "flat image",
      "visual references", "design instructions", "editable designs", "ai canvas", "3d model",
    ],
  },
  {
    category: "writing-marketing",
    phrases: [
      "copywriting", "copywriter", "seo tool", "seo ", "search engine optimization",
      "marketing tool", "marketing platform", "marketing automation", "email marketing",
      "social media marketing", "social media content", "content marketing",
      "blog writing", "write blog", "article writing", "writing assistant",
      "ai writer", "content creation tool", "campaign management", "ad copy",
      "prompt library", "prompt collection", "prompts for", "newsletter tool",
      "growth tool", "landing page copy", "product description generator",
      "prompts", "product promos", "promo video", "content creation",
    ],
  },
  {
    category: "research-documents",
    phrases: [
      "rag", "retrieval augmented", "retrieval-augmented", "embeddings",
      "embedding model", "sentence similarity", "feature extraction", "text ranking",
      "document qa", "chat with pdf", "pdf chat", "document search",
      "knowledge base", "knowledge graph", "research paper", "papers",
      "literature review", "note taking", "note-taking", "notes app",
      "vector database", "vector search", "semantic search", "document understanding",
      "ocr", "summarization", "summarize documents", "research assistant",
      "academic", "citation",
    ],
  },
  {
    category: "local-private",
    phrases: [
      "run locally", "runs locally", "local llm", "local ai", "local model",
      "self-hosted", "self hosted", "self-hosting", "on-device", "on device",
      "offline ai", "private ai", "privacy-first", "gguf", "quantization",
      "quantized", "ollama", "llama.cpp", "mlx", "in your browser",
      "browser-based inference", "webgpu", "run on your", "local inference",
    ],
  },
  {
    category: "agents-automation",
    phrases: [
      "ai agent", "ai agents", "agent framework", "agent platform", "agent tools",
      "multi-agent", "multi agent", "autonomous agent", "agentic", "mcp server",
      "mcp-server", "model context protocol", "workflow automation",
      "automation platform", "automate workflows", "business process automation",
      "workflow builder", "integration platform", "agent ecosystem",
      "agent infrastructure", "agent orchestration", "task automation",
      "browser agent", "computer use agent", "coding agent", "cloud agents",
      "agents for", "agent for", "builds the agents", "want automated",
    ],
  },
  {
    category: "coding",
    phrases: [
      "coding assistant", "code assistant", "code generation", "generate code",
      "ai coding", "developer tool", "developer tools", "devtool", "sdk",
      "api inference", "inference api", "model serving", "inference engine",
      "inference platform", "code review", "programming assistant",
      "software engineering", "ide extension", "vscode", "vs code",
      "github copilot", "code completion", "autocomplete code", "cli tool",
      "command line tool", "developer infrastructure", "api platform",
      "build apps", "app builder", "website builder", "web development",
      "full-stack", "full stack", "framework for building", "library for",
      "claude code", "software development", "post-training", "training stack",
      "llm gateway", "model router", "api gateway", "coding agent",
      "terminal assistant", "developer platform", "build software", "pull request",
    ],
  },
  {
    category: "chat-assistants",
    phrases: [
      "chatbot", "chat assistant", "ai assistant", "personal assistant",
      "chat interface", "chat ui", "chat client", "conversational ai",
      "chat with", "assistant that", "virtual assistant", "ai companion",
      "text generation", "language model", "large language model", "llm chat",
      "chat model", "instruction tuned", "instruct model", "frontier model", "flash model",
    ],
  },
];

/** Pipeline tag → category, for models. Raw tag itself stays internal. */
const PIPELINE_CATEGORY: Record<string, CategoryId> = {
  "text-to-speech": "video-audio",
  "automatic-speech-recognition": "video-audio",
  "audio-to-audio": "video-audio",
  "audio-classification": "video-audio",
  "text-to-audio": "video-audio",
  "voice-activity-detection": "video-audio",
  "text-to-video": "video-audio",
  "image-to-video": "video-audio",
  "video-to-video": "video-audio",
  "image-text-to-video": "video-audio",
  "text-to-image": "images-design",
  "image-to-image": "images-design",
  "image-classification": "images-design",
  "zero-shot-image-classification": "images-design",
  "image-feature-extraction": "images-design",
  "image-to-3d": "images-design",
  "object-detection": "images-design",
  "image-segmentation": "images-design",
  "depth-estimation": "images-design",
  "sentence-similarity": "research-documents",
  "feature-extraction": "research-documents",
  "text-ranking": "research-documents",
  "document-question-answering": "research-documents",
  "visual-question-answering": "research-documents",
  "question-answering": "research-documents",
  "summarization": "research-documents",
  translation: "writing-marketing",
  "text-generation": "chat-assistants",
  "image-text-to-text": "chat-assistants",
  "any-to-any": "chat-assistants",
  "fill-mask": "chat-assistants",
  "token-classification": "chat-assistants",
  "text-classification": "chat-assistants",
  "zero-shot-classification": "chat-assistants",
  "image-to-text": "images-design",
  "time-series-forecasting": "research-documents",
};

/** Internal labels that are trustworthy hints (collector lanes that describe function). */
const INTERNAL_HINTS: Array<{ match: string; category: CategoryId; score: number }> = [
  { match: "ai agent ecosystem", category: "agents-automation", score: 3 },
  // "Agent tools & integrations" was also unreliable (Qwen-Image via an
  // mcp-server topic) — no points; purpose phrases must decide.
  { match: "automation & integrations", category: "agents-automation", score: 3 },
  { match: "local ai & rag", category: "local-private", score: 3 },
  { match: "local ai & rag", category: "research-documents", score: 2 },
  { match: "generative media & audio", category: "video-audio", score: 1 },
  { match: "generative media", category: "images-design", score: 1 },
  { match: "speech & audio", category: "video-audio", score: 3 },
  { match: "design & ui/ux", category: "images-design", score: 3 },
  { match: "marketing & growth", category: "writing-marketing", score: 3 },
  { match: "ai security & guardrails", category: "security-safety", score: 3 },
  { match: "security & ethical hacking", category: "security-safety", score: 3 },
  { match: "model apis & inference", category: "coding", score: 2 },
  { match: "hugging face ai papers", category: "research-documents", score: 3 },
  // "Developer tools & infrastructure" was the old default bucket (41% of
  // apps, half wrong) — it earns no points. Function phrases must decide.
];

function normalize(value: string): string {
  return ` ${value.toLowerCase().replace(/[-_/]+/g, " ").replace(/\s+/g, " ")} `;
}

function phraseHits(haystack: string, phrases: string[]): number {
  let hits = 0;
  for (const phrase of phrases) {
    if (haystack.includes(phrase.replace(/-/g, " "))) hits += 1;
  }
  return hits;
}

/**
 * Assign up to 3 visitor categories, strongest evidence first.
 * Models always include "models" (as the last slot unless it is the only
 * evidence). Returns [] when nothing matches — no default bucket.
 */
export function assignCategories(input: CategoryAssignmentInput): CategoryId[] {
  const title = normalize(input.title ?? "");
  const description = normalize(input.description ?? "");
  const tags = normalize(
    (input.tags ?? []).filter((t): t is string => Boolean(t)).join(" "),
  );
  const scores = new Map<CategoryId, number>();
  const add = (id: CategoryId, points: number) => {
    if (points > 0) scores.set(id, (scores.get(id) ?? 0) + points);
  };

  for (const rule of RULES) {
    // Title/tag evidence is strong; description needs purpose phrases and
    // counts less, so a passing mention cannot outvote the title.
    add(rule.category, Math.min(phraseHits(title, rule.phrases), 2) * 3);
    add(rule.category, Math.min(phraseHits(tags, rule.phrases), 3) * 3);
    const descHits = phraseHits(description, rule.phrases);
    // One specific purpose phrase in the description is real evidence;
    // extra phrases add a little, capped so long READMEs can't dominate.
    if (descHits > 0) add(rule.category, Math.min(2 + descHits, 5));
  }

  // Bare title/tag words that are unambiguous on their own.
  const titleTags = `${title} ${tags}`;
  if (/\b(tts|asr)\b/.test(titleTags)) add("video-audio", 3);
  if (/\bmcp\b/.test(titleTags)) add("agents-automation", 3);
  if (/\bseo\b/.test(titleTags)) add("writing-marketing", 3);
  if (/\brag\b/.test(titleTags)) add("research-documents", 3);
  if (/\bgguf\b/.test(titleTags)) add("local-private", 3);
  if (/\bchatbot\b/.test(titleTags)) add("chat-assistants", 3);
  if (/\b(coding|code|developer|cli)\b/.test(titleTags)) add("coding", 3);
  if (/\b(prompts|copywriting|marketing)\b/.test(titleTags)) add("writing-marketing", 3);
  if (/\b(diffusion|comfyui)\b/.test(titleTags)) add("images-design", 3);

  const internal = [input.internalCategory, ...(input.internalCategories ?? [])]
    .filter((v): v is string => Boolean(v))
    .map((v) => v.toLowerCase());
  for (const label of internal) {
    for (const hint of INTERNAL_HINTS) {
      if (label === hint.match) add(hint.category, hint.score);
    }
  }
  if (input.agentEcosystem) add("agents-automation", 3);
  if (input.securityEcosystem) add("security-safety", 3);

  const isModel = (input.kinds ?? []).includes("models");
  if (input.pipelineTag) {
    const mapped = PIPELINE_CATEGORY[input.pipelineTag.toLowerCase()];
    if (mapped) add(mapped, 4);
  }

  const ranked = [...scores.entries()]
    .filter(([, score]) => score >= 3)
    .sort((a, b) => b[1] - a[1] || CATEGORIES.findIndex((c) => c.id === a[0]) - CATEGORIES.findIndex((c) => c.id === b[0]))
    .map(([id]) => id);

  const result = ranked.slice(0, isModel ? 2 : 3);
  if (isModel && !result.includes("models")) result.push("models");
  return result.slice(0, 3);
}

/** Primary visitor label, or honest "Uncategorized" when unassigned. */
export function primaryCategoryLabel(categories: readonly CategoryId[]): string {
  return categories.length > 0 ? categoryLabel(categories[0]) : "Uncategorized";
}

/**
 * Search synonyms: visitor words → category ids, so "copywriting" finds
 * Writing & marketing tools even when no tool description uses the word.
 */
export function categoriesForSearchTerm(term: string): CategoryId[] {
  const normalized = term.trim().toLowerCase();
  if (!normalized) return [];
  const matches: CategoryId[] = [];
  for (const category of CATEGORIES) {
    const words = [category.label.toLowerCase(), ...category.synonyms];
    if (words.some((w) => w === normalized || normalized.includes(w) || w.includes(normalized))) {
      // Avoid one-letter/short terms matching everything via substring.
      if (normalized.length >= 3) matches.push(category.id);
    }
  }
  return matches;
}

/** All searchable category text for an entity (labels + synonyms). */
export function categorySearchText(categories: readonly CategoryId[]): string {
  return categories
    .map((id) => {
      const def = CATEGORY_BY_ID.get(id);
      return def ? `${def.label} ${def.synonyms.join(" ")}` : id;
    })
    .join(" ");
}

/** Visitor categories for a raw collector item (RSS / API surfaces). */
export function assignCategoriesForRadarItem(item: {
  title: string;
  description?: string | null;
  readme_summary?: string | null;
  category?: string | null;
  categories?: readonly string[];
  topics?: readonly string[];
  tags?: readonly string[];
  agent_ecosystem?: boolean;
  security_ecosystem?: boolean;
}): CategoryId[] {
  return assignCategories({
    title: item.title,
    description: item.description || item.readme_summary || "",
    tags: [...(item.topics ?? []), ...(item.tags ?? [])],
    internalCategory: item.category,
    internalCategories: item.categories,
    kinds: ["repos"],
    agentEcosystem: item.agent_ecosystem,
    securityEcosystem: item.security_ecosystem,
  });
}

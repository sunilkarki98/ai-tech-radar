function normalizeLookupKey(rawUrl) {
  try {
    const url = new URL(rawUrl.trim());
    url.hash = "";
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    if (url.hostname === "github.com") {
      url.pathname = url.pathname.replace(/\/+$/, "").replace(/\.git$/i, "").toLowerCase() || "/";
    } else if (url.pathname !== "/") {
      url.pathname = url.pathname.replace(/\/+$/, "") || "/";
    }
    return url.toString();
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export const VERIFIED_ENRICHMENT_ENTRIES = [
  {
    canonicalKey: "https://github.com/heygen-com/hyperframes",
    verifiedAt: "2026-12-08",
    pricingTier: "open_source_free",
    pricingNote: "Apache-2.0 open-source editor and MP4 renderer with a free Studio app.",
    pricingUrl: "https://github.com/heygen-com/hyperframes",
    useCase: "Programmatically assemble HTML/motion compositions and render MP4 videos directly or alongside coding agents.",
    whoShouldUse: ["Video creators wanting scriptable templates", "Developers building automated video pipelines"],
    whoShouldNotUse: ["Creators looking only for drag-and-drop timeline editing with stock B-roll included"],
    hardwareNotes: "Runs locally via Node/Chromium rendering; GPU speeds up heavy encoding.",
    limitations: ["Does not supply stock voiceover or footage by itself — pair with TTS/image tools."],
    taskOverrides: ["video-production", "app-dev"],
  },
  {
    canonicalKey: "https://huggingface.co/spaces/hf-audio/open_tts_leaderboard",
    verifiedAt: "2026-12-08",
    pricingTier: "open_source_free",
    pricingNote: "Free public Hugging Face benchmark Space comparing open and commercial TTS models.",
    pricingUrl: "https://huggingface.co/spaces/hf-audio/open_tts_leaderboard",
    useCase: "Compare naturalness and objective metrics across text-to-speech models before choosing a voiceover engine.",
    whoShouldUse: ["Creators picking a free/open TTS voiceover model", "Audio engineers benchmarking speech quality"],
    whoShouldNotUse: ["Users expecting an all-in-one hosted podcast or studio timeline editor"],
    limitations: ["Leaderboard/evaluation Space; running selected models locally or via API happens externally."],
    taskOverrides: ["audio-voice", "research-docs"],
  },
  {
    canonicalKey: "https://huggingface.co/spaces/inclusionAI/ming-image-0-2-design",
    verifiedAt: "2026-12-08",
    pricingTier: "open_source_free",
    pricingNote: "Free hosted demo on Hugging Face Spaces (shared public compute limits).",
    pricingUrl: "https://huggingface.co/spaces/inclusionAI/ming-image-0-2-design",
    useCase: "Generate text-rich visual designs, posters, thumbnails, and graphic layouts cleanly.",
    whoShouldUse: ["Marketers and creators making thumbnails or text-heavy visual graphics", "Designers prototyping layouts"],
    whoShouldNotUse: ["High-volume batch teams needing guaranteed SLAs without self-hosting"],
    hardwareNotes: "Hosted in browser on Hugging Face ZeroGPU/shared queue.",
    limitations: ["Public Space queue limits throughput; check model card for commercial weights license."],
    taskOverrides: ["image-design", "ui-design", "marketing-content"],
  },
  {
    canonicalKey: "https://huggingface.co/spaces/3d-arena/3d-arena",
    verifiedAt: "2026-12-08",
    pricingTier: "open_source_free",
    pricingNote: "Free public Hugging Face Space for blind side-by-side image-to-3D model evaluation.",
    pricingUrl: "https://huggingface.co/spaces/3d-arena/3d-arena",
    useCase: "Compare image-to-3D generators blindly to find which model best converts concept art into 3D meshes.",
    whoShouldUse: ["3D artists and game/product designers testing image-to-3D quality"],
    whoShouldNotUse: ["Production CAD/rigging pipelines requiring guaranteed topology"],
    limitations: ["Evaluation arena rather than an automated batch API."],
    taskOverrides: ["image-design"],
  },
  {
    canonicalKey: "https://github.com/unslothai/unsloth",
    verifiedAt: "2026-12-08",
    pricingTier: "open_source_free",
    pricingNote: "Apache-2.0 open-source local UI and training engine for LLMs and diffusion models.",
    pricingUrl: "https://github.com/unslothai/unsloth",
    useCase: "Run and fine-tune open-weights models (GGUF, MLX, Qwen, DeepSeek, FLUX) efficiently on local hardware.",
    whoShouldUse: ["Developers and researchers running or fine-tuning models locally on consumer GPUs or Apple Silicon"],
    whoShouldNotUse: ["Non-technical users who only want hosted browser apps without local setup"],
    hardwareNotes: "Supports consumer NVIDIA GPUs and Apple Silicon MLX; larger models still require higher VRAM/RAM.",
    limitations: ["Requires local Python environment and compatible hardware for training/inference."],
    taskOverrides: ["local-ai", "research-docs"],
  },
  {
    canonicalKey: "https://n8n.io",
    verifiedAt: "2026-12-08",
    pricingTier: "freemium",
    pricingNote: "Source-available workflow engine (self-hostable Community edition; paid managed cloud plans on n8n.io).",
    pricingUrl: "https://n8n.io/",
    useCase: "Visual + code workflow automation connecting AI models, APIs, webhooks, and business tools.",
    whoShouldUse: ["Automation builders, founders, and marketers chaining AI steps with 400+ app integrations"],
    whoShouldNotUse: ["Teams needing pure Apache/MIT permissive licensing for commercial SaaS redistribution (check Fair-Code license)"],
    hardwareNotes: "Lightweight Docker/Node self-host or managed cloud.",
    limitations: ["Sustainable Use / Fair-Code license has commercial hosting restrictions; LLM API usage billed separately."],
    taskOverrides: ["automation", "agents-mcp", "marketing-content"],
  },
  {
    canonicalKey: "https://github.com/firecrawl/firecrawl",
    verifiedAt: "2026-12-08",
    pricingTier: "freemium",
    pricingNote: "AGPL-3.0 open-source self-hostable crawler; managed hosted API has free/paid tiers.",
    pricingUrl: "https://github.com/firecrawl/firecrawl",
    useCase: "Convert websites into clean LLM-ready markdown and structured data for RAG or agents.",
    whoShouldUse: ["Developers and automation builders feeding live web data into AI workflows"],
    whoShouldNotUse: ["Projects that cannot comply with AGPL-3.0 when self-hosting without a commercial license"],
    limitations: ["Managed cloud free credits are finite; self-hosting JS-heavy rendering needs headless browser workers."],
    taskOverrides: ["automation", "agents-mcp", "research-docs"],
  },
  {
    canonicalKey: "https://deusdata.github.io/codebase-memory-mcp",
    verifiedAt: "2026-12-08",
    pricingTier: "open_source_free",
    pricingNote: "MIT-licensed open-source local MCP server and CLI.",
    pricingUrl: "https://github.com/DeusData/codebase-memory-mcp",
    useCase: "Index repositories, docs, and infra into a persistent local knowledge graph queried via MCP.",
    whoShouldUse: ["Developers using Claude Code, Codex, Cursor, or Gemini CLI on multi-module codebases"],
    whoShouldNotUse: ["No-code users not running local coding agents"],
    hardwareNotes: "Runs locally via native CLI with low CPU/RAM footprint.",
    limitations: ["Designed specifically for codebases and coding-agent MCP clients."],
    taskOverrides: ["app-dev", "agents-mcp"],
  },
  {
    canonicalKey: "https://github.com/Graphify-Labs/graphify",
    verifiedAt: "2026-12-08",
    pricingTier: "open_source_free",
    pricingNote: "Apache-2.0 open-source local AST & document knowledge-graph skill.",
    pricingUrl: "https://github.com/Graphify-Labs/graphify",
    useCase: "Turn codebases, SQL schemas, configs, and PDFs into explainable local knowledge graphs without a vector database.",
    whoShouldUse: ["Developers and technical researchers querying structured project knowledge locally"],
    whoShouldNotUse: ["Users wanting a hosted visual SaaS portal"],
    limitations: ["Runs via Python CLI / coding-agent skill integration."],
    taskOverrides: ["research-docs", "app-dev", "agents-mcp"],
  },
  {
    canonicalKey: "https://github.com/Leonxlnx/taste-skill",
    verifiedAt: "2026-12-08",
    pricingTier: "open_source_free",
    pricingNote: "MIT-licensed open-source agent skill pack.",
    pricingUrl: "https://github.com/Leonxlnx/taste-skill",
    useCase: "Guide AI coding agents with structured art direction and real browser checks instead of generic templates.",
    whoShouldUse: ["Designers and builders shipping landing pages or web UIs with coding agents"],
    whoShouldNotUse: ["Users looking for a standalone visual design SaaS without a coding agent"],
    limitations: ["Skill instruction pack for compatible coding agents; requires an agent/model to execute."],
    taskOverrides: ["ui-design", "app-dev"],
  },
  {
    canonicalKey: "https://github.com/f/prompts.chat",
    verifiedAt: "2026-12-08",
    pricingTier: "open_source_free",
    pricingNote: "Free open-source prompt library that can also be self-hosted privately.",
    pricingUrl: "https://github.com/f/prompts.chat",
    useCase: "Discover, adapt, and organize tested prompts across writing, coding, marketing, and analysis.",
    whoShouldUse: ["Anyone learning prompt patterns or sharing prompts across workflows"],
    whoShouldNotUse: ["Users expecting an execution runtime by itself"],
    limitations: ["Community prompt collection — always adapt prompts to your target model and inputs."],
    taskOverrides: ["marketing-content", "app-dev", "research-docs"],
  },
  {
    canonicalKey: "https://papersgpt.com/en",
    verifiedAt: "2026-12-08",
    pricingTier: "free_tier",
    pricingNote: "Open-source Zotero plugin; works with free local models or your own API key.",
    pricingUrl: "https://github.com/papersgpt/papersgpt-for-zotero",
    useCase: "Batch-read PDFs inside Zotero, track new field research, and generate cited reports.",
    whoShouldUse: ["Researchers and students already managing citations in Zotero"],
    whoShouldNotUse: ["Users who do not use Zotero or want web-only team workspaces"],
    limitations: ["Requires Zotero desktop plus either local Ollama/LM Studio or your own model API key."],
    taskOverrides: ["research-docs"],
  },
  {
    canonicalKey: "https://qwenlm.github.io/qwen-code-docs/en/users/overview",
    verifiedAt: "2026-12-08",
    pricingTier: "open_source_free",
    pricingNote: "Open-source CLI coding agent (model usage depends on connected provider or local endpoint).",
    pricingUrl: "https://github.com/QwenLM/qwen-code",
    useCase: "Run an open-source terminal coding agent to edit repos, run tests, and automate engineering tasks.",
    whoShouldUse: ["Developers comfortable working in a terminal who want an inspectable open-source coding agent"],
    whoShouldNotUse: ["Non-developers seeking a visual web builder"],
    limitations: ["Requires connecting a local model endpoint or API provider key."],
    taskOverrides: ["app-dev", "agents-mcp"],
  },
  {
    canonicalKey: "https://codecainehq.com",
    verifiedAt: "2026-12-08",
    pricingTier: "free_tier",
    pricingNote: "Advertised as free on Mac and web in its launch listing; verify hosted terms on codecainehq.com.",
    pricingUrl: "https://codecainehq.com/",
    useCase: "Visually adjust live app elements on an infinite canvas and sync edits back into code via your AI agent.",
    whoShouldUse: ["Designers and frontend builders bridging visual tweaks and AI code generation"],
    whoShouldNotUse: ["Backend-only or non-web workflows"],
    limitations: ["Check current account/cloud limits directly on the official site."],
    taskOverrides: ["image-design", "app-dev"],
  },
];

const ENRICHMENT_BY_KEY = new Map(
  VERIFIED_ENRICHMENT_ENTRIES.map((entry) => [normalizeLookupKey(entry.canonicalKey), entry]),
);

export function findVerifiedEnrichment(urls) {
  for (const url of urls) {
    if (!url) continue;
    const match = ENRICHMENT_BY_KEY.get(normalizeLookupKey(url));
    if (match) return match;
  }
  return undefined;
}

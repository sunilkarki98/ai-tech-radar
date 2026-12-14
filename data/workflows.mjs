export const CURATED_WORKFLOWS = [
  {
    slug: "faceless-educational-video",
    title: "Produce faceless educational videos with free & open AI tools",
    summary:
      "Turn an outline and narration script into a finished, captioned MP4 explainer video using open voice evaluation, design thumbnails, and programmatic video assembly.",
    taskId: "video-production",
    costProfile: "Free & open-source stack",
    estimatedCostNote: "Free when running local/open-source steps; optional paid API credits if substituting hosted TTS.",
    estimatedTime: "30–60 minutes per short explainer",
    intendedOutcome: "A ready-to-upload 1080p MP4 educational video plus custom cover graphic.",
    inputs: [
      "Video topic & 5-bullet outline",
      "Target runtime (e.g. 60–180 seconds)",
      "Narration script in plain text",
    ],
    expectedOutputs: [
      "Spoken narration audio track",
      "Custom thumbnail / title card graphic",
      "Rendered MP4 video composition",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Structure prompts & refine script pacing",
        action: "Use tested instructional writing prompts to tighten hooks, slide captions, and spoken sentences.",
        recommendedToolTitle: "f/prompts.chat",
        recommendedToolSlug: "f--prompts-chat",
        freeAlternativeNote: "Fully open-source prompt library; copy and adapt with any free chat model.",
        paidAlternativeNote: "Team prompt hubs in hosted suites.",
        examplePrompt:
          "Rewrite this 250-word topic note into 6 short visual scenes. For each scene output: [On-screen heading (max 6 words)] and [Spoken narration (18-24 words, conversational)].",
      },
      {
        stepNumber: 2,
        title: "Select a natural open text-to-speech voice",
        action: "Compare naturalness and speech clarity on the public TTS benchmark before generating narration.",
        recommendedToolTitle: "Open TTS Leaderboard",
        recommendedToolSlug: "open-tts-leaderboard",
        freeAlternativeNote: "Free Hugging Face Space for comparing open-weights speech models.",
        paidAlternativeNote: "Hosted neural voice APIs when commercial SLA speed is needed.",
      },
      {
        stepNumber: 3,
        title: "Create clean title cards & video cover graphic",
        action: "Generate legible text-first posters and thumbnail visuals sized for widescreen or vertical video.",
        recommendedToolTitle: "Ming Image Design Studio",
        recommendedToolSlug: "ming-image-design-studio",
        freeAlternativeNote: "Free public Hugging Face Space (shared queue limits apply).",
        paidAlternativeNote: "Dedicated design subscriptions or paid image endpoints.",
      },
      {
        stepNumber: 4,
        title: "Assemble motion slides & render final MP4",
        action: "Combine visual scenes, captions, and audio into repeatable HTML-to-MP4 templates.",
        recommendedToolTitle: "heygen-com/hyperframes",
        recommendedToolSlug: "heygen-com--hyperframes",
        freeAlternativeNote: "Apache-2.0 open-source local renderer via Node & Chromium.",
        paidAlternativeNote: "Browser-based cloud video editors.",
      },
    ],
    dependencies: ["Node.js / Chromium locally for Hyperframes rendering", "Audio export from chosen TTS runtime"],
    limitations: [
      "Open TTS Leaderboard compares models — actual audio synthesis runs in the model Space or locally.",
      "Programmatic HTML/MP4 rendering requires basic familiarity with templates or CLI agents.",
    ],
  },
  {
    slug: "private-local-llm-assistant",
    title: "Run & specialize a private open-weights LLM on local hardware",
    summary:
      "Download, quantize, run, and optionally fine-tune open language models privately without sending sensitive documents to external APIs.",
    taskId: "local-ai",
    costProfile: "Open-source / $0 API cost",
    estimatedCostNote: "Zero recurring API fees; depends on your existing GPU/Apple Silicon RAM.",
    estimatedTime: "20–45 minutes initial setup",
    intendedOutcome: "A working local chat/coding endpoint tuned on your hardware.",
    inputs: [
      "Target GPU VRAM or unified RAM budget (e.g. 8GB, 16GB, 24GB+)",
      "Sample tasks or domain examples if fine-tuning",
    ],
    expectedOutputs: [
      "Local GGUF / MLX inference server or UI",
      "Optionally LoRA-adapted open model weights",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Set up Unsloth Studio & pick hardware-matched weights",
        action: "Install Unsloth locally to launch open LLMs (Qwen, DeepSeek, GGUF/MLX) or prepare lightweight LoRA training.",
        recommendedToolTitle: "unslothai/unsloth",
        recommendedToolSlug: "unslothai--unsloth",
        freeAlternativeNote: "Apache-2.0 open source; supports consumer NVIDIA GPUs and Apple Silicon MLX.",
        examplePrompt:
          "Evaluate whether a 7B/8B 4-bit GGUF model fits comfortably with 8GB VRAM alongside context memory.",
      },
      {
        stepNumber: 2,
        title: "Connect terminal coding or doc workflows locally",
        action: "Point an open CLI coding agent at your local OpenAI-compatible endpoint for offline/private repo work.",
        recommendedToolTitle: "qwen code",
        recommendedToolSlug: "qwen-code",
        freeAlternativeNote: "Open-source CLI agent configurable to local OpenAI-compatible servers.",
      },
      {
        stepNumber: 3,
        title: "Index local codebase or docs without cloud vector DBs",
        action: "Build a zero-cloud local knowledge graph so your local model answers with exact file context.",
        recommendedToolTitle: "Graphify-Labs/graphify",
        recommendedToolSlug: "graphify-labs--graphify",
        freeAlternativeNote: "Apache-2.0 local AST/document graph skill.",
      },
    ],
    dependencies: ["Python environment", "Compatible GPU (NVIDIA CUDA) or Apple Silicon RAM"],
    limitations: [
      "Large 32B+ or 70B+ models still exceed consumer laptop memory without aggressive quantization.",
      "Local latency is slower than hosted datacenter clusters.",
    ],
  },
  {
    slug: "automated-web-research-briefing",
    title: "Automate scheduled web research & competitor briefings",
    summary:
      "Turn competitor sites, release notes, and docs pages into clean Markdown digests routed automatically to Slack, email, or Notion.",
    taskId: "automation",
    costProfile: "Self-hostable freemium stack",
    estimatedCostNote: "Self-hostable open-source core for crawling & orchestration; API tokens for synthesis.",
    estimatedTime: "45–90 minutes to build",
    intendedOutcome: "Automated recurring briefing workflow converting target URLs into structured summaries.",
    inputs: [
      "List of 5–20 URLs (changelogs, docs, competitor pages)",
      "Summary template & delivery channel",
    ],
    expectedOutputs: [
      "Clean normalized Markdown snapshots",
      "Scheduled change digest sent to your workspace",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Extract clean Markdown from JavaScript-rendered pages",
        action: "Crawl target URLs into clean LLM-ready Markdown while stripping navigation clutter.",
        recommendedToolTitle: "firecrawl/firecrawl",
        recommendedToolSlug: "firecrawl--firecrawl",
        freeAlternativeNote: "AGPL-3.0 self-hostable repo or managed API free starter credits.",
      },
      {
        stepNumber: 2,
        title: "Orchestrate schedules, diffs, and delivery with n8n",
        action: "Trigger Firecrawl on a cron schedule, summarize deltas via your chosen LLM, and post digests.",
        recommendedToolTitle: "n8n",
        recommendedToolSlug: "n8n",
        freeAlternativeNote: "Self-hostable n8n Community edition via Docker.",
        paidAlternativeNote: "n8n Cloud managed hosting if you prefer zero server ops.",
        examplePrompt:
          "Compare yesterday's Markdown snapshot with today's. Ignore styling edits; list only pricing changes, new features, or deprecations in 3 concise bullets.",
      },
      {
        stepNumber: 3,
        title: "Standardize summarization prompts",
        action: "Keep extraction and summary prompts structured cleanly for deterministic digests.",
        recommendedToolTitle: "f/prompts.chat",
        recommendedToolSlug: "f--prompts-chat",
        freeAlternativeNote: "Open-source prompt templates.",
      },
    ],
    dependencies: ["Docker host for self-hosting or API keys for hosted tiers", "An LLM API or local endpoint"],
    limitations: [
      "Sites protected by strict anti-bot CAPTCHAs or private logins cannot be automated.",
      "Check Firecrawl AGPL-3.0 and n8n Fair-Code terms before commercial SaaS redistribution.",
    ],
  },
  {
    slug: "codebase-context-mcp-agent",
    title: "Give AI coding agents persistent codebase & doc graph memory",
    summary:
      "Stop wasting agent context windows grep-looping large repositories — index symbols, call paths, and schemas into a local MCP knowledge graph.",
    taskId: "agents-mcp",
    costProfile: "Open-source / Free",
    estimatedCostNote: "100% open-source MCP & graph tooling; runs locally alongside your coding agent.",
    estimatedTime: "15 minutes setup",
    intendedOutcome: "An MCP-connected local knowledge graph that coding agents query directly before editing.",
    inputs: [
      "Local Git repository (single or multi-service)",
      "MCP-compatible coding agent client",
    ],
    expectedOutputs: [
      "Indexed symbol/call graph database locally",
      "Faster, lower-token architecture navigation and code edits",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Index code, docs, and infra via Codebase Memory MCP",
        action: "Run the local MCP server so coding agents query callers, handlers, and definitions directly.",
        recommendedToolTitle: "Codebase Memory",
        recommendedToolSlug: "codebase-memory",
        freeAlternativeNote: "MIT-licensed open-source local MCP & CLI.",
      },
      {
        stepNumber: 2,
        title: "Add structured doc & SQL relationship mapping",
        action: "Complement symbol traces with cross-artifact AST and SQL/doc knowledge graphs.",
        recommendedToolTitle: "Graphify-Labs/graphify",
        recommendedToolSlug: "graphify-labs--graphify",
        freeAlternativeNote: "Apache-2.0 open-source local skill.",
      },
      {
        stepNumber: 3,
        title: "Execute multi-file tasks with an open terminal agent",
        action: "Connect the MCP server to an open CLI coding agent and run repository edits & verification tests.",
        recommendedToolTitle: "qwen code",
        recommendedToolSlug: "qwen-code",
        freeAlternativeNote: "Open-source CLI coding agent.",
        examplePrompt:
          "Trace inbound callers of the checkout handler using the codebase graph first, summarize invariants, then implement validation with unit tests.",
      },
    ],
    dependencies: ["MCP-compatible coding client", "Local Git checkout"],
    limitations: [
      "Graph indexes must refresh or re-index after large external git pulls.",
    ],
  },
  {
    slug: "high-craft-ai-landing-page",
    title: "Build a distinctive, non-generic website UI with AI coding agents",
    summary:
      "Avoid lookalike AI-generated SaaS templates by pairing art-direction agent skills, visual live editing, and clean code deployment.",
    taskId: "app-dev",
    costProfile: "Free & open-source core",
    estimatedCostNote: "Open-source skill specs + Codecaine's advertised free app (verify hosted limits on site).",
    estimatedTime: "1–2 hours",
    intendedOutcome: "A responsive, customized web landing page or app interface synced back cleanly to code.",
    inputs: [
      "Product positioning, target audience, and key conversion action",
      "Existing Next.js / React or HTML workspace",
    ],
    expectedOutputs: [
      "Cohesive styled components & copy",
      "Visually tuned layout verified in real browser viewports",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Apply intentional UI taste constraints to your coding agent",
        action: "Load art-direction rules so the coding agent picks deliberate typography, spacing, and hierarchy.",
        recommendedToolTitle: "Leonxlnx/taste-skill",
        recommendedToolSlug: "leonxlnx--taste-skill",
        freeAlternativeNote: "MIT-licensed open-source skill instruction pack.",
        examplePrompt:
          "Build an editorial single-column feature layout with crisp borders, readable 15px metadata, zero decorative gradients, and mobile single-column fallback.",
      },
      {
        stepNumber: 2,
        title: "Create bespoke hero graphics or product visuals",
        action: "Generate text-crisp product visuals or diagrams to replace generic stock placeholders.",
        recommendedToolTitle: "Ming Image Design Studio",
        recommendedToolSlug: "ming-image-design-studio",
        freeAlternativeNote: "Free public Hugging Face design Space.",
      },
      {
        stepNumber: 3,
        title: "Tweak live layout spacing directly in a visual canvas",
        action: "Refine live elements visually on canvas and sync clean diffs back to code.",
        recommendedToolTitle: "Codecaine",
        recommendedToolSlug: "codecaine",
        freeAlternativeNote: "Advertised free on Mac and web in launch notes; check official site for team tiers.",
      },
    ],
    dependencies: ["An AI coding agent client", "Local web dev server"],
    limitations: [
      "Skill packs require a compatible coding agent and LLM tokens.",
    ],
  },
  {
    slug: "academic-paper-synthesis-zotero",
    title: "Synthesize PDF research papers in Zotero with zero vendor lock-in",
    summary:
      "Turn dense paper collections inside Zotero into structured literature reviews and actionable notes using your choice of local or cloud models.",
    taskId: "research-docs",
    costProfile: "Open-source / BYO model",
    estimatedCostNote: "Plugin is free & open source; pair with local models for $0 or BYO API key.",
    estimatedTime: "20–40 minutes for a 10-paper batch",
    intendedOutcome: "Cited synthesis notes attached to Zotero collections.",
    inputs: [
      "PDF papers organized in Zotero",
      "Specific research questions or comparison criteria",
    ],
    expectedOutputs: [
      "Batch paper summaries preserving citations",
      "Structured comparison notes of methods and limitations",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Batch-read PDFs & ask structured questions inside Zotero",
        action: "Use papersgpt inside Zotero to extract methodology, datasets, and limitations from saved PDFs.",
        recommendedToolTitle: "papersgpt for zotero",
        recommendedToolSlug: "papersgpt-for-zotero",
        freeAlternativeNote: "Free Zotero plugin; works with local Ollama/LM Studio models or your own API key.",
        examplePrompt:
          "For each selected paper, extract: (1) Problem statement, (2) Dataset & hardware setup, (3) Measured failure modes, citing exact page numbers.",
      },
      {
        stepNumber: 2,
        title: "Optionally map concept relationships into a local graph",
        action: "Convert exported markdown literature notes into an explorable local knowledge graph.",
        recommendedToolTitle: "Graphify-Labs/graphify",
        recommendedToolSlug: "graphify-labs--graphify",
        freeAlternativeNote: "Apache-2.0 open source.",
      },
    ],
    dependencies: ["Zotero desktop installed", "Local model runtime or BYO API key"],
    limitations: [
      "LLM summaries can miss nuanced statistical tables — verify critical claims against original PDFs.",
    ],
  },
  {
    slug: "marketing-campaign-asset-kit",
    title: "Produce a launch campaign copy & visual creative kit",
    summary:
      "Combine structured prompt engineering, clean typography-aware graphic generation, and 3D concept previews for product launches.",
    taskId: "marketing-content",
    costProfile: "Free & open-source stack",
    estimatedCostNote: "All core tools offer free public Spaces or open-source libraries.",
    estimatedTime: "45 minutes",
    intendedOutcome: "Ad copy variants, social posters/thumbnails, and optional 3D hero asset.",
    inputs: [
      "One-sentence product value proposition & audience",
      "Required aspect ratios (16:9, 1:1, 9:16)",
    ],
    expectedOutputs: [
      "Channel-specific headlines and CTAs",
      "Text-clean promotional graphics",
      "Optional 3D concept mesh for product visuals",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Adapt tested marketing & positioning prompts",
        action: "Start from battle-tested copywriting prompts to draft clear, jargon-free launch messaging.",
        recommendedToolTitle: "f/prompts.chat",
        recommendedToolSlug: "f--prompts-chat",
        freeAlternativeNote: "Free open-source prompt catalog.",
        examplePrompt:
          "Draft 4 honest landing page hero headline + subheadline pairs for [product] focused on measurable outcomes without hype.",
      },
      {
        stepNumber: 2,
        title: "Generate promotional graphics & ad visuals",
        action: "Produce campaign visuals and clean typography overlays in Ming Image Design Studio.",
        recommendedToolTitle: "Ming Image Design Studio",
        recommendedToolSlug: "ming-image-design-studio",
        freeAlternativeNote: "Free public Hugging Face Space.",
      },
      {
        stepNumber: 3,
        title: "Benchmark image-to-3D hero objects when needed",
        action: "Test concept product images side-by-side on 3D Arena to pick the cleanest mesh generator.",
        recommendedToolTitle: "3D Arena",
        recommendedToolSlug: "3d-arena",
        freeAlternativeNote: "Free public Hugging Face evaluation Space.",
      },
    ],
    dependencies: ["Public Hugging Face Space availability for hosted Spaces"],
    limitations: [
      "Generated 3D meshes from blind evaluation may require cleanup before commercial rendering.",
      "Double-check model card licenses before commercial ad runs.",
    ],
  },
  {
    slug: "interactive-product-launch-hub",
    title: "Ship automated product launch alerts & feedback workflows",
    summary:
      "Connect GitHub releases, web scrapes, and AI summaries into automated launch notifications without manual copy-pasting.",
    taskId: "agents-mcp",
    costProfile: "Self-hostable freemium stack",
    estimatedCostNote: "Self-hostable open-source workflow & crawler nodes; pay only for optional cloud hosting or LLM API.",
    estimatedTime: "60 minutes",
    intendedOutcome: "Automated release trigger turning changelog updates into draft announcement posts.",
    inputs: [
      "GitHub repo releases or docs URL",
      "Announcement formatting prompt",
    ],
    expectedOutputs: [
      "Draft release changelog post + Slack/email alert",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Trigger workflow on GitHub or RSS event in n8n",
        action: "Watch repository releases or docs webhooks using n8n workflow triggers.",
        recommendedToolTitle: "n8n",
        recommendedToolSlug: "n8n",
        freeAlternativeNote: "Self-hostable Community edition.",
      },
      {
        stepNumber: 2,
        title: "Pull updated documentation pages for full context",
        action: "Fetch newly updated docs links via Firecrawl so announcements reflect real usage steps.",
        recommendedToolTitle: "firecrawl/firecrawl",
        recommendedToolSlug: "firecrawl--firecrawl",
        freeAlternativeNote: "Open-source self-hostable crawler.",
      },
      {
        stepNumber: 3,
        title: "Compile release summary using hyperframes / prompt templates",
        action: "Format concise release summaries or short automated announcement clips.",
        recommendedToolTitle: "heygen-com/hyperframes",
        recommendedToolSlug: "heygen-com--hyperframes",
        freeAlternativeNote: "Apache-2.0 open-source programmatic video renderer.",
      },
    ],
    dependencies: ["Webhook/API credentials for your target chat or email channel"],
    limitations: [
      "Keep human review in the loop before auto-publishing customer-facing announcements.",
    ],
  },
];

export function getWorkflowBySlug(slug) {
  return CURATED_WORKFLOWS.find((workflow) => workflow.slug === slug) ?? null;
}

export function findWorkflowsReferencingEntity(entitySlug) {
  return CURATED_WORKFLOWS.filter((workflow) =>
    workflow.steps.some((step) => step.recommendedToolSlug === entitySlug),
  );
}

import { compileKeywordPatterns, matchesAnyKeyword, normalizeMatchText } from "./text-match.mjs";

export const TASK_DEFINITIONS = [
  {
    id: "video-production",
    label: "Create & edit videos",
    shortLabel: "Video",
    description: "Generate clips, edit footage programmatically, and render educational or social videos.",
    capabilities: ["Video generation", "Programmatic video editing", "Animation & motion"],
    keywords: ["video", "mp4", "footage", "hyperframes", "remotion", "animate", "storyboard", "faceless"],
  },
  {
    id: "image-design",
    label: "Generate images",
    shortLabel: "Images",
    description: "Generate and edit images, illustrations, product visuals, and image-based assets.",
    capabilities: ["Image generation", "Image editing", "Image-to-3D generation"],
    keywords: [
      "image generation", "image generator", "image editing", "image editor",
      "text-to-image", "text to image", "image-to-image", "image to image",
      "image-to-3d", "image to 3d", "inpaint", "outpaint", "relight",
      "face swap", "faceswap", "headswap", "outfit swap",
      "diffusion", "stable diffusion", "flux", "comfyui",
      "midjourney", "dall e", "sdxl", "photo editing", "product shot",
      "image upscaling", "background removal", "image restoration",
    ],
  },
  {
    id: "ui-design",
    label: "UI & Design",
    shortLabel: "UI & Design",
    description: "Design interfaces, graphics, visual identities, layouts, and reusable design systems.",
    capabilities: ["UI/UX design", "Graphic design", "Design systems & prototyping", "3D visual assets"],
    keywords: [
      "figma", "wireframe", "ui builder", "ui component", "ui design",
      "design tool", "design system", "ui/ux", "generative ui",
      "interface design", "frontend design", "graphic design", "design studio",
      "visual design", "brand identity", "branding", "logo design",
      "vector graphics", "poster design", "presentation design",
      "infographic", "typography", "layout design", "prototyping",
      "prototype", "ux design", "product design", "icon design",
      "3d generative", "3d asset", "3d model", "3d face", "3d scene",
      "3d mesh", "3d studio", "interactive 3d",
    ],
  },
  {
    id: "audio-voice",
    label: "Create voiceovers & speech",
    shortLabel: "Audio & Voice",
    description: "Synthesize narration, transcribe speech, and evaluate open text-to-speech models.",
    capabilities: ["Text-to-speech", "Speech recognition", "Audio processing"],
    keywords: ["tts", "text-to-speech", "speech", "voice", "voiceover", "audio", "asr", "transcription", "narration"],
  },
  {
    id: "agents-mcp",
    label: "Build AI agents & MCP tools",
    shortLabel: "Agents & MCP",
    description: "Orchestrate multi-step agents, connect external tools via MCP, and evaluate agent reliability.",
    capabilities: ["Agent orchestration", "MCP server integrations", "Agent memory & evals"],
    keywords: ["agent", "mcp", "model context protocol", "tool calling", "skills", "langgraph", "langchain", "hermes", "guardrail"],
  },
  {
    id: "local-ai",
    label: "Run private local LLMs",
    shortLabel: "Local AI",
    description: "Run, quantize, and fine-tune open-weights language and diffusion models on your own hardware.",
    capabilities: ["Local inference", "Model fine-tuning", "Self-hosted serving"],
    keywords: ["local", "ollama", "llama.cpp", "llama-cpp", "gguf", "mlx", "unsloth", "quantization", "self-host", "fine-tun", "vllm", "open weight"],
  },
  {
    id: "automation",
    label: "Automate workflows & web tasks",
    shortLabel: "Automation",
    description: "Connect apps, crawl websites into clean markdown, and automate repetitive business processes.",
    capabilities: ["Workflow automation", "Web scraping & crawling", "Browser automation"],
    keywords: ["automation", "workflow", "n8n", "scrape", "crawl", "browser use", "playwright", "integration", "firecrawl"],
  },
  {
    id: "app-dev",
    label: "Build apps & websites",
    shortLabel: "App Dev",
    description: "Code with AI terminal assistants, build codebase graphs, and ship web apps faster.",
    capabilities: ["Coding assistants", "Codebase intelligence", "App hosting & SDKs"],
    keywords: ["coding", "code", "terminal", "cli", "typescript", "python", "sdk", "hosting", "website", "qwen code", "codebase"],
  },
  {
    id: "research-docs",
    label: "Research papers & analyze PDFs",
    shortLabel: "Research & Docs",
    description: "Track AI papers, index PDFs and knowledge graphs, and synthesize cited notes.",
    capabilities: ["Paper synthesis", "RAG & knowledge graphs", "Citation workflows"],
    keywords: ["research", "paper", "zotero", "pdf", "rag", "knowledge graph", "retrieval", "vector", "benchmark", "citation"],
  },
  {
    id: "marketing-content",
    label: "Create marketing & prompts",
    shortLabel: "Marketing & Copy",
    description: "Plan campaigns, craft reusable prompt libraries, SEO pages, and client-facing content.",
    capabilities: ["Prompt libraries", "SEO & copywriting", "Campaign workflows"],
    keywords: ["marketing", "seo", "copywriting", "prompt", "prompts", "newsletter", "landing page", "content", "social", "campaign"],
  },
  {
    id: "security-testing",
    label: "Security test & red-team",
    shortLabel: "Security",
    description: "Run authorized penetration tests, audit AI and network surfaces, and automate red-team workflows.",
    capabilities: ["Penetration testing", "Vulnerability & exploit assessment", "Threat monitoring & auditing"],
    keywords: [
      "penetration test", "penetration-test", "pentest", "red team", "red-team",
      "ethical hacking", "cybersecurity", "vulnerability scanner", "exploit framework",
      "sast", "sbom", "osint framework", "threat hunting", "security scanner",
      "security monitoring",
    ],
  },
];

export const COST_TIER_LABELS = {
  open_source_free: "Open-source / Free",
  free_tier: "Free tier available",
  freemium: "Freemium",
  paid: "Paid",
  unknown: "Cost unverified",
};

const TASK_PATTERNS = new Map(
  TASK_DEFINITIONS.map((task) => [task.id, compileKeywordPatterns(task.keywords)]),
);

export function classifyEntityTasks(options) {
  const haystack = normalizeMatchText(
    [
      options.title,
      options.description,
      options.category,
      ...(options.tags ?? []),
      ...(options.tool?.categories ?? []),
      ...(options.tool?.signals?.topics ?? []),
      options.radarItem?.agent_type,
      ...(options.radarItem?.agent_types ?? []),
      options.radarItem?.security_type,
      ...(options.radarItem?.security_types ?? []),
      ...(options.radarItem?.topics ?? []),
    ]
      .filter(Boolean)
      .join(" "),
  );

  const matchedTasks = [];
  const capabilities = new Set();

  for (const task of TASK_DEFINITIONS) {
    if (matchesAnyKeyword(haystack, TASK_PATTERNS.get(task.id) ?? [])) {
      matchedTasks.push(task.id);
      for (const cap of task.capabilities) capabilities.add(cap);
    }
  }

  return {
    tasks: matchedTasks,
    capabilities: [...capabilities].slice(0, 6),
  };
}

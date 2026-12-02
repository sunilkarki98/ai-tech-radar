export type CatalogTool = {
  slug: string;
  name: string;
  category: string;
  summary: string;
  useCase: string;
  audience: string[];
  sourceLabel: string;
  sourceUrl: string;
  websiteUrl: string;
  pricingNote: string;
  pricingUrl: string;
  tags: string[];
};

export const TOOL_CATALOG: CatalogTool[] = [
  {
    slug: "agent-reach",
    name: "Agent Reach",
    category: "Agent connectivity",
    summary:
      "An open-source setup tool that equips AI agents with access to external platforms and information sources through the tools and channels it configures.",
    useCase:
      "Useful when an agent needs to gather information from supported services instead of being limited to its built-in context.",
    audience: ["AI agent builders", "Researchers", "Developers"],
    sourceLabel: "GitHub repository",
    sourceUrl: "https://github.com/Panniantong/Agent-Reach",
    websiteUrl: "https://github.com/Panniantong/Agent-Reach",
    pricingNote: "Open-source project; check the repository for current license and setup requirements.",
    pricingUrl: "https://github.com/Panniantong/Agent-Reach",
    tags: ["agents", "research", "connectors", "data access"],
  },
  {
    slug: "omniroute",
    name: "OmniRoute",
    category: "Model routing",
    summary:
      "An MIT-licensed AI gateway that gives compatible clients one endpoint for routing requests across multiple model providers, with fallback and routing strategies.",
    useCase:
      "Useful when a developer wants to switch providers, route across models, or add fallback behavior without rewriting each client integration.",
    audience: ["AI developers", "Coding-agent users", "Platform engineers"],
    sourceLabel: "GitHub repository",
    sourceUrl: "https://github.com/cheaper-inference/OmniRoute",
    websiteUrl: "https://omniroute.online",
    pricingNote: "The gateway is MIT-licensed; model usage and provider accounts may have separate costs and limits.",
    pricingUrl: "https://github.com/cheaper-inference/OmniRoute",
    tags: ["llm gateway", "model routing", "fallback", "MCP", "A2A"],
  },
  {
    slug: "fal-ai",
    name: "fal.ai",
    category: "Generative media infrastructure",
    summary:
      "A developer inference platform for calling hosted image, video, audio and 3D models through APIs, or deploying custom models on serverless GPU infrastructure.",
    useCase:
      "Useful for adding generative media features to applications without operating the model-serving GPU infrastructure yourself.",
    audience: ["AI developers", "App builders", "Creative technologists"],
    sourceLabel: "Official platform",
    sourceUrl: "https://fal.ai/docs",
    websiteUrl: "https://fal.ai",
    pricingNote: "Usage-based billing; pricing varies by model and billing unit. Verify the selected model's current price.",
    pricingUrl: "https://fal.ai/docs/documentation/model-apis/pricing",
    tags: ["image generation", "video generation", "audio", "3D", "inference API"],
  },
];

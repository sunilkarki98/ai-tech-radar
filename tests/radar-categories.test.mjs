import assert from "node:assert/strict";
import test from "node:test";
import {
  AGENT_CATEGORY,
  AGENT_SUBCATEGORIES,
  AI_SECURITY_CATEGORY,
  EXTENDED_ROLE_DEFINITIONS,
  audienceSignalValue,
  computeRoleCounts,
  matchesAgentSubcategory,
  matchesAudience,
  matchesCategory,
  matchesToolAudience,
  matchesToolWorkflow,
} from "../lib/radar-categories.ts";

test("matchesCategory checks both primary category and multi-category array", () => {
  const multiCatItem = {
    title: "obra/superpowers",
    url: "https://github.com/obra/superpowers",
    category: "Established AI projects",
    categories: [
      "Established AI projects",
      "Recently active watchlist",
      "AI agent ecosystem",
    ],
  };

  assert.equal(matchesCategory(multiCatItem, "Established AI projects"), true);
  assert.equal(matchesCategory(multiCatItem, AGENT_CATEGORY), true);
  assert.equal(matchesCategory(multiCatItem, "Nonexistent category"), false);
});

test("matchesAgentSubcategory checks agent_types array in addition to primary agent_type", () => {
  const mcpAndToolItem = {
    title: "DeusData/codebase-memory-mcp",
    url: "https://github.com/DeusData/codebase-memory-mcp",
    category: AGENT_CATEGORY,
    agent_ecosystem: true,
    agent_type: "Agent tools & integrations",
    agent_types: ["Agent tools & integrations", "MCP servers & integrations"],
  };

  assert.equal(matchesAgentSubcategory(mcpAndToolItem, "all"), true);
  assert.equal(matchesAgentSubcategory(mcpAndToolItem, "Agent tools & integrations"), true);
  assert.equal(matchesAgentSubcategory(mcpAndToolItem, "MCP servers & integrations"), true);
  assert.equal(matchesAgentSubcategory(mcpAndToolItem, "Agent skills"), false);
  assert.ok(AGENT_SUBCATEGORIES.includes("Agent security & guardrails"));
});

test("EXTENDED_ROLE_DEFINITIONS includes researchers, designers, and marketers", () => {
  assert.deepEqual(
    EXTENDED_ROLE_DEFINITIONS.map((role) => role.id),
    ["researchers", "designers", "marketers"],
  );
});

test("matchesAudience differentiates Developers, Founders, Creators, and Researchers", () => {
  const hfDemo = {
    title: "example/image-studio",
    url: "https://huggingface.co/spaces/example/image-studio",
    category: "Hugging Face AI demos",
    likes: 40,
  };
  const awesomeList = {
    title: "VoltAgent/awesome-agent-skills",
    url: "https://github.com/VoltAgent/awesome-agent-skills",
    category: AGENT_CATEGORY,
    agent_ecosystem: true,
    agent_type: "Agent skills",
    description: "A curated collection of 1000+ agent skills.",
  };
  const researchItem = {
    title: "example/deep-paper-agent",
    url: "https://github.com/example/deep-paper-agent",
    category: AGENT_CATEGORY,
    agent_ecosystem: true,
    agent_type: "Agent memory & retrieval",
    description: "Synthesize arXiv literature and research citations with RAG.",
  };

  assert.equal(matchesAudience(hfDemo, "developers"), false);
  assert.equal(matchesAudience(hfDemo, "founders"), true);
  assert.equal(matchesAudience(hfDemo, "creators"), true);

  assert.equal(matchesAudience(awesomeList, "developers"), true);
  assert.equal(matchesAudience(awesomeList, "founders"), false);
  assert.equal(matchesAudience(awesomeList, "creators"), false);

  assert.equal(matchesAudience(researchItem, "researchers"), true);
});

test("audienceSignalValue uses breakout_score when present to prevent legacy star dominance", () => {
  const emergingBreakout = {
    title: "emerging/mcp-router",
    url: "https://github.com/emerging/mcp-router",
    category: "Emerging AI projects (1–500 stars)",
    score: 48,
    breakout_score: 72,
  };
  const legacyGiant = {
    title: "mega/legacy-ai",
    url: "https://github.com/mega/legacy-ai",
    category: "Established AI projects",
    score: 60,
    breakout_score: 48,
  };

  assert.ok(
    audienceSignalValue(emergingBreakout, "all") > audienceSignalValue(legacyGiant, "all"),
  );
  assert.ok(
    audienceSignalValue(emergingBreakout, "developers") > audienceSignalValue(legacyGiant, "developers"),
  );
});

test("matchesToolWorkflow strictly gates Designers, Marketers, and Creators on verified live surfaces and rejects backend engines", () => {
  const verifiedUiTool = {
    name: "FrameCraft UI",
    description: "Interactive Figma wireframe and React UI component prototyping studio.",
    url: "https://framecraft.example.com",
    categories: ["Design & UI/UX"],
    discovery_sources: [{ type: "hacker_news" }],
    verification: {
      status: "verified",
      method: "public_product_page_http",
      verified_at: "2026-12-03T00:00:00Z",
    },
  };
  const verifiedMarketingTool = {
    name: "RankBrief SEO",
    description: "Automated SEO content brief and landing page conversion analyzer.",
    url: "https://rankbrief.example.com",
    categories: ["Marketing & growth"],
    discovery_sources: [{ type: "hacker_news" }],
    verification: {
      status: "verified",
      method: "public_product_page_http",
      verified_at: "2026-12-03T00:00:00Z",
    },
  };
  const verifiedMediaSpace = {
    name: "VoiceClip Studio",
    description: "Create narrated video clips and voiceovers in the browser.",
    url: "https://huggingface.co/spaces/demo/voiceclip",
    categories: ["Speech & audio"],
    discovery_sources: [{ type: "huggingface" }],
    verification: {
      status: "verified",
      method: "huggingface_space_api",
      verified_at: "2026-12-03T00:00:00Z",
    },
  };
  const backendFalsePositive1 = {
    name: "Rapid-MLX",
    description: "Up to 4x faster than Apple MLX (mlx-lm), same weights, local image and LLM inference.",
    url: "https://github.com/example/rapid-mlx",
    categories: ["Model APIs & inference"],
    discovery_sources: [{ type: "github" }],
    verification: {
      status: "verified",
      method: "github_repository_api",
      verified_at: "2026-12-03T00:00:00Z",
    },
  };
  const backendFalsePositive2 = {
    name: "Spice.ai OSS",
    description: "Open-source SQL query and AI compute engine written in Rust for search and analytics.",
    url: "https://spice.example.com",
    categories: ["Developer tools & infrastructure"],
    discovery_sources: [{ type: "github" }],
    verification: {
      status: "verified",
      method: "public_product_page_http",
      verified_at: "2026-12-03T00:00:00Z",
    },
  };
  const backendFalsePositive3 = {
    name: "llm api gateway guide",
    description: "AI API gateway relay: 307 models behind one OpenAI-compatible key. $0.0085/image.",
    url: "https://gateway.example.com",
    categories: ["Model APIs & inference"],
    discovery_sources: [{ type: "github" }],
    verification: {
      status: "verified",
      method: "public_product_page_http",
      verified_at: "2026-12-03T00:00:00Z",
    },
  };

  assert.equal(matchesToolWorkflow(verifiedUiTool, "designers"), true);
  assert.equal(matchesToolWorkflow(verifiedUiTool, "creators"), true);
  assert.equal(matchesToolWorkflow(verifiedUiTool, "marketers"), false);

  assert.equal(matchesToolWorkflow(verifiedMarketingTool, "marketers"), true);
  assert.equal(matchesToolWorkflow(verifiedMarketingTool, "designers"), false);

  assert.equal(matchesToolWorkflow(verifiedMediaSpace, "creators"), true);

  for (const falsePositive of [backendFalsePositive1, backendFalsePositive2, backendFalsePositive3]) {
    assert.equal(matchesToolWorkflow(falsePositive, "marketers"), false, falsePositive.name);
    assert.equal(matchesToolWorkflow(falsePositive, "designers"), false, falsePositive.name);
  }
});

test("matchesAudience('founders') keeps Show HN launches, excludes non-product HN essays, and ranks breakouts above low-point HN links", () => {
  const showHnLaunch = {
    title: "Show HN: Pump Up – Build agentic workflows to grow your startup",
    url: "https://pumpup.com",
    external_url: "https://pumpup.com",
    discussion_url: "https://news.ycombinator.com/item?id=50733032",
    category: "Hacker News discussions",
    points: 12,
    comments: 9,
  };
  const hnEssay = {
    title: "The Rights Monster Legal, Ethical, and Scientific Problems with AI Personhood",
    url: "https://therightsmonster.org/",
    external_url: "https://therightsmonster.org/",
    discussion_url: "https://news.ycombinator.com/item?id=50736019",
    category: "Hacker News discussions",
    points: 127,
    comments: 10,
  };
  const breakoutRepo = {
    title: "XinaTian/MROffice",
    url: "https://github.com/XinaTian/MROffice",
    category: "New AI projects",
    score: 51,
    breakout_score: 77,
    stars: 4983,
  };

  assert.equal(matchesAudience(showHnLaunch, "founders"), true);
  assert.equal(matchesAudience(hnEssay, "founders"), false);
  assert.equal(matchesAudience(hnEssay, "all"), true);

  assert.ok(
    audienceSignalValue(breakoutRepo, "founders") > audienceSignalValue(showHnLaunch, "founders"),
  );
});

test("AI_SECURITY_CATEGORY surfaces AI-focused security items and excludes non-AI security & unrelated repos", () => {
  const aiGuardrailRepo = {
    title: "protectai/llm-guard",
    url: "https://github.com/protectai/llm-guard",
    description: "The Security Toolkit for LLM Interactions with prompt injection and PII guardrails",
    category: "New AI projects",
    topics: ["llm-security", "guardrails"],
  };
  const nonAiPentestRepo = {
    title: "acme/net-scanner",
    url: "https://github.com/acme/net-scanner",
    description: "Fast TCP/UDP port scanner and network vulnerability auditor",
    category: "Security & Ethical Hacking",
    security_ecosystem: true,
    topics: ["network-security", "pentest"],
  };
  const unrelatedRepo = {
    title: "vercel/next.js",
    url: "https://github.com/vercel/next.js",
    description: "The React Framework for the Web",
    category: "Established AI projects",
    topics: ["react", "framework"],
  };

  assert.equal(matchesCategory(aiGuardrailRepo, AI_SECURITY_CATEGORY), true);
  assert.equal(matchesCategory(nonAiPentestRepo, AI_SECURITY_CATEGORY), false);
  assert.equal(matchesCategory(unrelatedRepo, AI_SECURITY_CATEGORY), false);
});

test("matchesAudience and matchesToolAudience support designers and marketers without backend false positives", () => {
  const uiDesignRepo = {
    title: "acme/design-system-mcp",
    url: "https://github.com/acme/design-system-mcp",
    description: "Figma to React UI component generator and design system token studio",
    category: "AI Agents & Skills",
    topics: ["figma", "design-system", "ui-ux"],
  };
  const marketingRepo = {
    title: "acme/seo-content-agent",
    url: "https://github.com/acme/seo-content-agent",
    description: "Automated SEO copywriting, campaign analytics, and newsletter growth toolkit",
    category: "AI Agents & Skills",
    topics: ["seo", "marketing", "copywriting"],
  };
  const backendInferenceTool = {
    name: "vllm-project/vllm",
    slug: "vllm",
    description: "High-throughput CUDA tensorrt-llm inference engine server for serving LLMs",
    categories: ["Model APIs & inference"],
    discovery_sources: [{ type: "github", name: "GitHub", url: "https://github.com/vllm-project/vllm" }],
    verification: { method: "github_repo_http" },
    signals: { topics: ["cuda", "inference", "vllm", "tensorrt"] },
  };
  const guardTool = {
    name: "protectai/llm-guard",
    slug: "llm-guard",
    description: "Prompt injection detection and AI security guardrails proxy for LLM apps",
    categories: ["AI Security & Guardrails"],
    discovery_sources: [{ type: "github", name: "GitHub", url: "https://github.com/protectai/llm-guard" }],
    verification: { method: "github_repo_http" },
    signals: { topics: ["llm-security", "guardrails", "prompt-injection"] },
  };

  assert.equal(matchesAudience(uiDesignRepo, "designers"), true);
  assert.equal(matchesAudience(marketingRepo, "marketers"), true);
  assert.equal(matchesAudience(uiDesignRepo, "marketers"), false);

  assert.equal(matchesToolAudience(guardTool, "all"), true);
  assert.equal(matchesToolAudience(guardTool, "developers"), true);
  assert.equal(matchesToolAudience(backendInferenceTool, "designers"), false);
  assert.equal(matchesToolAudience(backendInferenceTool, "marketers"), false);

  const phDesignTool = {
    name: "Canvas Studio",
    slug: "canvas-studio",
    description: "Collaborative AI wireframe and UI design system builder.",
    categories: ["Design & UI/UX"],
    discovery_sources: [{ type: "product_hunt", url: "https://www.producthunt.com/products/canvas-studio" }],
    verification: { method: "product_hunt_atom_feed" },
    signals: { topics: ["design-tools"] },
  };
  const phMarketingTool = {
    name: "GrowthCopy",
    slug: "growthcopy",
    description: "SEO brief generator and landing page copywriting suite.",
    categories: ["Marketing & growth"],
    discovery_sources: [{ type: "product_hunt", url: "https://www.producthunt.com/products/growthcopy" }],
    verification: { method: "product_hunt_atom_feed" },
    signals: { topics: ["marketing"] },
  };
  assert.equal(matchesToolAudience(phDesignTool, "designers"), true);
  assert.equal(matchesToolAudience(phDesignTool, "founders"), true);
  assert.equal(matchesToolAudience(phMarketingTool, "marketers"), true);
  assert.equal(matchesToolAudience(phMarketingTool, "founders"), true);
});

test("computeRoleCounts computes live repo and app totals for every role", () => {
  const counts = computeRoleCounts(
    [
      {
        title: "acme/agent-sdk",
        url: "https://github.com/acme/agent-sdk",
        category: "New AI projects",
        description: "Agent SDK for software engineers.",
      },
      {
        title: "acme/seo-agent",
        url: "https://github.com/acme/seo-agent",
        category: "AI Agents & Skills",
        description: "Automated SEO copywriting and newsletter marketing agent.",
        topics: ["seo", "marketing"],
      },
    ],
    [
      {
        name: "BrandCopy",
        description: "SEO landing page copywriting suite.",
        url: "https://producthunt.com/products/brandcopy",
        categories: ["Marketing & growth"],
        discovery_sources: [{ type: "product_hunt", url: "https://producthunt.com/products/brandcopy" }],
        verification: { status: "verified", method: "product_hunt_atom_feed", verified_at: "2026-12-04T00:00:00Z" },
        signals: { topics: ["marketing"] },
      },
    ],
  );

  assert.equal(counts.developers.repos, 2);
  assert.equal(counts.marketers.repos, 1);
  assert.equal(counts.marketers.apps, 1);
  assert.equal(counts.founders.apps, 1);
  assert.deepEqual(counts.marketers.sampleRepos, ["acme/seo-agent"]);
  assert.deepEqual(counts.marketers.sampleApps, ["BrandCopy"]);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  RADAR_INTERESTS,
  ROLE_DEFAULT_INTERESTS,
  getMatchingInterestLabels,
  matchesRadarInterests,
  matchesToolInterests,
  resolveEffectiveInterests,
} from "../lib/radar-interests.ts";

test("RADAR_INTERESTS preserves legacy 8 topics and adds role-inclusive topics", () => {
  const ids = new Set(RADAR_INTERESTS.map((interest) => interest.id));
  for (const requiredId of [
    "agents-mcp",
    "ai-coding",
    "local-llms",
    "rag-search",
    "automation",
    "models-inference",
    "developer-tools",
    "ai-apps",
    "marketing-growth",
    "design-media",
    "research-papers",
    "ai-security",
  ]) {
    assert.equal(ids.has(requiredId), true, `Expected topic ${requiredId}`);
  }
});

test("ROLE_DEFAULT_INTERESTS provides sensible defaults for every audience lens", () => {
  for (const role of [
    "all",
    "developers",
    "founders",
    "creators",
    "researchers",
    "designers",
    "marketers",
  ]) {
    assert.ok(Array.isArray(ROLE_DEFAULT_INTERESTS[role]), `Expected array for ${role}`);
  }
  assert.ok(ROLE_DEFAULT_INTERESTS.marketers.includes("marketing-growth"));
  assert.ok(ROLE_DEFAULT_INTERESTS.designers.includes("design-media"));
  assert.ok(ROLE_DEFAULT_INTERESTS.researchers.includes("research-papers"));
  assert.ok(ROLE_DEFAULT_INTERESTS.developers.includes("agents-mcp"));

  assert.deepEqual(
    resolveEffectiveInterests({
      preferencesSet: false,
      savedInterests: [],
      audience: "marketers",
    }),
    ROLE_DEFAULT_INTERESTS.marketers,
  );
  assert.deepEqual(
    resolveEffectiveInterests({
      preferencesSet: true,
      savedInterests: ["ai-security"],
      audience: "marketers",
    }),
    ["ai-security"],
  );
});

test("matchesRadarInterests and matchesToolInterests cover Marketers, Designers, Researchers, and AI Security", () => {
  const phMarketingTool = {
    name: "GrowthCopy",
    description: "SEO landing page copywriting and newsletter growth campaign tool.",
    url: "https://producthunt.com/products/growthcopy",
    categories: ["Marketing & growth"],
    discovery_sources: [{ type: "product_hunt", url: "https://producthunt.com/products/growthcopy" }],
    verification: { status: "verified", method: "product_hunt_atom_feed", verified_at: "2026-12-03T00:00:00Z" },
    signals: { topics: ["product-hunt", "marketing"] },
  };
  const uiDesignRepo = {
    title: "acme/figma-ui-studio",
    url: "https://github.com/acme/figma-ui-studio",
    category: "New AI projects",
    description: "Figma wireframe and UI component builder with image editing studio.",
    topics: ["figma", "design-system"],
  };
  const guardRepo = {
    title: "protectai/llm-guard",
    url: "https://github.com/protectai/llm-guard",
    category: "AI Security & Guardrails",
    description: "Prompt injection and PII guardrails proxy for LLM apps.",
    topics: ["llm-security", "guardrails"],
  };
  const hfPaper = {
    title: "Reasoning Benchmark Survey",
    url: "https://huggingface.co/papers/2612.0001",
    category: "Hugging Face AI papers",
    description: "Evaluation dataset and reasoning benchmark study.",
  };

  assert.equal(matchesToolInterests(phMarketingTool, ["marketing-growth"]), true);
  assert.equal(matchesToolInterests(phMarketingTool, ["ai-security"]), false);

  assert.equal(matchesRadarInterests(uiDesignRepo, ["design-media"]), true);
  assert.equal(matchesRadarInterests(guardRepo, ["ai-security"]), true);
  assert.equal(matchesRadarInterests(hfPaper, ["research-papers"]), true);
  assert.equal(matchesRadarInterests(hfPaper, ["marketing-growth"]), false);
});


test("getMatchingInterestLabels explains which selected topics matched", () => {
  assert.deepEqual(
    getMatchingInterestLabels(
      "DeepSeek multimodal coding model with image editing, reasoning and tool calling.",
      ["ai-coding", "agents-mcp", "design-media"],
    ),
    ["AI agents & MCP", "AI coding tools", "Design & visual AI"],
  );
  assert.deepEqual(getMatchingInterestLabels("General language model", ["ai-security"]), []);
});

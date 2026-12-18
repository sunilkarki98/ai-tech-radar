import assert from "node:assert/strict";
import test from "node:test";
import {
  RADAR_INTERESTS,
  DEFAULT_FOR_YOU_INTERESTS,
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

test("DEFAULT_FOR_YOU_INTERESTS is one neutral starter set", () => {
  assert.deepEqual(DEFAULT_FOR_YOU_INTERESTS, ["agents-mcp", "ai-apps", "ai-coding"]);
  for (const id of DEFAULT_FOR_YOU_INTERESTS) {
    assert.ok(RADAR_INTERESTS.some((interest) => interest.id === id), `Expected topic ${id}`);
  }
});

test("resolveEffectiveInterests uses starter topics until preferences are saved", () => {
  assert.deepEqual(
    resolveEffectiveInterests({ preferencesSet: false, savedInterests: [] }),
    DEFAULT_FOR_YOU_INTERESTS,
  );
  assert.deepEqual(
    resolveEffectiveInterests({ preferencesSet: true, savedInterests: ["ai-security"] }),
    ["ai-security"],
  );
  assert.deepEqual(
    resolveEffectiveInterests({ preferencesSet: false, savedInterests: ["ai-security"] }),
    DEFAULT_FOR_YOU_INTERESTS,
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

test("interest matching respects word boundaries and normalized punctuation", () => {
  assert.deepEqual(
    getMatchingInterestLabels("Storage service for build guides", ["rag-search", "design-media"]),
    [],
  );
  assert.deepEqual(
    getMatchingInterestLabels("A design-tool for interface teams", ["design-media"]),
    ["Design & visual AI"],
  );
});

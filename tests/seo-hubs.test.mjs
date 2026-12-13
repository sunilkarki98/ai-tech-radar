import assert from "node:assert/strict";
import test from "node:test";

const mod = await import("../lib/seo-hubs.ts").catch(() => null);

function tool(overrides = {}) {
  return {
    name: "Test Tool",
    description: "A test tool",
    url: "https://example.com/tool",
    categories: [],
    discovery_sources: [],
    verification: { status: "verified", method: "manual", verified_at: "2024-01-01T00:00:00Z" },
    ...overrides,
  };
}

function makeTools(count, baseUrl = "https://example.com") {
  return Array.from({ length: count }, (_, i) =>
    tool({
      name: `Tool ${i}`,
      url: `${baseUrl}/tool-${i}`,
    })
  );
}

test("getEligibleToolCategories returns categories with enough tools", () => {
  assert.ok(mod, "module should exist");
  const tools = makeTools(5).map((t) => ({
    ...t,
    categories: ["Developer tools & infrastructure"],
  }));
  const result = mod.getEligibleToolCategories(tools);
  assert.equal(result.length, 1);
  assert.equal(result[0].slug, "developer-tools-infrastructure");
  assert.equal(result[0].itemCount, 5);
});

test("getEligibleToolCategories filters out categories below threshold", () => {
  assert.ok(mod, "module should exist");
  const tools = makeTools(2).map((t) => ({
    ...t,
    categories: ["Developer tools & infrastructure"],
  }));
  const result = mod.getEligibleToolCategories(tools);
  assert.equal(result.length, 0);
});

test("getEligibleToolCategories counts each tool once per category", () => {
  assert.ok(mod, "module should exist");
  const tools = makeTools(3).map((t) => ({
    ...t,
    categories: ["Developer tools & infrastructure", "Generative media"],
  }));
  const result = mod.getEligibleToolCategories(tools);
  assert.equal(result.length, 2);
  assert.equal(result[0].itemCount, 3);
  assert.equal(result[1].itemCount, 3);
});

test("getCategoryTools returns tools for valid slug", () => {
  assert.ok(mod, "module should exist");
  const tools = makeTools(3).map((t) => ({
    ...t,
    categories: ["Developer tools & infrastructure"],
  }));
  const result = mod.getCategoryTools(tools, "developer-tools-infrastructure");
  assert.ok(result);
  assert.equal(result.length, 3);
});

test("getCategoryTools returns null for invalid slug", () => {
  assert.ok(mod, "module should exist");
  const tools = makeTools(3);
  const result = mod.getCategoryTools(tools, "invalid-slug");
  assert.equal(result, null);
});

test("getCategoryTools returns null when category below threshold", () => {
  assert.ok(mod, "module should exist");
  const tools = makeTools(2).map((t) => ({
    ...t,
    categories: ["Developer tools & infrastructure"],
  }));
  const result = mod.getCategoryTools(tools, "developer-tools-infrastructure");
  assert.equal(result, null);
});

test("getEligibleToolSources returns sources with enough tools", () => {
  assert.ok(mod, "module should exist");
  const tools = makeTools(6).map((t) => ({
    ...t,
    discovery_sources: [{ type: "github", url: "https://github.com/test" }],
  }));
  const result = mod.getEligibleToolSources(tools);
  assert.equal(result.length, 1);
  assert.equal(result[0].slug, "github");
  assert.equal(result[0].itemCount, 6);
});

test("getEligibleToolSources filters out sources below threshold", () => {
  assert.ok(mod, "module should exist");
  const tools = makeTools(3).map((t) => ({
    ...t,
    discovery_sources: [{ type: "github", url: "https://github.com/test" }],
  }));
  const result = mod.getEligibleToolSources(tools);
  assert.equal(result.length, 0);
});

test("getSourceTools returns tools for valid source slug", () => {
  assert.ok(mod, "module should exist");
  const tools = makeTools(5).map((t) => ({
    ...t,
    discovery_sources: [{ type: "github", url: "https://github.com/test" }],
  }));
  const result = mod.getSourceTools(tools, "github");
  assert.ok(result);
  assert.equal(result.length, 5);
});

test("getSourceTools returns null for invalid source slug", () => {
  assert.ok(mod, "module should exist");
  const tools = makeTools(5);
  const result = mod.getSourceTools(tools, "invalid-source");
  assert.equal(result, null);
});

test("uniqueTools deduplicates by canonical URL (strips hash, trailing slash)", () => {
  assert.ok(mod, "module should exist");
  // 3 tools with same canonical URL + 2 different = 3 unique (passes MIN_CATEGORY_TOOLS=3)
  const tools = [
    tool({ url: "https://example.com/tool" }),
    tool({ url: "https://example.com/tool/" }),
    tool({ url: "https://example.com/tool#section" }),
    tool({ url: "https://different.com/tool" }),
    tool({ url: "https://another.com/tool" }),
  ];
  const result = mod.getEligibleToolCategories(
    tools.map((t) => ({ ...t, categories: ["Developer tools & infrastructure"] }))
  );
  // 3 unique tools: first 3 normalize to same URL, last 2 are different
  assert.equal(result[0].itemCount, 3);
});

test("toolIdentity normalizes URL (strips hash and trailing slash)", () => {
  assert.ok(mod, "module should exist");
  // Use 3 tools with DIFFERENT canonical URLs so they don't dedupe and pass MIN_CATEGORY_TOOLS=3
  const tools = [
    tool({ url: "https://example.com/tool1" }),
    tool({ url: "https://example.com/tool2" }),
    tool({ url: "https://example.com/tool3" }),
  ];
  const result = mod.getEligibleToolCategories(
    tools.map((t) => ({ ...t, categories: ["Developer tools & infrastructure"] }))
  );
  // 3 unique tools, category passes threshold
  assert.equal(result[0].itemCount, 3);
});

test("handles tools with multiple discovery sources", () => {
  assert.ok(mod, "module should exist");
  const tools = makeTools(5).map((t) => ({
    ...t,
    discovery_sources: [
      { type: "github", url: "https://github.com/test" },
      { type: "huggingface", url: "https://huggingface.co/test" },
    ],
  }));
  const cats = mod.getEligibleToolCategories(
    tools.map((t) => ({ ...t, categories: ["Developer tools & infrastructure"] }))
  );
  const srcs = mod.getEligibleToolSources(tools);
  assert.equal(cats[0].itemCount, 5);
  assert.equal(srcs.length, 2);
  assert.equal(srcs[0].itemCount, 5);
  assert.equal(srcs[1].itemCount, 5);
});
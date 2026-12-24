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

function entity(categories, overrides = {}) {
  return { title: "Tool", slug: "tool", categories, kinds: ["apps"], ...overrides };
}

test("getCategoryHubs returns all 10 categories with counts", () => {
  assert.ok(mod, "module should exist");
  const entities = [
    entity(["coding"]), entity(["coding"]), entity(["coding"]),
    entity(["video-audio", "models"]),
  ];
  const hubs = mod.getCategoryHubs(entities);
  assert.equal(hubs.length, 10);
  assert.equal(hubs.find((h) => h.id === "coding").itemCount, 3);
  assert.equal(hubs.find((h) => h.id === "video-audio").itemCount, 1);
  assert.equal(hubs.find((h) => h.id === "writing-marketing").itemCount, 0);
});

test("getEligibleCategories filters hubs below the index threshold", () => {
  assert.ok(mod, "module should exist");
  const entities = [entity(["coding"]), entity(["coding"])];
  assert.equal(mod.getEligibleCategories(entities).length, 0);
  const enough = [entity(["coding"]), entity(["coding"]), entity(["coding"])];
  const result = mod.getEligibleCategories(enough);
  assert.equal(result.length, 1);
  assert.equal(result[0].slug, "coding-developer-tools");
});

test("getCategoryEntities returns members for a slug, null for unknown", () => {
  assert.ok(mod, "module should exist");
  const entities = [entity(["coding"], { title: "A", stars: 10 }), entity(["models"], { title: "B" })];
  const result = mod.getCategoryEntities(entities, "coding-developer-tools");
  assert.equal(result.length, 1);
  assert.equal(result[0].title, "A");
  assert.equal(mod.getCategoryEntities(entities, "invalid-slug"), null);
  // Small categories still resolve (page works, honest empty/small state).
  assert.deepEqual(mod.getCategoryEntities(entities, "writing-marketing"), []);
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



test("handles tools with multiple discovery sources", () => {
  assert.ok(mod, "module should exist");
  const tools = makeTools(5).map((t) => ({
    ...t,
    discovery_sources: [
      { type: "github", url: "https://github.com/test" },
      { type: "huggingface", url: "https://huggingface.co/test" },
    ],
  }));
  const srcs = mod.getEligibleToolSources(tools);
  assert.equal(srcs.length, 2);
  assert.equal(srcs[0].itemCount, 5);
  assert.equal(srcs[1].itemCount, 5);
});
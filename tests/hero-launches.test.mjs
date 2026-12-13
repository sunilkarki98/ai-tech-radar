import assert from "node:assert/strict";
import test from "node:test";

const mod = await import("../lib/hero-launches.ts").catch(() => null);

function radarItem(overrides = {}) {
  return {
    id: "github.com/owner/repo",
    title: "Test Repo",
    url: "https://github.com/owner/repo",
    description: "A test repo",
    readme_summary: "README summary",
    category: "New AI",
    stars: 1000,
    language: "Python",
    latest_release_tag: "v1.0.0",
    latest_release_age_days: 2,
    latest_release_published_at: "2024-01-08T00:00:00Z",
    pushed_at: "2024-01-07T00:00:00Z",
    topics: ["ai", "ml"],
    tags: ["agent"],
    ...overrides,
  };
}

function tool(overrides = {}) {
  return {
    name: "Test App",
    description: "A test app",
    url: "https://example.com/app",
    categories: ["AI app"],
    discovery_sources: [{ type: "product_hunt", url: "https://producthunt.com/posts/test" }],
    signals: { stars: 500, likes: 100, points: 50 },
    source_urls: [],
    verification: { status: "verified", method: "manual", verified_at: "2024-01-01T00:00:00Z" },
    icon_url: "/app-icons/test.png",
    published_at: "2024-01-08T00:00:00Z",
    repository_created_at: "2023-01-01T00:00:00Z",
    ...overrides,
  };
}

test("buildHeroShippedFeed returns empty arrays for null reports", () => {
  assert.ok(mod, "module should exist");
  const feed = mod.buildHeroShippedFeed(null, null);
  assert.deepEqual(feed, { all: [], releases: [], launches: [], searchable: [] });
});

test("buildHeroShippedFeed includes repo releases with tags", () => {
  assert.ok(mod, "module should exist");
  const report = { items: [radarItem({ latest_release_tag: "v1.0.0" })] };
  const feed = mod.buildHeroShippedFeed(report, null);
  assert.equal(feed.releases.length, 1);
  assert.equal(feed.releases[0].kind, "release");
  assert.equal(feed.releases[0].badgeText, "v1.0.0");
  assert.equal(feed.releases[0].radarItem?.title, "Test Repo");
});

test("buildHeroShippedFeed excludes HF papers from releases", () => {
  assert.ok(mod, "module should exist");
  const report = {
    items: [
      radarItem({ latest_release_tag: "v1.0.0" }),
      radarItem({ url: "https://huggingface.co/papers/123", latest_release_tag: "v2.0.0" }),
    ],
  };
  const feed = mod.buildHeroShippedFeed(report, null);
  assert.equal(feed.releases.length, 1);
});

test("buildHeroShippedFeed includes tool launches", () => {
  assert.ok(mod, "module should exist");
  const tools = { items: [tool({ discovery_sources: [{ type: "product_hunt", url: "https://ph.com" }] })] };
  const feed = mod.buildHeroShippedFeed(null, tools);
  assert.equal(feed.launches.length, 1);
  assert.equal(feed.launches[0].kind, "launch");
  assert.equal(feed.launches[0].badgeText, "Product Hunt");
});

test("buildHeroShippedFeed deduplicates tool matching repo in combined feed (feed.all)", () => {
  assert.ok(mod, "module should exist");
  const report = { items: [radarItem({ url: "https://github.com/owner/app", latest_release_tag: "v1.0.0" })] };
  const tools = {
    items: [tool({
      url: "https://github.com/owner/app",
      discovery_sources: [{ type: "product_hunt", url: "https://ph.com" }],
    })],
  };
  const feed = mod.buildHeroShippedFeed(report, tools);
  // Raw launches array still has the tool (not deduplicated)
  assert.equal(feed.launches.length, 1);
  // Combined feed.all deduplicates - only the repo remains
  assert.equal(feed.all.length, 1);
  assert.equal(feed.all[0].kind, "release");
});

test("filterHeroShippedEntries returns items for tab without query", () => {
  assert.ok(mod, "module should exist");
  const report = { items: [radarItem({ latest_release_tag: "v1.0.0" })] };
  const tools = { items: [tool()] };
  const feed = mod.buildHeroShippedFeed(report, tools);
  const result = mod.filterHeroShippedEntries(feed, { tab: "releases", query: "" });
  assert.equal(result.isSearch, false);
  assert.equal(result.items.length, 1);
});

test("filterHeroShippedEntries searches across searchable feed", () => {
  assert.ok(mod, "module should exist");
  const report = { items: [radarItem({ title: "GPT-Repo", latest_release_tag: "v1.0.0" })] };
  const tools = { items: [tool({ name: "Other App" })] };
  const feed = mod.buildHeroShippedFeed(report, tools);
  const result = mod.filterHeroShippedEntries(feed, { tab: "all", query: "GPT" });
  assert.equal(result.isSearch, true);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].title, "GPT-Repo");
});

test("filterHeroShippedEntries respects limit", () => {
  assert.ok(mod, "module should exist");
  const items = Array.from({ length: 10 }, (_, i) => radarItem({ title: `Repo ${i}`, latest_release_tag: `v${i}.0.0` }));
  const report = { items };
  const feed = mod.buildHeroShippedFeed(report, null);
  const result = mod.filterHeroShippedEntries(feed, { tab: "releases", query: "", limit: 3 });
  assert.equal(result.items.length, 3);
});

test("buildHeroShippedFeed sorts releases by age (newer first) then stars (desc)", () => {
  assert.ok(mod, "module should exist");
  const report = {
    items: [
      radarItem({ title: "Older", latest_release_age_days: 5, stars: 1000 }),
      radarItem({ title: "NewerLessStars", latest_release_age_days: 1, stars: 500 }),
      radarItem({ title: "NewerMoreStars", latest_release_age_days: 1, stars: 2000 }),
    ].map(r => ({ ...r, latest_release_tag: "v1.0.0" })),
  };
  const feed = mod.buildHeroShippedFeed(report, null);
  // Same age (1 day): more stars first
  assert.equal(feed.releases[0].title, "NewerMoreStars");
  assert.equal(feed.releases[1].title, "NewerLessStars");
  // Older release last
  assert.equal(feed.releases[2].title, "Older");
});

test("buildHeroShippedFeed interleaves releases and launches", () => {
  assert.ok(mod, "module should exist");
  const report = { items: [radarItem({ latest_release_tag: "v1.0.0" })] };
  const tools = { items: [tool({ name: "Launch 1" }), tool({ name: "Launch 2", published_at: "2024-01-07T00:00:00Z" })] };
  const feed = mod.buildHeroShippedFeed(report, tools);
  // Should interleave: release, launch1, launch2
  assert.equal(feed.all.length, 3);
  assert.equal(feed.all[0].kind, "release");
  assert.equal(feed.all[1].kind, "launch");
  assert.equal(feed.all[2].kind, "launch");
});
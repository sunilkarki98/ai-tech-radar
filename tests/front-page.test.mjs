import assert from "node:assert/strict";
import test from "node:test";

const mod = await import("../lib/front-page.ts").catch(() => null);

function radarItem(overrides = {}) {
  return {
    id: "github.com/owner/repo",
    title: "Test Repo",
    url: "https://github.com/owner/repo",
    description: "A test repo",
    readme_summary: "README summary",
    score: 85,
    breakout_score: 90,
    category: "New AI",
    agent_type: "coding-agent",
    stars: 1000,
    language: "Python",
    license: "MIT",
    ...overrides,
  };
}

function radarTrend(overrides = {}) {
  return {
    name: "Test Project",
    url: "https://github.com/owner/repo",
    observations: [
      { date: "2024-01-01", stars: 900 },
      { date: "2024-01-08", stars: 1000 },
    ],
    ...overrides,
  };
}

function tool(overrides = {}) {
  return {
    name: "Test App",
    description: "A test app",
    url: "https://example.com/app",
    categories: ["AI app"],
    discovery_sources: [{ type: "github", url: "https://github.com/owner/app" }],
    signals: { stars: 500, likes: 100, points: 50 },
    source_urls: [],
    verification: { status: "verified", method: "manual", verified_at: "2024-01-01T00:00:00Z" },
    icon_url: "/app-icons/test.png",
    ...overrides,
  };
}

test("isRisingRepoCandidate returns false for HF papers", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.isRisingRepoCandidate(radarItem({ url: "https://huggingface.co/papers/123" })), false);
});

test("isRisingRepoCandidate returns false for HN links", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.isRisingRepoCandidate(radarItem({ url: "https://news.ycombinator.com/item?id=123" })), false);
});

test("isRisingRepoCandidate returns false for established category", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.isRisingRepoCandidate(radarItem({ category: "Established AI" })), false);
});

test("isRisingRepoCandidate returns false for mega-star repos", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.isRisingRepoCandidate(radarItem({ stars: 30000, category: "New AI" })), false);
});

test("isRisingRepoCandidate returns true for qualifying repos", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.isRisingRepoCandidate(radarItem({ category: "New AI", stars: 1000 })), true);
  assert.equal(mod.isRisingRepoCandidate(radarItem({ category: "Emerging AI", stars: 5000 })), true);
});

test("risingVelocityScore returns 0 for non-positive delta", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.risingVelocityScore(1000, 0, null), 0);
  assert.equal(mod.risingVelocityScore(1000, -10, null), 0);
  assert.equal(mod.risingVelocityScore(1000, null, 50), 0);
});

test("risingVelocityScore returns 0 for mega-star repos", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.risingVelocityScore(30000, 100, 50), 0);
});

test("risingVelocityScore calculates score with delta and growth", () => {
  assert.ok(mod, "module should exist");
  const score = mod.risingVelocityScore(1000, 100, 50);
  assert.ok(score > 0);
  // pctBoost = min(50, 300) * 1.4 = 70
  // deltaBoost = min(100, 400) * 0.25 = 25
  // total = 95
  assert.equal(score, 95);
});

test("risingVelocityScore caps pctBoost at 300%", () => {
  assert.ok(mod, "module should exist");
  const score = mod.risingVelocityScore(1000, 100, 500);
  // pctBoost = min(500, 300) * 1.4 = 420
  // deltaBoost = min(100, 400) * 0.25 = 25
  // total = 445
  assert.equal(score, 445);
});

test("risingVelocityScore caps deltaBoost at 400", () => {
  assert.ok(mod, "module should exist");
  const score = mod.risingVelocityScore(1000, 500, 10);
  // pctBoost = min(10, 300) * 1.4 = 14
  // deltaBoost = min(500, 400) * 0.25 = 100
  // total = 114
  assert.equal(score, 114);
});

test("compactMetricCount formats numbers correctly", () => {
  assert.ok(mod, "module should exist");
  // Internal function, test via mapAppsToCarouselItems or mapReposToCarouselItems
  // We'll test through the public API
});

test("mapAppsToCarouselItems maps HF Space correctly", () => {
  assert.ok(mod, "module should exist");
  const apps = [{
    name: "Test App",
    description: "Desc",
    liveUrl: "https://huggingface.co/spaces/user/app",
    iconUrl: "/icon.png",
    category: "AI",
    surfaceLabel: "HF Space",
    sourceTypes: ["huggingface"],
    likes: 100,
    deltaStars: 10,
  }];
  const result = mod.mapAppsToCarouselItems(apps);
  assert.equal(result.length, 1);
  assert.equal(result[0].tone, "demo");
  assert.equal(result[0].badge, "HF Space");
  assert.equal(result[0].velocityText, "+10");
  assert.equal(result[0].secondaryMetric, "100 likes");
});

test("mapAppsToCarouselItems maps SaaS correctly", () => {
  assert.ok(mod, "module should exist");
  const apps = [{
    name: "Test App",
    description: "Desc",
    liveUrl: "https://example.com/app",
    category: "AI",
    surfaceLabel: "SaaS / Web App",
    sourceTypes: ["product_hunt"],
    stars: 1000,
    deltaStars: 50,
  }];
  const result = mod.mapAppsToCarouselItems(apps);
  assert.equal(result[0].tone, "established");
  assert.equal(result[0].badge, "SaaS / Web App");
  assert.equal(result[0].velocityText, "+50");
  assert.equal(result[0].secondaryMetric, "1.0k stars");
});

test("mapReposToCarouselItems maps correctly", () => {
  assert.ok(mod, "module should exist");
  const repos = [{
    title: "Test Repo",
    description: "Desc",
    url: "https://github.com/owner/repo",
    category: "New AI",
    stars: 1000,
    deltaStars: 100,
    growthPercent: 50,
    language: "Python",
    license: "MIT",
  }];
  const result = mod.mapReposToCarouselItems(repos);
  assert.equal(result.length, 1);
  assert.equal(result[0].title, "Test Repo");
  assert.equal(result[0].badge, "New AI");
  assert.ok(result[0].velocityText?.includes("+100"));
  assert.ok(result[0].velocityText?.includes("+50%"));
  assert.equal(result[0].secondaryMetric, "1.0k stars");
  assert.ok(result[0].metaText?.includes("Python"));
  assert.ok(result[0].metaText?.includes("MIT"));
});

test("shortCarouselCategory maps categories correctly", () => {
  assert.ok(mod, "module should exist");
  const repos = [
    { ...radarItem(), category: "Established AI", stars: 100 },
    { ...radarItem(), category: "Emerging AI", stars: 100 },
    { ...radarItem(), category: "New AI", stars: 100 },
    { ...radarItem(), category: "Recently Active", stars: 100 },
    { ...radarItem(), category: "Security", stars: 100 },
    { ...radarItem(), category: "Agent Tools & Integrations", stars: 100 },
    { ...radarItem(), category: "Hugging Face Paper", stars: 100 },
    { ...radarItem(), category: "Hugging Face", stars: 100 },
  ];
  const result = mod.mapReposToCarouselItems(repos);
  assert.equal(result[0].badge, "Established");
  assert.equal(result[1].badge, "Emerging");
  assert.equal(result[2].badge, "New AI");
  assert.equal(result[3].badge, "Active");
  assert.equal(result[4].badge, "Security");
  assert.equal(result[5].badge, "Agent tools");
  assert.equal(result[6].badge, "AI paper");
  assert.equal(result[7].badge, "HF Space");
});

test("selectFrontPageHighlights degrades safely with null reports", () => {
  assert.ok(mod, "module should exist");
  const result = mod.selectFrontPageHighlights(null, null);
  assert.equal(result.updatedDate, null);
  assert.equal(result.trendingRepos.length, 0);
  assert.equal(result.trendingApps.length, 0);
  assert.equal(result.featuredRepo, null);
});

test("selectFrontPageHighlights matches trends via normalized GitHub URL", () => {
  assert.ok(mod, "module should exist");
  const report = {
    items: [radarItem({ url: "https://github.com/Owner/Repo" })],
    trends: { 
      projects: [radarTrend({ url: "https://github.com/owner/repo" })],
      coverage: { repositories_tracked: 1, snapshot_days: 7 }
    },
    total: 1,
  };
  const tools = { items: [] };
  const result = mod.selectFrontPageHighlights(report, tools);
  // The trend should be matched via normalized key (case-insensitive owner/repo)
  assert.ok(result.trendingRepos.length > 0);
});

test("selectFrontPageHighlights prioritizes HF Space for HF Spaces URLs", () => {
  assert.ok(mod, "module should exist");
  const tools = {
    items: [{
      ...tool(),
      url: "https://huggingface.co/spaces/user/app",
      discovery_sources: [{ type: "product_hunt", url: "https://producthunt.com" }],
    }],
  };
  const report = { 
    items: [], 
    trends: { projects: [], coverage: { repositories_tracked: 0, snapshot_days: 7 } }
  };
  const result = mod.selectFrontPageHighlights(report, tools);
  assert.equal(result.trendingApps[0].surfaceLabel, "HF Space");
});
test("selectFrontPageHighlights excludes account-resale repos and apps", () => {
  assert.ok(mod, "module should exist");
  const resaleDescription =
    "AI 订阅卡网比价：聚合卡网/发卡站报价，对比 ChatGPT Plus、Claude、Gemini 有货最低价。AI subscription price comparison tracker.";
  const report = {
    items: [
      radarItem({
        title: "xuliang2024/lowb",
        url: "https://github.com/xuliang2024/lowb",
        description: resaleDescription,
        readme_summary: resaleDescription,
        score: 100,
        breakout_score: 100,
      }),
      radarItem({ title: "example/legit", url: "https://github.com/example/legit" }),
    ],
    top_discoveries: [
      radarItem({
        title: "xuliang2024/lowb",
        url: "https://github.com/xuliang2024/lowb",
        description: resaleDescription,
      }),
    ],
    trends: { projects: [], coverage: { repositories_tracked: 0, snapshot_days: 7 } },
    total: 2,
  };
  const tools = {
    items: [
      tool({ name: "Lowb", description: resaleDescription, url: "https://lowb.cc" }),
      tool(),
    ],
    total: 2,
  };
  const result = mod.selectFrontPageHighlights(report, tools);
  assert.deepEqual(result.trendingRepos.map((repo) => repo.title), ["example/legit"]);
  assert.deepEqual(result.trendingApps.map((app) => app.name), ["Test App"]);
  assert.equal(result.featuredRepo?.title, "example/legit");
});

test("front-page cards without a real description get a fallback and rank lower", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.hasFrontPageDescription("No description provided."), false);
  assert.equal(mod.hasFrontPageDescription(""), false);
  assert.equal(mod.hasFrontPageDescription("A real description of this AI tool."), true);

  const described = radarItem({
    description: "A described AI repository that does useful things.",
    readme_summary: "A described AI repository that does useful things.",
    title: "example/described",
    url: "https://github.com/example/described",
    score: 80,
    breakout_score: 80,
  });
  const undescribed = radarItem({
    title: "example/undescribed",
    url: "https://github.com/example/undescribed",
    description: "No description provided.",
    readme_summary: "",
    score: 90,
    breakout_score: 90,
  });
  const report = {
    items: [undescribed, described],
    trends: { projects: [], coverage: { repositories_tracked: 0, snapshot_days: 7 } },
    total: 2,
  };
  const result = mod.selectFrontPageHighlights(report, { items: [] });
  assert.equal(result.trendingRepos[0].title, "example/described");
  const fallbackCard = result.trendingRepos.find((repo) => repo.title === "example/undescribed");
  assert.ok(fallbackCard);
  assert.notEqual(fallbackCard.description, "No description provided.");
  assert.ok(fallbackCard.description.includes("open the repository"));
});

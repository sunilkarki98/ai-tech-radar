import assert from "node:assert/strict";
import test from "node:test";
import { buildCatalogEntities, findCatalogEntityBySlug } from "../lib/entities.ts";
import { sanitizeRadarReport, sanitizeTrendsReport, slimRadarReportForClient } from "../lib/radar.ts";
import { validateToolsReport } from "../lib/tool-discovery.ts";

const LOWB_ITEM = {
  title: "xuliang2024/lowb",
  url: "https://github.com/xuliang2024/lowb",
  homepage: "https://lowb.cc",
  category: "New AI projects (created in the last 30 days)",
  description:
    "AI 订阅卡网比价、自助小店行情与 API 中转站监控雷达：聚合卡网/发卡站商品报价，对比 ChatGPT Plus/Pro、Claude、Gemini 有货最低价。AI subscription price comparison tracker.",
  stars: 500,
  pushed_at: "2026-12-21T00:00:00Z",
};

const LEGIT_REPO = {
  title: "example/claude-router",
  url: "https://github.com/example/claude-router",
  category: "AI agent ecosystem",
  description: "Route Claude Code and ChatGPT requests to model providers with your own API key.",
  stars: 100,
  pushed_at: "2026-12-21T00:00:00Z",
};

const RESALE_TOOL = {
  name: "Cheap AI Accounts",
  description: "Buy cheap ChatGPT Plus accounts and Claude Pro subscriptions, instant delivery.",
  url: "https://cheap-accounts.example.com",
  categories: ["Developer tools & infrastructure"],
  discovery_sources: [{ type: "web", url: "https://cheap-accounts.example.com" }],
  verification: { status: "verified", method: "public_product_page_http", verified_at: "2026-12-21T00:00:00Z" },
};

const LEGIT_TOOL = {
  name: "Claude Subscription Tracker",
  description: "Track your own ChatGPT Plus and Claude subscriptions and renewal dates for your team.",
  url: "https://tracker.example.com",
  categories: ["Developer tools & infrastructure"],
  discovery_sources: [{ type: "web", url: "https://tracker.example.com" }],
  verification: { status: "verified", method: "public_product_page_http", verified_at: "2026-12-21T00:00:00Z" },
};

test("Explore catalog excludes resale repo/app but keeps legitimate Claude/ChatGPT tools, counts consistent", () => {
  const entities = buildCatalogEntities({
    tools: [RESALE_TOOL, LEGIT_TOOL],
    items: [LOWB_ITEM, LEGIT_REPO],
    modelTrends: [
      {
        name: "shop/cheap-claude-accounts",
        url: "https://huggingface.co/shop/cheap-claude-accounts",
        pipeline_tag: "text-generation",
        description: "Buy cheap Claude Pro accounts here, shared account rental in stock.",
        downloads_30d: 10,
        likes: 1,
        tags: [],
        first_observed: "2026-12-01",
        latest_observed: "2026-12-21",
        observations: [],
        change_7d: null,
        change_30d: null,
      },
      {
        name: "meta-llama/Llama-3.3-70B",
        url: "https://huggingface.co/meta-llama/Llama-3.3-70B",
        pipeline_tag: "text-generation",
        description: null,
        downloads_30d: 1500000,
        likes: 2100,
        tags: ["text-generation"],
        first_observed: "2026-12-01",
        latest_observed: "2026-12-21",
        observations: [],
        change_7d: null,
        change_30d: null,
      },
    ],
  });

  assert.deepEqual(
    entities.map((entity) => entity.title).sort(),
    ["Claude Subscription Tracker", "example/claude-router", "meta-llama/Llama-3.3-70B"],
  );
  // Facet counts derived from the catalog agree with what is rendered.
  assert.equal(entities.filter((entity) => entity.kinds.includes("apps")).length, 1);
  assert.equal(entities.filter((entity) => entity.kinds.includes("repos")).length, 1);
  assert.equal(entities.filter((entity) => entity.kinds.includes("models")).length, 1);
  // A resale profile slug resolves to nothing, so /tools/[slug] 404s.
  assert.equal(findCatalogEntityBySlug(entities, "xuliang2024--lowb"), null);
  assert.equal(entities.some((entity) => entity.sourceHref.includes("lowb")), false);
});

test("sanitizeRadarReport drops resale items everywhere and adjusts total", () => {
  const report = {
    schema_version: 1,
    date: "2026-12-21",
    collected_at: "2026-12-21T00:00:00Z",
    total: 2,
    score_max: 65,
    sources_unavailable: [],
    top_discoveries: [LOWB_ITEM, LEGIT_REPO],
    sections: [{ name: "New", items: [LOWB_ITEM, LEGIT_REPO] }],
    items: [LOWB_ITEM, LEGIT_REPO],
  };

  const clean = sanitizeRadarReport(report);
  assert.deepEqual(clean.items.map((item) => item.title), ["example/claude-router"]);
  assert.deepEqual(clean.top_discoveries.map((item) => item.title), ["example/claude-router"]);
  assert.deepEqual(clean.sections[0].items.map((item) => item.title), ["example/claude-router"]);
  assert.equal(clean.total, 1);

  // The client payload for Explore is clean even from a raw report.
  const slim = slimRadarReportForClient(report, { includeTopDiscoveries: true });
  assert.deepEqual(slim.items.map((item) => item.title), ["example/claude-router"]);
  assert.equal(slim.total, 1);
});

test("sanitizeTrendsReport drops resale rows, cross-references project URLs, reranks OpenRouter", () => {
  const trends = {
    schema_version: 1,
    generated_at: "2026-12-21T00:00:00Z",
    coverage: {
      snapshot_days: 4,
      start_date: "2026-12-18",
      end_date: "2026-12-21",
      retention_days: 90,
      repositories_tracked: 2,
    },
    minimum_window_days: { "7d": 7, "30d": 30 },
    projects: [
      {
        title: "xuliang2024/lowb",
        url: "https://github.com/xuliang2024/lowb",
        first_observed: "2026-12-18",
        latest_observed: "2026-12-21",
        observations: [],
        change_7d: null,
        change_30d: null,
      },
      {
        title: "example/claude-router",
        url: "https://github.com/example/claude-router",
        first_observed: "2026-12-18",
        latest_observed: "2026-12-21",
        observations: [],
        change_7d: null,
        change_30d: null,
      },
    ],
    app_trends: {
      snapshot_days: 4,
      start_date: "2026-12-18",
      end_date: "2026-12-21",
      apps_tracked: 2,
      apps: [
        {
          name: "Cheap AI Accounts",
          url: "https://cheap-accounts.example.com",
          category: "apps",
          description: RESALE_TOOL.description,
          metric: "likes",
          source_types: ["web"],
          first_observed: "2026-12-18",
          latest_observed: "2026-12-21",
          observations: [],
          change_7d: null,
          change_30d: null,
        },
        {
          name: "Claude Subscription Tracker",
          url: "https://tracker.example.com",
          category: "apps",
          description: LEGIT_TOOL.description,
          metric: "likes",
          source_types: ["web"],
          first_observed: "2026-12-18",
          latest_observed: "2026-12-21",
          observations: [],
          change_7d: null,
          change_30d: null,
        },
      ],
    },
    openrouter_trends: {
      schema_version: 1,
      generated_at: "2026-12-21T00:00:00Z",
      status: "available",
      as_of: "2026-12-21T00:00:00Z",
      errors: [],
      apps: {
        day: {
          start_date: "2026-12-20",
          end_date: "2026-12-21",
          as_of: "2026-12-21T00:00:00Z",
          rows: [
            {
              id: "cheap-accounts",
              name: "Cheap AI Accounts",
              url: "https://openrouter.ai/apps/cheap-accounts",
              description: RESALE_TOOL.description,
              rank: 1,
              total_tokens: "100",
            },
            {
              id: "tracker",
              name: "Claude Subscription Tracker",
              url: "https://openrouter.ai/apps/tracker",
              description: LEGIT_TOOL.description,
              rank: 2,
              total_tokens: "50",
            },
          ],
        },
      },
      models: {},
      app_attribution: null,
      model_attribution: null,
    },
  };

  const clean = sanitizeTrendsReport(trends, new Set(["github.com/xuliang2024/lowb"]));
  assert.deepEqual(clean.projects.map((project) => project.title), ["example/claude-router"]);
  assert.equal(clean.coverage.repositories_tracked, 1);
  assert.deepEqual(clean.app_trends.apps.map((app) => app.name), ["Claude Subscription Tracker"]);
  assert.equal(clean.app_trends.apps_tracked, 1);
  assert.deepEqual(
    clean.openrouter_trends.apps.day.rows.map((row) => [row.name, row.rank]),
    [["Claude Subscription Tracker", 1]],
  );
});

test("validateToolsReport drops already-collected resale tools and recomputes total", () => {
  const report = validateToolsReport({
    schema_version: 2,
    generated_at: "2026-12-21T00:00:00Z",
    total: 2,
    sources: [],
    sources_unavailable: [],
    verification_note: "A reachable page is not an endorsement.",
    items: [RESALE_TOOL, LEGIT_TOOL],
  });
  assert.deepEqual(report.items.map((tool) => tool.name), ["Claude Subscription Tracker"]);
  assert.equal(report.total, 1);
});

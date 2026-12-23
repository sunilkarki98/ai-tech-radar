import assert from "node:assert/strict";
import test from "node:test";
import { renderBadgeSvg, resolveBadgeModel } from "../lib/badge.ts";

test("resolveBadgeModel resolves live items, observed-delta fallbacks, rotated-out trends, and unknown slugs", () => {
  const report = {
    date: "2026-12-03",
    collected_at: "2026-12-03T02:17:00Z",
    total: 1,
    score_max: 65,
    sources_unavailable: [],
    top_discoveries: [],
    sections: [],
    items: [
      {
        title: "emerging/mcp-router",
        url: "https://github.com/emerging/mcp-router",
        category: "AI agent ecosystem",
        score: 51,
        stars: 450,
      },
    ],
  };

  const trends = {
    schema_version: 1,
    generated_at: "2026-12-03T02:17:00Z",
    coverage: {
      snapshot_days: 2,
      start_date: "2026-12-02",
      end_date: "2026-12-03",
      retention_days: 90,
      repositories_tracked: 2,
    },
    minimum_window_days: { "7d": 7, "30d": 30 },
    projects: [
      {
        title: "emerging/mcp-router",
        url: "https://github.com/emerging/mcp-router",
        first_observed: "2026-12-02",
        latest_observed: "2026-12-03",
        observations: [
          { date: "2026-12-02", stars: 300, forks: 20 },
          { date: "2026-12-03", stars: 450, forks: 30 },
        ],
        change_7d: null,
        change_30d: null,
      },
      {
        title: "rotated/old-breakout",
        url: "https://github.com/rotated/old-breakout",
        first_observed: "2026-11-01",
        latest_observed: "2026-11-28",
        observations: [
          { date: "2026-11-21", stars: 900, forks: 50 },
          { date: "2026-11-28", stars: 1200, forks: 70 },
        ],
        change_7d: {
          from_date: "2026-11-21",
          to_date: "2026-11-28",
          elapsed_days: 7,
          stars: { start: 900, end: 1200, delta: 300 },
          forks: { start: 50, end: 70, delta: 20 },
        },
        change_30d: null,
      },
    ],
  };

  const live = resolveBadgeModel("emerging--mcp-router", report, trends);
  assert.equal(live.found, true);
  assert.ok(live.valueText.includes("51/65"));
  assert.ok(live.valueText.includes("+150 ★ (1d)"));

  const rotated = resolveBadgeModel("rotated--old-breakout", report, trends);
  assert.equal(rotated.found, true);
  assert.ok(rotated.valueText.includes("1.2k ★"));
  assert.ok(rotated.valueText.includes("+300 ★ (7d)"));

  const missing = resolveBadgeModel("unknown--project", report, trends);
  assert.equal(missing.found, false);
  assert.equal(missing.valueText, "not tracked");
});

test("renderBadgeSvg escapes XML special characters cleanly", () => {
  const svg = renderBadgeSvg({
    found: true,
    labelText: "AI Tech Radar",
    valueText: '50/65 & <script>"test"',
  });
  assert.ok(svg.startsWith("<svg "));
  assert.ok(svg.includes("&amp; &lt;script&gt;&quot;test&quot;"));
  assert.equal(svg.includes("<script>"), false);
});

test("resolveBadgeModel gives no badge to an account-resale listing", () => {
  const report = {
    date: "2026-12-21",
    collected_at: "2026-12-21T00:00:00Z",
    total: 1,
    score_max: 65,
    sources_unavailable: [],
    top_discoveries: [],
    sections: [],
    items: [
      {
        title: "xuliang2024/lowb",
        url: "https://github.com/xuliang2024/lowb",
        homepage: "https://lowb.cc",
        category: "New AI projects",
        description:
          "AI subscription card-shop price comparison: compare ChatGPT Plus, Claude and Gemini accounts in stock at the lowest price. 卡网比价，有货最低价。",
        score: 60,
        stars: 500,
      },
    ],
  };
  const trends = {
    schema_version: 1,
    generated_at: "2026-12-21T00:00:00Z",
    coverage: {
      snapshot_days: 4,
      start_date: "2026-12-18",
      end_date: "2026-12-21",
      retention_days: 90,
      repositories_tracked: 1,
    },
    minimum_window_days: { "7d": 7, "30d": 30 },
    projects: [
      {
        title: "xuliang2024/lowb",
        url: "https://github.com/xuliang2024/lowb",
        first_observed: "2026-12-18",
        latest_observed: "2026-12-21",
        observations: [{ date: "2026-12-21", stars: 500, forks: 10 }],
        change_7d: null,
        change_30d: null,
      },
    ],
  };

  const model = resolveBadgeModel("xuliang2024--lowb", report, trends);
  assert.equal(model.found, false);
  assert.equal(model.valueText, "not tracked");
});

import assert from "node:assert/strict";
import test from "node:test";

const radarModule = await import("../lib/radar.ts").catch(() => null);

test("slimRadarReportForClient strips sections and trims heavy item fields", () => {
  assert.ok(radarModule, "radar module should exist");
  const full = {
    schema_version: 1,
    date: "2026-12-09",
    collected_at: "2026-12-09T17:11:27.644Z",
    total: 2,
    score_max: 100,
    score_note: "",
    sources_unavailable: [],
    top_discoveries: [],
    sections: [{ name: "AI agents", items: [] }],
    items: [
      {
        id: "github.com/owner/repo",
        title: "Test Repo",
        url: "https://github.com/owner/repo",
        description: "A test",
        score: 85,
        category: "agent",
        score_breakdown: { stars: 20, forks: 5 },
        ai_relevance_evidence: "collector notes",
        ai_relevance_filter_summary: "passed",
        created: "2020-01-01T00:00:00Z",
        default_branch: "main",
        is_fork: false,
        open_issues_count: 3,
        watchers: 100,
        latest_release_prerelease: false,
      },
    ],
    trends: { projects: [] },
  };

  const slim = radarModule.slimRadarReportForClient(full);
  assert.equal(slim.sections.length, 0);
  assert.ok(!("score_breakdown" in slim.items[0]));
  assert.ok(!("ai_relevance_evidence" in slim.items[0]));
  assert.ok(!("ai_relevance_filter_summary" in slim.items[0]));
  assert.ok(!("created" in slim.items[0]));
  assert.ok(!("default_branch" in slim.items[0]));
  assert.ok(!("is_fork" in slim.items[0]));
  assert.ok(!("open_issues_count" in slim.items[0]));
  assert.ok(!("watchers" in slim.items[0]));
  assert.ok(!("latest_release_prerelease" in slim.items[0]));
  assert.equal(slim.items[0].score, 85);
  assert.equal(slim.items[0].title, "Test Repo");
});

test("slimRadarReportForClient preserves null-score items (HN/HF papers lane)", () => {
  assert.ok(radarModule, "radar module should exist");
  const full = {
    ...{
      schema_version: 1,
      date: "2026-12-09",
      collected_at: "2026-12-09T17:11:27.644Z",
      total: 1,
      score_max: 100,
      score_note: "",
      sources_unavailable: [],
      top_discoveries: [],
      sections: [],
      items: [{ id: "hn/1", title: "HN paper", url: "https://example.com", description: "", score: null, category: "paper" }],
      trends: { projects: [] },
    },
  };
  const slim = radarModule.slimRadarReportForClient(full);
  assert.equal(slim.items.length, 1);
  assert.equal(slim.items[0].score, null);
});

test("slimRadarReportForClient keeps requested trend tables when options set", () => {
  assert.ok(radarModule, "radar module should exist");
  const full = {
    schema_version: 1,
    date: "2026-12-09",
    collected_at: "2026-12-09T17:11:27.644Z",
    total: 0,
    score_max: 100,
    score_note: "",
    sources_unavailable: [],
    top_discoveries: [],
    sections: [],
    items: [],
    trends: {
      schema_version: 1,
      generated_at: "2026-12-09T17:11:27.644Z",
      coverage: { snapshot_days: 7, start_date: "2026-12-01", end_date: "2026-12-09", retention_days: 90 },
      minimum_window_days: 3,
      projects: [{ name: "test", repo_url: "https://github.com/x/y" }],
      app_trends: { apps: [] },
      model_trends: { models: [{ name: "m", observations: [{ x: 1 }] }] },
      openrouter_trends: { models: { day: { rows: [] } } },
    },
  };
  const base = radarModule.slimRadarReportForClient(full);
  assert.ok(!base.trends.app_trends);
  assert.ok(!base.trends.model_trends);
  assert.ok(!base.trends.openrouter_trends);
  const explore = radarModule.slimRadarReportForClient(full, { includeExploreModels: true });
  assert.ok(explore.trends.model_trends?.models.length);
  assert.deepEqual(explore.trends.model_trends.models[0].observations, []);
  assert.ok(explore.trends.openrouter_trends);
});

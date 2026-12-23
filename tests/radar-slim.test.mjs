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

function scopedReport() {
  const observations = Array.from({ length: 40 }, (_, index) => ({
    date: new Date(Date.UTC(2026, 10, 1 + index)).toISOString().slice(0, 10),
    stars: 100 + index,
    forks: 10 + index,
  }));
  return {
    schema_version: 1,
    date: "2026-12-09",
    collected_at: "2026-12-09T17:11:27.644Z",
    total: 1,
    score_max: 100,
    score_note: "",
    sources_unavailable: [],
    top_discoveries: [],
    sections: [],
    items: [
      {
        title: "Catalog Repo",
        url: "https://github.com/Owner/Catalog-Repo",
        description: "in catalog",
        score: 50,
        category: "agent",
        audience_evidence: { developers: ["evidence"] },
      },
    ],
    trends: {
      schema_version: 1,
      generated_at: "2026-12-09T17:11:27.644Z",
      coverage: { snapshot_days: 40, start_date: "2026-11-01", end_date: "2026-12-09", retention_days: 90, repositories_tracked: 2 },
      minimum_window_days: { "7d": 3, "30d": 10 },
      projects: [
        {
          title: "Catalog Repo",
          url: "https://github.com/owner/catalog-repo/",
          first_observed: "2026-11-01",
          latest_observed: "2026-12-09",
          observations,
          change_7d: { from_date: "2026-12-02", to_date: "2026-12-09", elapsed_days: 7, stars: { start: 132, end: 139, delta: 7 }, forks: { start: 42, end: 49, delta: 7 } },
          change_30d: { from_date: "2026-11-09", to_date: "2026-12-09", elapsed_days: 30, stars: { start: 108, end: 139, delta: 31 }, forks: null },
        },
        {
          title: "Not In Catalog",
          url: "https://github.com/other/repo",
          first_observed: "2026-11-01",
          latest_observed: "2026-12-09",
          observations,
          change_7d: null,
          change_30d: null,
        },
      ],
      app_trends: {
        snapshot_days: 40, start_date: "2026-11-01", end_date: "2026-12-09", apps_tracked: 1,
        apps: [{
          name: "App", url: "https://example.com/app", category: "cat", description: "d",
          metric: "likes", source_types: ["product-hunt"],
          first_observed: "2026-11-01", latest_observed: "2026-12-09",
          observations: observations.map((entry) => ({ date: entry.date, likes: entry.stars, points: 1, stars: 2 })),
          change_7d: { from_date: "2026-12-02", to_date: "2026-12-09", elapsed_days: 7, likes: { start: 1, end: 2, delta: 1 }, points: { start: 1, end: 2, delta: 1 }, stars: null },
          change_30d: null,
        }],
      },
      demo_trends: {
        snapshot_days: 40, start_date: "2026-11-01", end_date: "2026-12-09", demos_tracked: 1,
        demos: [{
          name: "Demo", url: "https://huggingface.co/spaces/a/b", category: "cat",
          first_observed: "2026-11-01", latest_observed: "2026-12-09",
          observations: observations.map((entry) => ({ date: entry.date, likes: entry.stars })),
          change_7d: null, change_30d: null,
        }],
      },
      model_trends: {
        snapshot_days: 40, start_date: "2026-11-01", end_date: "2026-12-09", models_tracked: 1,
        models: [{
          name: "org/model", url: "https://huggingface.co/org/model", pipeline_tag: "text-generation",
          description: "m", downloads_30d: 10, likes: 1, tags: ["llm"],
          first_observed: "2026-11-01", latest_observed: "2026-12-09",
          observations: observations.map((entry) => ({ date: entry.date, downloads: entry.stars * 1000 })),
          change_7d: { from_date: "2026-12-02", to_date: "2026-12-09", elapsed_days: 7, downloads: { start: 1, end: 2, delta: 1 } },
          change_30d: null,
        }],
      },
      openrouter_trends: { models: { day: { rows: [] } }, apps: {} },
    },
  };
}

test("trendScope catalog keeps only compare-relevant projects and latest model observation", () => {
  const slim = radarModule.slimRadarReportForClient(scopedReport(), { trendScope: "catalog" });
  // Only the project matching a catalog item URL survives (case/slash-insensitive).
  assert.equal(slim.trends.projects.length, 1);
  assert.equal(slim.trends.projects[0].title, "Catalog Repo");
  // First + latest observations preserve the compare summary; forks dropped.
  assert.deepEqual(
    slim.trends.projects[0].observations.map((entry) => entry.stars),
    [100, 139],
  );
  assert.ok(slim.trends.projects[0].observations.every((entry) => entry.forks === null));
  assert.equal(slim.trends.projects[0].change_7d.stars.delta, 7);
  assert.equal(slim.trends.projects[0].change_30d, null);
  // App/demo leaderboards are not catalog data.
  assert.ok(!slim.trends.app_trends);
  assert.ok(!slim.trends.demo_trends);
  // Latest model observation kept for all-time downloads; windows dropped.
  assert.deepEqual(slim.trends.model_trends.models[0].observations, [
    { date: "2026-12-10", downloads: 139000 },
  ]);
  assert.equal(slim.trends.model_trends.models[0].change_7d, null);
  assert.ok(slim.trends.openrouter_trends);
  // Audience evidence is rendered by catalog cards, so it stays.
  assert.ok(slim.items[0].audience_evidence);
});

test("trendScope leaderboards keeps every record but caps history and unused fields", () => {
  const slim = radarModule.slimRadarReportForClient(scopedReport(), { trendScope: "leaderboards" });
  assert.equal(slim.trends.projects.length, 2);
  assert.equal(slim.trends.app_trends.apps.length, 1);
  assert.equal(slim.trends.demo_trends.demos.length, 1);
  assert.equal(slim.trends.model_trends.models.length, 1);
  for (const record of [
    ...slim.trends.projects,
    ...slim.trends.app_trends.apps,
    ...slim.trends.demo_trends.demos,
    ...slim.trends.model_trends.models,
  ]) {
    assert.equal(record.observations.length, 31);
    assert.equal(record.observations.at(-1).date, "2026-12-10");
  }
  // Fork counts stay only where ranking reads them for anomalous-growth
  // dampening: change windows and the last few observations.
  assert.ok(slim.trends.projects[0].observations.slice(0, -3).every((entry) => entry.forks === null));
  assert.ok(slim.trends.projects[0].observations.slice(-3).every((entry) => typeof entry.forks === "number"));
  assert.equal(slim.trends.projects[0].change_7d.forks.delta, 7);
  assert.deepEqual(Object.keys(slim.trends.app_trends.apps[0].observations[0]).sort(), ["date", "likes"]);
  assert.equal(slim.trends.app_trends.apps[0].change_7d.points, null);
  assert.equal(slim.trends.app_trends.apps[0].change_7d.likes.delta, 1);
  // Audience evidence is not rendered on Trending.
  assert.ok(!("audience_evidence" in slim.items[0]));
});

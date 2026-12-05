import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalGithubUrl,
  filterAndSortTrends,
  findProjectTrend,
  formatTrendSummary,
  getObservedGrowthPercent,
  getObservedLikeChange,
  getObservedStarChange,
  getRisingTrendEntries,
  resolveTrendDestination,
} from "../lib/trends.ts";

const sampleTrends = {
  schema_version: 1,
  generated_at: "2026-12-02T03:00:00Z",
  coverage: {
    snapshot_days: 8,
    start_date: "2026-11-24",
    end_date: "2026-12-02",
    retention_days: 90,
    repositories_tracked: 2,
  },
  minimum_window_days: { "7d": 7, "30d": 30 },
  projects: [
    {
      title: "nousresearch/hermes-agent",
      url: "https://github.com/nousresearch/hermes-agent",
      first_observed: "2026-11-24",
      latest_observed: "2026-12-02",
      observations: [
        { date: "2026-11-24", stars: 250000, forks: 55000 },
        { date: "2026-12-02", stars: 251200, forks: 55400 },
      ],
      change_7d: {
        from_date: "2026-11-24",
        to_date: "2026-12-02",
        elapsed_days: 8,
        stars: { start: 250000, end: 251200, delta: 1200 },
        forks: { start: 55000, end: 55400, delta: 400 },
      },
      change_30d: null,
    },
    {
      title: "example/short-span",
      url: "https://github.com/example/short-span",
      first_observed: "2026-12-01",
      latest_observed: "2026-12-02",
      observations: [
        { date: "2026-12-01", stars: 100, forks: 10 },
        { date: "2026-12-02", stars: 118, forks: 12 },
      ],
      change_7d: null,
      change_30d: null,
    },
  ],
};

test("normalizes GitHub URLs consistently for trend matching", () => {
  assert.equal(
    canonicalGithubUrl("https://github.com/NousResearch/Hermes-Agent.git/"),
    "https://github.com/nousresearch/hermes-agent",
  );
  assert.equal(canonicalGithubUrl("https://news.ycombinator.com/item?id=123"), null);

  const match = findProjectTrend(sampleTrends, "https://github.com/NousResearch/Hermes-Agent");
  assert.equal(match?.title, "nousresearch/hermes-agent");
});

test("formats 7d+ trend changes and honest shorter-span observations", () => {
  const sevenDay = formatTrendSummary(sampleTrends.projects[0]);
  assert.equal(sevenDay.text, "+1,200 stars (8d)");
  assert.equal(sevenDay.tone, "positive");

  const oneDay = formatTrendSummary(sampleTrends.projects[1]);
  assert.equal(oneDay.text, "+18 stars (1d observed)");
  assert.match(oneDay.detail ?? "", /building 7d baseline/i);

  const baselineOnly = formatTrendSummary({
    ...sampleTrends.projects[1],
    observations: [{ date: "2026-12-02", stars: 118, forks: 12 }],
  });
  assert.equal(baselineOnly.text, "Baseline recorded (1 snapshot)");
  assert.equal(baselineOnly.tone, "pending");

  const missing = formatTrendSummary(null);
  assert.equal(missing.text, "Not tracked in history yet");
  assert.equal(missing.tone, "pending");
});

test("getObservedStarChange skips null star observations and preserves negative deltas", () => {
  const withNullEndpoints = {
    title: "example/null-stars",
    url: "https://github.com/example/null-stars",
    first_observed: "2026-11-30",
    latest_observed: "2026-12-03",
    observations: [
      { date: "2026-11-30", stars: null, forks: 5 },
      { date: "2026-12-01", stars: 100, forks: 6 },
      { date: "2026-12-02", stars: 92, forks: 6 },
      { date: "2026-12-03", stars: null, forks: 7 },
    ],
    change_7d: null,
    change_30d: null,
  };

  const change = getObservedStarChange(withNullEndpoints);
  assert.deepEqual(change, {
    delta: -8,
    elapsedDays: 1,
    fromDate: "2026-12-01",
    toDate: "2026-12-02",
    isSevenDayWindow: false,
  });

  const singleNumeric = {
    ...withNullEndpoints,
    observations: [
      { date: "2026-11-30", stars: null, forks: 5 },
      { date: "2026-12-01", stars: 100, forks: 6 },
    ],
  };
  assert.equal(getObservedStarChange(singleNumeric), null);
  assert.equal(getObservedStarChange(sampleTrends.projects[0])?.isSevenDayWindow, true);
});

test("getRisingTrendEntries enforces apples-to-apples 7d+ gating once available", () => {
  const shortHighDelta = {
    title: "fast/new-repo",
    url: "https://github.com/fast/new-repo",
    first_observed: "2026-12-01",
    latest_observed: "2026-12-02",
    observations: [
      { date: "2026-12-01", stars: 50, forks: 2 },
      { date: "2026-12-02", stars: 5050, forks: 20 },
    ],
    change_7d: null,
    change_30d: null,
  };
  const negativeRepo = {
    title: "cooling/repo",
    url: "https://github.com/cooling/repo",
    first_observed: "2026-12-01",
    latest_observed: "2026-12-02",
    observations: [
      { date: "2026-12-01", stars: 500, forks: 20 },
      { date: "2026-12-02", stars: 490, forks: 20 },
    ],
    change_7d: null,
    change_30d: null,
  };

  // Early phase (no 7d changes exist yet): ranks positive observed deltas.
  const early = getRisingTrendEntries([sampleTrends.projects[1], shortHighDelta, negativeRepo], 8);
  assert.equal(early.windowMode, "observed");
  assert.deepEqual(
    early.entries.map((entry) => entry.project.title),
    ["fast/new-repo", "example/short-span"],
  );

  // Mixed phase (7d change exists): ranks only 7d+ positive projects so windows match.
  const mixed = getRisingTrendEntries([sampleTrends.projects[0], shortHighDelta, negativeRepo], 8);
  assert.equal(mixed.windowMode, "7d");
  assert.deepEqual(
    mixed.entries.map((entry) => entry.project.title),
    ["nousresearch/hermes-agent"],
  );
});

test("resolveTrendDestination falls back safely across radar, discovered tools, and GitHub", () => {
  const radarSlugs = new Set(["nousresearch--hermes-agent"]);
  const discoveredByGithubUrl = new Map([
    ["https://github.com/xerj-org/xerj", "xerj-ai"],
  ]);

  assert.deepEqual(
    resolveTrendDestination(
      "https://github.com/nousresearch/hermes-agent",
      "NousResearch/Hermes-Agent",
      radarSlugs,
      discoveredByGithubUrl,
    ),
    { href: "/tools/nousresearch--hermes-agent", external: false },
  );

  assert.deepEqual(
    resolveTrendDestination(
      "https://github.com/Xerj-Org/XERJ.git/",
      "xerj-org/xerj",
      radarSlugs,
      discoveredByGithubUrl,
    ),
    { href: "/tools/discovered/xerj-ai", external: false },
  );

  assert.deepEqual(
    resolveTrendDestination(
      "https://github.com/rotated/old-repo",
      "rotated/old-repo",
      radarSlugs,
      discoveredByGithubUrl,
    ),
    { href: "https://github.com/rotated/old-repo", external: true },
  );
});

test("filterAndSortTrends filters by search and direction and sorts reliably", () => {
  const declining = {
    title: "alpha/cooling",
    url: "https://github.com/alpha/cooling",
    first_observed: "2026-12-01",
    latest_observed: "2026-12-02",
    observations: [
      { date: "2026-12-01", stars: 900, forks: 10 },
      { date: "2026-12-02", stars: 880, forks: 10 },
    ],
    change_7d: null,
    change_30d: null,
  };
  const projects = [...sampleTrends.projects, declining];

  assert.deepEqual(
    filterAndSortTrends(projects, { query: "", direction: "declining", sort: "observed" }).map((p) => p.title),
    ["alpha/cooling"],
  );
  assert.deepEqual(
    filterAndSortTrends(projects, { query: "hermes", direction: "gaining", sort: "stars" }).map((p) => p.title),
    ["nousresearch/hermes-agent"],
  );
  assert.deepEqual(
    filterAndSortTrends(projects, { query: "", direction: "all", sort: "name" }).map((p) => p.title),
    ["alpha/cooling", "example/short-span", "nousresearch/hermes-agent"],
  );
  assert.equal(getObservedGrowthPercent(sampleTrends.projects[1]), 18);
  assert.equal(
    getObservedGrowthPercent({
      ...sampleTrends.projects[1],
      observations: [
        { date: "2026-12-01", stars: 5, forks: 0 },
        { date: "2026-12-02", stars: 15, forks: 1 },
      ],
    }),
    null,
  );
  assert.deepEqual(
    filterAndSortTrends(projects, { query: "", direction: "gaining", sort: "growth" }).map((p) => p.title),
    ["example/short-span", "nousresearch/hermes-agent"],
  );

  const demoLikeChange = getObservedLikeChange({
    name: "MCP Studio",
    url: "https://huggingface.co/spaces/sample/mcp-studio",
    category: "Agent tools & integrations",
    first_observed: "2026-12-01",
    latest_observed: "2026-12-02",
    observations: [
      { date: "2026-12-01", likes: 14 },
      { date: "2026-12-02", likes: 22 },
    ],
    change_7d: null,
    change_30d: null,
  });
  assert.equal(demoLikeChange?.delta, 8);
  assert.equal(demoLikeChange?.elapsedDays, 1);
});

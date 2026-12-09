import assert from "node:assert/strict";
import test from "node:test";
import { getExploreTrendingProjects } from "../lib/explore-trends.ts";

const project = (title, url, delta) => ({
  title,
  url,
  category: "AI agent ecosystem",
  description: `${title} project description.`,
  technology_category: "Agents & automation",
  stars: 100 + delta,
});

const report = {
  date: "2026-12-09",
  collected_at: "2026-12-09T14:47:27.676Z",
  total: 4,
  score_max: 65,
  sources_unavailable: [],
  top_discoveries: [],
  sections: [],
  items: [
    project("Rising repo", "https://github.com/sample/rising", 80),
    project("Short baseline", "https://github.com/sample/short", 500),
    project("Declining repo", "https://github.com/sample/declining", -10),
    project("No trend", "https://github.com/sample/no-trend", 0),
    project("Slower longer window", "https://github.com/sample/slower", 100),
  ],
  trends: {
    schema_version: 1,
    generated_at: "2026-12-09T14:48:30.415Z",
    coverage: {
      snapshot_days: 7,
      start_date: "2026-12-01",
      end_date: "2026-12-09",
      retention_days: 90,
      repositories_tracked: 4,
    },
    minimum_window_days: { "7d": 7, "30d": 30 },
    projects: [
      {
        title: "sample/rising",
        url: "https://github.com/sample/rising",
        observations: [],
        change_7d: {
          from_date: "2026-12-01",
          to_date: "2026-12-09",
          elapsed_days: 8,
          stars: { start: 100, end: 180, delta: 80 },
          forks: null,
        },
        change_30d: null,
      },
      {
        title: "sample/short",
        url: "https://github.com/sample/short",
        observations: [],
        change_7d: {
          from_date: "2026-12-08",
          to_date: "2026-12-09",
          elapsed_days: 1,
          stars: { start: 100, end: 600, delta: 500 },
          forks: null,
        },
        change_30d: null,
      },
      {
        title: "sample/declining",
        url: "https://github.com/sample/declining",
        observations: [],
        change_7d: {
          from_date: "2026-12-01",
          to_date: "2026-12-09",
          elapsed_days: 8,
          stars: { start: 110, end: 100, delta: -10 },
          forks: null,
        },
        change_30d: null,
      },
      {
        title: "sample/no-trend",
        url: "https://github.com/sample/no-trend",
        observations: [],
        change_7d: null,
        change_30d: null,
      },
      {
        title: "sample/slower",
        url: "https://github.com/sample/slower",
        observations: [],
        change_7d: {
          from_date: "2026-11-25",
          to_date: "2026-12-09",
          elapsed_days: 14,
          stars: { start: 100, end: 200, delta: 100 },
          forks: null,
        },
        change_30d: null,
      },
    ],
  },
};

test("Explore highlights only positive changes from comparable 7+ day windows", () => {
  const highlights = getExploreTrendingProjects(report, 3);
  assert.equal(highlights.length, 2);
  assert.equal(highlights[0].title, "Rising repo");
  assert.equal(highlights[0].delta, 80);
  assert.equal(highlights[0].elapsedDays, 8);
  assert.equal(highlights[0].category, "Agents & automation");
  assert.equal(highlights[0].starsPerDay, 10);
});

test("ranks different 7+ day observation windows by average daily gain, not raw totals", () => {
  const highlights = getExploreTrendingProjects(report, 3);
  assert.equal(highlights[0].title, "Rising repo");
  assert.equal(highlights.some((entry) => entry.title === "Slower longer window"), true);
  assert.equal(highlights.find((entry) => entry.title === "Slower longer window")?.starsPerDay, 100 / 14);
});

test("deduplicates canonical GitHub URLs and rejects malformed trend windows", () => {
  const duplicateReport = {
    ...report,
    items: [
      ...report.items,
      project("Duplicate canonical URL", "https://github.com/SAMPLE/rising.git?utm_source=test#readme", 80),
      project("Malformed dates", "https://github.com/sample/malformed", 99),
    ],
    trends: {
      ...report.trends,
      projects: [
        ...report.trends.projects,
        {
          title: "sample/malformed",
          url: "https://github.com/sample/malformed",
          observations: [],
          change_7d: {
            from_date: "invalid",
            to_date: "invalid",
            elapsed_days: 7,
            stars: { start: 100, end: 199, delta: 99 },
            forks: null,
          },
          change_30d: null,
        },
      ],
    },
  };
  const highlights = getExploreTrendingProjects(duplicateReport, 6);
  assert.equal(highlights.filter((entry) => entry.url.toLowerCase().includes("rising")).length, 1);
  assert.equal(highlights.some((entry) => entry.title === "Malformed dates"), false);
});

test("returns no trend highlights when the baseline is missing", () => {
  assert.deepEqual(getExploreTrendingProjects({ ...report, trends: null }), []);
  assert.deepEqual(getExploreTrendingProjects(null), []);
});

test("honors the display limit without changing ranking", () => {
  const expanded = {
    ...report,
    trends: {
      ...report.trends,
      projects: [
        ...report.trends.projects,
        {
          title: "sample/second",
          url: "https://github.com/sample/second",
          observations: [],
          change_7d: {
            from_date: "2026-12-01",
            to_date: "2026-12-09",
            elapsed_days: 8,
            stars: { start: 100, end: 130, delta: 30 },
            forks: null,
          },
          change_30d: null,
        },
      ],
    },
    items: [
      ...report.items,
      project("Second rising repo", "https://github.com/sample/second", 30),
    ],
  };
  assert.deepEqual(
    getExploreTrendingProjects(expanded, 1).map((entry) => entry.title),
    ["Rising repo"],
  );
});

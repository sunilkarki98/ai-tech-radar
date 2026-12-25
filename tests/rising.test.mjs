import assert from "node:assert/strict";
import test from "node:test";
import { risingFromTrend, risingLabel, risingScore, topRising } from "../lib/rising.ts";
import { getTaskGuide, matchScore, recommendStep } from "../lib/task-recommender.ts";

test("rising uses collector 7d window and labels it this week", () => {
  const signal = risingFromTrend({
    change_7d: { from_date: "2026-12-18", to_date: "2026-12-25", elapsed_days: 7, stars: { start: 100, end: 1340, delta: 1240 } },
    observations: [],
  }, "stars");
  assert.equal(signal.delta, 1240);
  assert.equal(risingLabel(signal), "🔥 Rising this week +1,240 stars");
});

test("longer windows are labelled with their real length, never this week", () => {
  const signal = risingFromTrend({
    change_7d: { from_date: "2026-12-11", to_date: "2026-12-25", elapsed_days: 14, stars: { start: 100, end: 300, delta: 200 } },
  }, "stars");
  assert.equal(risingLabel(signal), "🔥 Rising in last 14d +200 stars");
});

test("no fake rising: flat, declining, single-snapshot and 1-day spans give null", () => {
  assert.equal(risingFromTrend({ change_7d: { from_date: "2026-12-18", to_date: "2026-12-25", elapsed_days: 7, stars: { start: 100, end: 90, delta: -10 } } }, "stars"), null);
  assert.equal(risingFromTrend({ observations: [{ date: "2026-12-25", stars: 100 }] }, "stars"), null);
  assert.equal(risingFromTrend({ observations: [{ date: "2026-12-24", stars: 100 }, { date: "2026-12-25", stars: 500 }] }, "stars"), null);
  const observed = risingFromTrend({ observations: [{ date: "2026-12-20", downloads: 1000 }, { date: "2026-12-25", downloads: 61000 }] }, "downloads");
  assert.equal(risingLabel(observed), "🔥 Rising in last 5d +60,000 downloads");
});

test("rising score scales downloads down versus stars", () => {
  const stars = { metric: "stars", delta: 1000, elapsedDays: 7, fromDate: "", toDate: "" };
  const downloads = { metric: "downloads", delta: 1000, elapsedDays: 7, fromDate: "", toDate: "" };
  assert.ok(risingScore(stars) > risingScore(downloads));
  assert.equal(risingScore(undefined), 0);
  assert.equal(topRising([{ rising: downloads }, { rising: stars }]).rising, stars);
  assert.equal(topRising([{}, {}]), null);
});

function entity(overrides = {}) {
  return {
    slug: "tool", title: "Coding Assistant", description: "coding pair programming developer tool",
    kinds: ["repos"], category: "Coding", costTier: "open_source_free", costLabel: "Free",
    licenseStatus: "open_source", tasks: ["app-dev"], capabilities: [], tags: [], stars: 1000,
    ...overrides,
  };
}

test("rising newcomer beats all-time giant, giant shown as all-time popular", () => {
  const step = getTaskGuide("coding").steps[0];
  const giant = entity({ slug: "giant", title: "Giant Coding Assistant", stars: 200000,
    rising: { metric: "stars", delta: 10, elapsedDays: 7, fromDate: "", toDate: "" } });
  const rising = entity({ slug: "rising", title: "Rising Coding Assistant", stars: 5000,
    rising: { metric: "stars", delta: 3000, elapsedDays: 7, fromDate: "", toDate: "" } });
  const other = entity({ slug: "other", title: "Other Coding Assistant", stars: 3000,
    rising: { metric: "stars", delta: 500, elapsedDays: 7, fromDate: "", toDate: "" } });
  const third = entity({ slug: "third", title: "Third Coding Assistant", stars: 2000,
    rising: { metric: "stars", delta: 100, elapsedDays: 7, fromDate: "", toDate: "" } });
  const result = recommendStep([giant, rising, other, third], step);
  const overall = result.picks.find((pick) => pick.label === "Best overall");
  assert.equal(overall.entity.slug, "rising");
  assert.equal(overall.risingLabel, "🔥 Rising this week +3,000 stars");
  assert.ok(!result.picks.some((pick) => pick.entity.slug === "giant"));
  assert.equal(result.allTimePopular.entity.slug, "giant");
});

test("step mismatches are excluded: diagram tool and model router", () => {
  const assistant = getTaskGuide("coding").steps[0];
  const diagram = entity({ title: "archify", description: "Turn any codebase into an interactive diagram. An Agent Skill for Claude Code, Cursor and more. coding" });
  assert.equal(matchScore(diagram, assistant), -1);
  const writing = getTaskGuide("content-creation").steps.find((s) => s.id === "writing");
  const router = entity({ title: "Intelligent-Model-Router", description: "A free router scores every prompt and sends it to the cheapest model. prompts" });
  assert.equal(matchScore(router, writing), -1);
  const legit = entity({ title: "Script Writer", description: "script and copywriting assistant for content creation" });
  assert.ok(matchScore(legit, writing) > 0);
});

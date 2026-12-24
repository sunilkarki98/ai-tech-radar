import assert from "node:assert/strict";
import test from "node:test";
import { dedupePicksBySlug } from "../lib/task-recommender.ts";
import {
  DEFAULT_TREND_PERIOD,
  resolveTrendPeriod,
} from "../lib/trending-format.ts";

test("dedupePicksBySlug keeps one copy of a pick repeated across steps", () => {
  // Regression: "Save all" flattened picks across steps without dedupe, so
  // a tool picked in two steps was toggled twice and ended unsaved, and
  // the button count double-counted it.
  const picks = [
    { slug: "video-editor", label: "Best free" },
    { slug: "voice-tool", label: "Best overall" },
    { slug: "video-editor", label: "Best overall" },
    { slug: "image-tool", label: "Best free" },
    { slug: "voice-tool", label: "Open-source" },
  ];
  const deduped = dedupePicksBySlug(picks);
  assert.deepEqual(
    deduped.map((pick) => pick.slug),
    ["video-editor", "voice-tool", "image-tool"],
  );
  // First occurrence wins, so step order and labels are preserved.
  assert.equal(deduped[0].label, "Best free");
  assert.equal(deduped[1].label, "Best overall");
});

test("dedupePicksBySlug leaves distinct picks and empty lists untouched", () => {
  assert.deepEqual(dedupePicksBySlug([]), []);
  const picks = [{ slug: "a" }, { slug: "b" }, { slug: "c" }];
  assert.deepEqual(dedupePicksBySlug(picks), picks);
});

test("Trending defaults to Week, explicit Day still works", () => {
  assert.equal(DEFAULT_TREND_PERIOD, "week");
  assert.equal(resolveTrendPeriod(null), "week");
  assert.equal(resolveTrendPeriod(undefined), "week");
  assert.equal(resolveTrendPeriod(""), "week");
  assert.equal(resolveTrendPeriod("nonsense"), "week");
  // Explicit ?period=day / month must not be overridden by the default.
  assert.equal(resolveTrendPeriod("day"), "day");
  assert.equal(resolveTrendPeriod("week"), "week");
  assert.equal(resolveTrendPeriod("month"), "month");
});

import assert from "node:assert/strict";
import test from "node:test";
import * as heroTimeFilter from "../lib/hero-time-filter.ts";

test("homepage news day matching uses UTC boundaries", () => {
  const article = Date.parse("2020-01-01T00:30:00Z");
  const sameUtcDay = Date.parse("2020-01-01T23:30:00Z");
  const nextUtcDay = Date.parse("2020-01-02T00:30:00Z");

  assert.equal(heroTimeFilter.isHeroTimestampToday(article, sameUtcDay), true);
  assert.equal(heroTimeFilter.isHeroTimestampToday(article, nextUtcDay), false);
});

test("homepage news times are displayed in UTC", () => {
  assert.equal(
    heroTimeFilter.formatHeroNewsTime?.(Date.parse("2020-01-01T00:30:00Z")),
    "12:30 AM UTC",
  );
});

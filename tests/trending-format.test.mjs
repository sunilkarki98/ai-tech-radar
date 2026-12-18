import assert from "node:assert/strict";
import test from "node:test";
import {
  formatTrendCoverage,
  formatTrendDailyRate,
  formatTrendRange,
  formatTrendRangePair,
  parseSourceAttribution,
} from "../lib/trending-format.ts";

test("formats compact daily trend rates without raw precision", () => {
  assert.equal(formatTrendDailyRate({ delta: 4_806_024.4, elapsedDays: 1 }), "4.8M");
  assert.equal(formatTrendDailyRate({ delta: 11_038, elapsedDays: 7 }), "1.6K");
  assert.equal(formatTrendDailyRate({ delta: 155.47, elapsedDays: 1 }), "155.5");
  assert.equal(formatTrendDailyRate({ delta: 500, elapsedDays: 0 }), "0");
});

test("keeps start and end labels distinct in compact trend ranges", () => {
  assert.equal(
    formatTrendRange({ start: 4_000_000_000, end: 4_005_000_000, delta: 5_000_000 }, "downloads"),
    "4B → 4.01B downloads",
  );
  assert.equal(
    formatTrendRange({ start: 4_000_000_000, end: 4_000_500_000, delta: 500_000 }, "downloads"),
    "4B → 4.001B downloads",
  );
  assert.equal(
    formatTrendRange({ start: 100, end: 120, delta: 20 }, "stars"),
    "100 → 120 stars",
  );
  assert.equal(
    formatTrendRange({ start: 4_000_000_000, end: 4_000_005_000, delta: 5_000 }, "downloads"),
    "+5K downloads",
  );
  assert.equal(formatTrendRange({ start: 500, end: 500, delta: 0 }, "stars"), "500 stars");
  assert.deepEqual(formatTrendRangePair(1_200_000, 1_200_004), {
    start: "1.2M",
    end: "1.2M",
    distinct: false,
  });
});

test("normalizes raw OpenRouter attribution metadata", () => {
  assert.deepEqual(
    parseSourceAttribution("Source: OpenRouter (openrouter.ai/apps), as of 2026-12-17T10:24:17.040Z."),
    {
      sourceName: "OpenRouter",
      sourceDetail: "openrouter.ai/apps",
      sourceUrl: "https://openrouter.ai/apps",
      asOf: "2026-12-17T10:24:17.040Z",
    },
  );
  assert.deepEqual(
    parseSourceAttribution("Source: OpenRouter (openrouter.ai/rankings), as of 2026-12-17T10:24:17.040Z."),
    {
      sourceName: "OpenRouter",
      sourceDetail: "openrouter.ai/rankings",
      sourceUrl: "https://openrouter.ai/rankings",
      asOf: "2026-12-17T10:24:17.040Z",
    },
  );
  assert.deepEqual(parseSourceAttribution("Source: OpenRouter."), {
    sourceName: "OpenRouter",
    sourceDetail: null,
    sourceUrl: null,
    asOf: null,
  });
  assert.equal(parseSourceAttribution(""), null);
  assert.equal(parseSourceAttribution(null), null);
});

test("formats coverage copy with category acronyms intact", () => {
  assert.equal(
    formatTrendCoverage({
      category: "models",
      freshWindowCount: 197,
      trackedCount: 200,
      period: "day",
      available: true,
    }),
    "197 of 200 tracked AI models have a current day comparison.",
  );
  assert.equal(
    formatTrendCoverage({
      category: "repos",
      freshWindowCount: 12,
      trackedCount: 30,
      period: "week",
      available: true,
    }),
    "12 of 30 tracked repositories have a current week comparison.",
  );
  assert.equal(
    formatTrendCoverage({
      category: "apps",
      freshWindowCount: 0,
      trackedCount: 0,
      period: "month",
      available: false,
    }),
    "Comparison coverage is unavailable.",
  );
});

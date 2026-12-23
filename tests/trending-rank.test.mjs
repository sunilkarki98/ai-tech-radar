import assert from "node:assert/strict";
import test from "node:test";
import {
  dedupeTrendingEntries,
  isQualifiedTrendingEntry,
  normalizeTrendTitle,
  rankTrendingEntries,
} from "../lib/trending-rank.ts";

function entry(overrides = {}) {
  return {
    title: "Example App",
    description: "An AI app.",
    externalUrl: "https://huggingface.co/spaces/example/example-app",
    metric: "likes",
    change: { start: 100, end: 130, delta: 30, elapsedDays: 1 },
    ...overrides,
  };
}

test("normalizeTrendTitle collapses punctuation and case", () => {
  assert.equal(
    normalizeTrendTitle("Qwen-Image 2.1  Uncensored Omni"),
    "qwen image 2 1 uncensored omni",
  );
});

test("dedupes the same Space re-uploaded by two owners, keeping the strongest", () => {
  const weaker = entry({
    title: "Qwen-Image 2.1 Uncensored Omni",
    externalUrl: "https://huggingface.co/spaces/Jamesmiltonp/qwen-image-21-uncensored-omni",
    change: { start: 7, end: 15, delta: 8, elapsedDays: 1 },
  });
  const stronger = entry({
    title: "Qwen-Image 2.1 Uncensored Omni",
    externalUrl: "https://huggingface.co/spaces/jamaltan32/qwen-image-21-uncensored-omni",
    change: { start: 16, end: 19, delta: 3, elapsedDays: 1 },
  });
  // Stronger = higher blended score here (8/(7+50) > 3/(16+50)), so the
  // 7->15 copy is kept; either way only one Qwen entry may remain.
  const deduped = dedupeTrendingEntries([stronger, weaker], true);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].externalUrl, weaker.externalUrl);
});

test("dedupes identical URLs and keeps distinct products", () => {
  const a = entry({ title: "Alpha", externalUrl: "https://example.com/alpha" });
  const aCopy = entry({
    title: "Alpha (mirror)",
    externalUrl: "https://www.example.com/alpha/",
    change: { start: 100, end: 110, delta: 10, elapsedDays: 1 },
  });
  const b = entry({ title: "Beta", externalUrl: "https://example.com/beta" });
  const deduped = dedupeTrendingEntries([a, aCopy, b], true);
  assert.deepEqual(deduped.map((item) => item.title).sort(), ["Alpha", "Beta"]);
});

test("minimum signal floors are metric-specific", () => {
  assert.equal(
    isQualifiedTrendingEntry(entry({ change: { start: 3, end: 9, delta: 6, elapsedDays: 1 } })),
    false,
  );
  assert.equal(
    isQualifiedTrendingEntry(entry({ change: { start: 20, end: 32, delta: 12, elapsedDays: 7 } })),
    true,
  );
  assert.equal(
    isQualifiedTrendingEntry(
      entry({ metric: "stars", change: { start: 90, end: 130, delta: 40, elapsedDays: 1 } }),
    ),
    true,
  );
  assert.equal(
    isQualifiedTrendingEntry(
      entry({ metric: "stars", change: { start: 10, end: 40, delta: 30, elapsedDays: 1 } }),
    ),
    false,
  );
  assert.equal(
    isQualifiedTrendingEntry(
      entry({
        metric: "downloads",
        change: { start: 50000, end: 51500, delta: 1500, elapsedDays: 7 },
      }),
    ),
    true,
  );
});

test("tiny-base percentage jump cannot outrank qualified entries (Chotu TTS case)", () => {
  const chotu = entry({
    title: "Chotu TTS",
    externalUrl: "https://huggingface.co/spaces/Zhu-FaceOnLive/Chotu-TTS",
    change: { start: 3, end: 9, delta: 6, elapsedDays: 1 },
  });
  const basalt = entry({
    title: "Basalt",
    externalUrl: "https://github.com/example/basalt",
    metric: "stars",
    change: { start: 8762, end: 8971, delta: 209, elapsedDays: 1 },
  });
  const hermes = entry({
    title: "Hermes Agent",
    externalUrl: "https://github.com/example/hermes-agent",
    metric: "stars",
    change: { start: 274712, end: 275020, delta: 308, elapsedDays: 1 },
  });
  const ranked = rankTrendingEntries([chotu, basalt, hermes], { relativeGrowth: true });
  assert.notEqual(ranked[0].title, "Chotu TTS");
  assert.equal(ranked[ranked.length - 1].title, "Chotu TTS");
  assert.equal(ranked.length, 3);
});

test("duplicate Qwen entries collapse to one and rank below qualified apps", () => {
  const qwenA = entry({
    title: "Qwen-Image 2.1 Uncensored Omni",
    externalUrl: "https://huggingface.co/spaces/jamaltan32/qwen-image-21-uncensored-omni",
    change: { start: 16, end: 19, delta: 3, elapsedDays: 1 },
  });
  const qwenB = entry({
    title: "Qwen-Image 2.1 Uncensored Omni",
    externalUrl: "https://huggingface.co/spaces/Jamesmiltonp/qwen-image-21-uncensored-omni",
    change: { start: 7, end: 15, delta: 8, elapsedDays: 1 },
  });
  const qualified = entry({
    title: "Open TTS Leaderboard",
    externalUrl: "https://huggingface.co/spaces/example/open-tts",
    change: { start: 154, end: 167, delta: 13, elapsedDays: 7 },
  });
  const ranked = rankTrendingEntries([qwenA, qwenB, qualified], { relativeGrowth: true });
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].title, "Open TTS Leaderboard");
  assert.equal(ranked.filter((item) => item.title.includes("Qwen")).length, 1);
});

test("account-resale listings never rank", () => {
  const resale = entry({
    title: "xuliang2024/lowb",
    description:
      "AI 订阅卡网比价：聚合卡网/发卡站报价，对比 ChatGPT Plus、Claude、Gemini 有货最低价。AI subscription price comparison tracker.",
    externalUrl: "https://github.com/xuliang2024/lowb",
    metric: "stars",
    change: { start: 100, end: 900, delta: 800, elapsedDays: 1 },
  });
  const legit = entry({ title: "Legit App" });
  const ranked = rankTrendingEntries([resale, legit], { relativeGrowth: true });
  assert.deepEqual(ranked.map((item) => item.title), ["Legit App"]);
});

test("non-positive growth is excluded and limit is respected", () => {
  const entries = Array.from({ length: 15 }, (_, index) =>
    entry({
      title: `App ${index}`,
      externalUrl: `https://example.com/app-${index}`,
      change: { start: 100, end: 100 + index, delta: index, elapsedDays: 1 },
    }),
  );
  const ranked = rankTrendingEntries(entries, { relativeGrowth: true, limit: 10 });
  assert.equal(ranked.length, 10);
  assert.ok(ranked.every((item) => item.change.delta > 0));
});

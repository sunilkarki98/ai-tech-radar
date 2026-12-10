import assert from "node:assert/strict";
import test from "node:test";
const exploreSearch = await import("../lib/explore-search.ts").catch(() => ({}));

test("Explore search matches repository topics, tags, and language", () => {
  const entry = {
    title: "acme/runtime",
    description: "Fast inference server.",
    category: "AI infrastructure",
    radarItem: {
      language: "Rust",
      topics: ["local-llm", "inference"],
      tags: ["open weights"],
    },
  };

  assert.equal(exploreSearch.matchesExploreSearch?.(entry, "open weights"), true);
  assert.equal(exploreSearch.matchesExploreSearch?.(entry, "rust"), true);
});

test("Explore search matches discovered app categories and topics", () => {
  const entry = {
    title: "Voice Desk",
    description: "A meeting assistant.",
    category: "AI app",
    tool: {
      categories: ["Speech & audio"],
      signals: { topics: ["transcription", "diarization"] },
    },
  };

  assert.equal(exploreSearch.matchesExploreSearch?.(entry, "diarization"), true);
  assert.equal(exploreSearch.matchesExploreSearch?.(entry, "speech & audio"), true);
});

test("Explore search matches AI model pipeline tags and ecosystem tags", () => {
  const modelEntry = {
    title: "sentence-transformers/all-MiniLM-L6-v2",
    description: "sentence similarity model on Hugging Face.",
    category: "sentence similarity",
    tags: ["sentence-transformers", "pytorch", "onnx", "embeddings"],
  };

  assert.equal(exploreSearch.matchesExploreSearch?.(modelEntry, "onnx"), true);
  assert.equal(exploreSearch.matchesExploreSearch?.(modelEntry, "sentence similarity"), true);
});

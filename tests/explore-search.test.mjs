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

test("Explore search matches visitor categories, synonyms and topics", () => {
  const entry = {
    title: "Voice Desk",
    description: "A meeting assistant.",
    category: "Video & audio",
    categories: ["video-audio"],
    tool: {
      categories: ["Speech & audio"],
      signals: { topics: ["transcription", "diarization"] },
    },
  };

  assert.equal(exploreSearch.matchesExploreSearch?.(entry, "diarization"), true);
  assert.equal(exploreSearch.matchesExploreSearch?.(entry, "video & audio"), true);
  assert.equal(exploreSearch.matchesExploreSearch?.(entry, "voice"), true);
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

test("Explore search uses tokenized AND matching across hyphens and prefixes", () => {
  const entry = {
    title: "Voice Desk",
    description: "Meeting assistant for local transcription.",
    category: "AI app",
    tool: { categories: ["Speech & audio"], signals: { topics: ["diarization", "transcription"] } },
  };

  assert.equal(exploreSearch.matchesExploreSearch?.(entry, "local diarization"), true);
  assert.equal(exploreSearch.matchesExploreSearch?.(entry, "local unknown-topic"), false);
  assert.equal(exploreSearch.matchesExploreSearch?.(entry, "transcri"), true);
  assert.equal(exploreSearch.matchesExploreSearch?.(entry, "text-to-image"), false);
  assert.equal(exploreSearch.matchesExploreSearch?.(entry, "   "), true);

  const imageEntry = {
    title: "Canvas",
    description: "A text-to-image generator.",
    category: "Generative media",
  };
  assert.equal(exploreSearch.matchesExploreSearch?.(imageEntry, "text to image"), true);
  assert.equal(exploreSearch.matchesExploreSearch?.(imageEntry, "text-to-image"), true);
});

test("Explore search ranks title matches ahead of description matches", () => {
  const titleMatch = {
    title: "Agent toolkit",
    description: "General utilities.",
    category: "AI app",
  };
  const descriptionMatch = {
    title: "General utilities",
    description: "An agent toolkit for teams.",
    category: "AI app",
  };

  const ranked = exploreSearch.sortExploreEntriesByRelevance?.(
    [descriptionMatch, titleMatch],
    "agent",
  );
  assert.deepEqual(ranked, [titleMatch, descriptionMatch]);
  assert.deepEqual(
    exploreSearch.sortExploreEntriesByRelevance?.([descriptionMatch, titleMatch], ""),
    [descriptionMatch, titleMatch],
  );
});

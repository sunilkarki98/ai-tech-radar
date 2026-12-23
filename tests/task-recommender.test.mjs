import assert from "node:assert/strict";
import test from "node:test";
import {
  TASK_GUIDES,
  getTaskGuide,
  matchScore,
  recommendStep,
  recommendTask,
  whyLine,
} from "../lib/task-recommender.ts";
import { ANALYTICS_EVENTS } from "../lib/analytics.ts";

function entity(overrides = {}) {
  return {
    slug: "tool",
    title: "Video Editor Pro",
    description: "Edit video and make shorts with captions",
    kinds: ["apps"],
    category: "Generative media",
    costTier: "paid",
    costLabel: "Paid",
    licenseStatus: "unknown",
    tasks: ["video-production"],
    capabilities: [],
    tags: [],
    likes: 100,
    ...overrides,
  };
}

test("six task guides exist with 4-6 steps each", () => {
  assert.equal(TASK_GUIDES.length, 6);
  for (const guide of TASK_GUIDES) {
    assert.ok(guide.steps.length >= 4 && guide.steps.length <= 6, guide.id);
    assert.equal(getTaskGuide(guide.id)?.id, guide.id);
  }
  assert.equal(getTaskGuide("nope"), null);
});

test("matching requires keyword evidence, not taxonomy alone", () => {
  const step = getTaskGuide("content-creation").steps[0];
  assert.ok(matchScore(entity(), step) > 0);
  const irrelevant = entity({
    slug: "agent",
    title: "Agent Framework",
    description: "Orchestrate multi-step agents",
    tasks: ["video-production"],
  });
  assert.equal(matchScore(irrelevant, step), -1);
});

test("leaderboards and jailbreak listings are excluded", () => {
  const step = getTaskGuide("content-creation").steps[0];
  assert.equal(matchScore(entity({ title: "Video Leaderboard" }), step), -1);
  assert.equal(matchScore(entity({ title: "Jailbreak video prompts" }), step), -1);
});

test("model-only entities only match steps that allow models", () => {
  const coding = getTaskGuide("coding").steps[0];
  const model = entity({
    slug: "m",
    title: "Coder Model",
    description: "coding model weights",
    kinds: ["models"],
    tasks: ["app-dev"],
  });
  assert.equal(matchScore(model, coding), -1);
  const video = getTaskGuide("content-creation").steps[0];
  const videoModel = entity({
    slug: "vm",
    title: "VideoGen",
    description: "text-to-video model",
    kinds: ["models"],
    tasks: ["video-production"],
  });
  assert.ok(matchScore(videoModel, video) > 0);
});

test("labels dedupe the same tool and free comes first", () => {
  const step = getTaskGuide("content-creation").steps[0];
  const entities = [
    entity({ slug: "paid-top", title: "Video Editor Pro", likes: 5000 }),
    entity({
      slug: "free-one",
      title: "Open Video Editor",
      description: "free video editing for shorts",
      costTier: "open_source_free",
      costLabel: "Free · open source",
      licenseStatus: "open_source",
      kinds: ["repos"],
      stars: 2000,
    }),
    entity({
      slug: "oss-two",
      title: "ClipForge video",
      description: "open video clipping tool",
      costTier: "open_source_free",
      costLabel: "Free · open source",
      licenseStatus: "open_source",
      kinds: ["repos"],
      stars: 500,
    }),
  ];
  const result = recommendStep(entities, step);
  const slugs = result.picks.map((pick) => pick.entity.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.equal(result.picks[0].label, "Best free");
  assert.ok(result.picks.some((pick) => pick.label === "Best overall"));
});

test("duplicate titles collapse to one pick", () => {
  const step = getTaskGuide("content-creation").steps[0];
  const entities = [
    entity({ slug: "a", likes: 10 }),
    entity({ slug: "b", likes: 9999 }),
  ];
  const result = recommendStep(entities, step);
  assert.equal(result.matchCount, 1);
});

test("empty step returns no picks instead of junk", () => {
  const guide = getTaskGuide("marketing");
  const result = recommendTask([], guide);
  for (const step of result) {
    assert.equal(step.picks.length, 0);
    assert.equal(step.matchCount, 0);
  }
});

test("why line uses only observed signals", () => {
  assert.match(whyLine(entity({ stars: 12345, likes: undefined })), /12\.3K GitHub stars/);
  assert.equal(
    whyLine(entity({ stars: undefined, likes: undefined, downloads: undefined })),
    "Tracked daily on the radar",
  );
});

test("analytics allowlist includes task events", () => {
  assert.ok(ANALYTICS_EVENTS.includes("task_view"));
  assert.ok(ANALYTICS_EVENTS.includes("task_pick_click"));
});

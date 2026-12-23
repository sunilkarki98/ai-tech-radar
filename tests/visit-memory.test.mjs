import assert from "node:assert/strict";
import test from "node:test";

import {
  EMPTY_VISIT_MEMORY,
  MAX_SEEN_SLUGS,
  computeSignalDelta,
  countSinceLastVisit,
  formatWelcomeBackLine,
  isReviewed,
  markReviewed,
  markSeen,
  parseVisitMemory,
  recordVisit,
  selectSinceLastVisit,
  serializeVisitMemory,
} from "../lib/visit-memory.ts";
import { buildSinceCandidates, trimObservations } from "../lib/since-candidates.ts";
import { ANALYTICS_EVENTS, trackEvent } from "../lib/analytics.ts";

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.parse("2026-12-20T08:00:00.000Z");

test("first visit: not returning, no diff, visit recorded", () => {
  const recorded = recordVisit({ ...EMPTY_VISIT_MEMORY }, T0);
  assert.equal(recorded.isReturning, false);
  assert.equal(recorded.sinceMs, null);
  assert.equal(recorded.memory.lastVisitAt, new Date(T0).toISOString());
});

test("returning after >6h: diff from previous visit, times advance", () => {
  const first = recordVisit({ ...EMPTY_VISIT_MEMORY }, T0).memory;
  const second = recordVisit(first, T0 + 3 * DAY);
  assert.equal(second.isReturning, true);
  assert.equal(second.sinceMs, T0);
  assert.equal(second.memory.previousVisitAt, new Date(T0).toISOString());
  assert.equal(second.memory.lastVisitAt, new Date(T0 + 3 * DAY).toISOString());
});

test("reload inside 6h keeps the same diff (does not erase it)", () => {
  const first = recordVisit({ ...EMPTY_VISIT_MEMORY }, T0).memory;
  const returning = recordVisit(first, T0 + 3 * DAY);
  const reload = recordVisit(returning.memory, T0 + 3 * DAY + 60 * 60 * 1000);
  assert.equal(reload.isReturning, true);
  assert.equal(reload.sinceMs, T0);
  assert.equal(reload.memory.lastVisitAt, returning.memory.lastVisitAt);
});

test("corrupt storage resets safely; round-trip preserves fields", () => {
  assert.deepEqual(parseVisitMemory("not json"), EMPTY_VISIT_MEMORY);
  assert.deepEqual(parseVisitMemory(null), EMPTY_VISIT_MEMORY);
  assert.deepEqual(parseVisitMemory({ lastVisitAt: "junk", seenSlugs: [1, "a", "a"] }), {
    lastVisitAt: null,
    previousVisitAt: null,
    seenSlugs: ["a"],
    reviewedThroughMs: null,
  });
  const memory = markReviewed(markSeen({ ...EMPTY_VISIT_MEMORY }, ["x"]), T0);
  assert.deepEqual(parseVisitMemory(serializeVisitMemory(memory)), memory);
});

test("seen slugs are capped FIFO", () => {
  const slugs = Array.from({ length: MAX_SEEN_SLUGS + 10 }, (_, i) => `s${i}`);
  const memory = markSeen({ ...EMPTY_VISIT_MEMORY }, slugs);
  assert.equal(memory.seenSlugs.length, MAX_SEEN_SLUGS);
  assert.equal(memory.seenSlugs[0], "s10");
});

test("reviewed diff hides homepage line; newer diff shows again", () => {
  const memory = markReviewed({ ...EMPTY_VISIT_MEMORY }, T0);
  assert.equal(isReviewed(memory, T0), true);
  assert.equal(isReviewed(memory, T0 + DAY), false);
  assert.equal(isReviewed(memory, null), false);
});

const candidates = [
  { slug: "old", title: "Old", kind: "repos", category: "Dev", firstObserved: "2026-12-19", signal: 900, signalLabel: "stars" },
  { slug: "new-small", title: "Small", kind: "apps", category: "AI app", firstObserved: "2026-12-22", signal: 10, signalLabel: "likes" },
  { slug: "new-big", title: "Big", kind: "repos", category: "Dev", firstObserved: "2026-12-21", signal: 5000, signalLabel: "stars" },
];

test("selectSinceLastVisit: only after since, strongest first, seen marked", () => {
  const items = selectSinceLastVisit(candidates, T0, ["new-small"]);
  assert.deepEqual(items.map((i) => i.slug), ["new-big", "new-small"]);
  assert.equal(items[1].seen, true);
  assert.equal(items[0].seen, false);
  assert.deepEqual(selectSinceLastVisit(candidates, null, []), []);
  assert.equal(countSinceLastVisit(candidates, T0), 2);
  assert.equal(countSinceLastVisit(candidates, null), 0);
});

test("computeSignalDelta: baseline at/before since, null when flat/thin", () => {
  const obs = [
    { date: "2026-12-18", value: 100 },
    { date: "2026-12-20", value: 150 },
    { date: "2026-12-23", value: 400 },
  ];
  const delta = computeSignalDelta(obs, T0);
  assert.equal(delta.delta, 250);
  assert.equal(delta.baseline, 150);
  assert.equal(computeSignalDelta(obs.slice(0, 1), T0), null);
  assert.equal(
    computeSignalDelta(
      [
        { date: "2026-12-20", value: 100 },
        { date: "2026-12-23", value: 100 },
      ],
      T0,
    ),
    null,
  );
});

test("buildSinceCandidates matches trends to catalog, dedupes, windows", () => {
  const entities = [
    {
      slug: "owner--repo",
      title: "owner/repo",
      kinds: ["repos"],
      category: "Dev tools",
      sourceHref: "https://github.com/owner/repo",
    },
    {
      slug: "old-tool",
      title: "Old Tool",
      kinds: ["apps"],
      category: "AI app",
      sourceHref: "https://example.com/old",
    },
  ];
  const trends = {
    projects: [
      {
        title: "owner/repo",
        url: "https://github.com/owner/repo",
        first_observed: "2026-12-22",
        latest_observed: "2026-12-23",
        observations: [
          { date: "2026-12-22", stars: 100, forks: 1 },
          { date: "2026-12-23", stars: 350, forks: 2 },
        ],
        change_7d: null,
        change_30d: null,
      },
      {
        title: "not in catalog",
        url: "https://github.com/other/thing",
        first_observed: "2026-12-22",
        latest_observed: "2026-12-23",
        observations: [{ date: "2026-12-23", stars: 9, forks: 0 }],
        change_7d: null,
        change_30d: null,
      },
    ],
    app_trends: {
      apps: [
        {
          name: "Old Tool",
          url: "https://example.com/old",
          category: "AI app",
          description: "",
          icon_url: undefined,
          metric: "likes",
          source_types: [],
          first_observed: "2026-10-01",
          latest_observed: "2026-12-23",
          observations: [
            { date: "2026-12-20", likes: 5, points: null, stars: null },
            { date: "2026-12-23", likes: 25, points: null, stars: null },
          ],
          change_7d: null,
          change_30d: null,
        },
      ],
    },
  };
  const built = buildSinceCandidates(entities, trends, Date.parse("2026-12-23T08:00:00Z"));
  assert.deepEqual(built.newCandidates.map((c) => c.slug), ["owner--repo"]);
  assert.equal(built.newCandidates[0].signal, 350);
  // Saved signals include the old tool too (badges are not windowed).
  assert.deepEqual(
    built.savedSignals.map((s) => s.slug).sort(),
    ["old-tool", "owner--repo"],
  );
});

test("trimObservations keeps first, latest, spaced points", () => {
  const obs = Array.from({ length: 10 }, (_, i) => ({
    date: `2026-12-${String(10 + i).padStart(2, "0")}`,
    value: i * 10,
  }));
  const trimmed = trimObservations(obs);
  assert.equal(trimmed[0].value, 0);
  assert.equal(trimmed[trimmed.length - 1].value, 90);
  assert.ok(trimmed.length < obs.length);
});

test("analytics allowlist includes retention events", () => {
  for (const name of ["since_last_visit_view", "since_last_visit_click", "toolkit_change_click"]) {
    assert.ok(ANALYTICS_EVENTS.includes(name), name);
    const calls = [];
    assert.equal(trackEvent(name, { surface: "home" }, (...args) => calls.push(args)), true);
    assert.equal(calls[0][1], name);
  }
});

test("welcome-back line copy: both parts, singular/plural, single part, empty", () => {
  assert.equal(formatWelcomeBackLine(5, 1), "Welcome back — 5 new tools · 1 Toolkit update");
  assert.equal(formatWelcomeBackLine(1, 3), "Welcome back — 1 new tool · 3 Toolkit updates");
  assert.equal(formatWelcomeBackLine(5, 0), "Welcome back — 5 new tools");
  assert.equal(formatWelcomeBackLine(0, 1), "Welcome back — 1 Toolkit update");
  assert.equal(formatWelcomeBackLine(0, 0), "");
});

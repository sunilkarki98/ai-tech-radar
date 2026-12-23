import assert from "node:assert/strict";
import test from "node:test";

import {
  ANALYTICS_EVENTS,
  outboundDestinationType,
  sanitizeAnalyticsParams,
  trackEvent,
} from "../lib/analytics.ts";

test("trackEvent no-ops without gtag (server / GA not configured)", () => {
  assert.equal(trackEvent("search", { search_term: "tts" }, undefined), false);
  // No injected gtag and no window in Node: also a safe no-op.
  assert.equal(trackEvent("search", { search_term: "tts" }), false);
});

test("trackEvent dispatches allowlisted events to gtag", () => {
  const calls = [];
  const gtag = (...args) => calls.push(args);
  assert.equal(trackEvent("watchlist_save", { slug: "owner--repo", item_type: "repo" }, gtag), true);
  assert.deepEqual(calls, [["event", "watchlist_save", { slug: "owner--repo", item_type: "repo" }]]);
});

test("trackEvent drops unknown event names", () => {
  const calls = [];
  assert.equal(trackEvent("made_up_event", {}, (...args) => calls.push(args)), false);
  assert.equal(calls.length, 0);
  assert.ok(ANALYTICS_EVENTS.includes("search"));
});

test("trackEvent survives a throwing gtag", () => {
  assert.equal(trackEvent("share", { surface: "explore" }, () => { throw new Error("blocked"); }), false);
});

test("sanitizeAnalyticsParams truncates, trims and drops junk", () => {
  const clean = sanitizeAnalyticsParams({
    search_term: `  ${"x".repeat(150)}  `,
    result_count: 42,
    ratio: Number.NaN,
    enabled: true,
    missing: undefined,
    nothing: null,
    empty: "   ",
    "Bad Key": "nope",
    nested: { a: 1 },
  });
  assert.equal(clean.search_term.length, 100);
  assert.equal(clean.result_count, 42);
  assert.equal(clean.enabled, true);
  assert.deepEqual(Object.keys(clean).sort(), ["enabled", "result_count", "search_term"]);
});

test("outboundDestinationType classifies without leaking the URL", () => {
  assert.equal(outboundDestinationType("https://github.com/owner/repo?tab=readme"), "github");
  assert.equal(outboundDestinationType("https://huggingface.co/spaces/a/b"), "huggingface");
  assert.equal(outboundDestinationType("https://demo.hf.space/"), "hf_space");
  assert.equal(outboundDestinationType("https://example.com/pricing"), "website");
  assert.equal(outboundDestinationType("not a url"), "website");
});

import assert from "node:assert/strict";
import test from "node:test";

const originModule = await import("../lib/request-origin.ts").catch(() => null);

function isAllowed(headers, url = "https://radar.example/api/watchlist/check") {
  assert.ok(originModule, "request-origin helper should exist");
  return originModule.isAllowedOrigin(new Request(url, { method: "POST", headers }));
}

test("rejects watchlist requests without Origin or Referer", () => {
  assert.equal(isAllowed({}), false);
});

test("accepts an Origin matching the request scheme, host, and port", () => {
  assert.equal(isAllowed({ origin: "https://radar.example" }), true);
  assert.equal(isAllowed(
    { origin: "http://localhost:3000" },
    "http://localhost:3000/api/watchlist/check",
  ), true);
});

test("rejects cross-origin and malformed Origin headers", () => {
  assert.equal(isAllowed({ origin: "https://attacker.example" }), false);
  assert.equal(isAllowed({ origin: "https://radar.example.evil.test" }), false);
  assert.equal(isAllowed({ origin: "http://radar.example" }), false);
  assert.equal(isAllowed({ origin: "not a URL" }), false);
});

test("uses Referer only when Origin is absent", () => {
  assert.equal(isAllowed({ referer: "https://radar.example/watchlist?tab=saved" }), true);
  assert.equal(isAllowed({ referer: "https://attacker.example/watchlist" }), false);
  assert.equal(isAllowed({
    origin: "https://attacker.example",
    referer: "https://radar.example/watchlist",
  }), false);
});

test("rejects cross-site and same-site fetch metadata even with a matching Origin", () => {
  for (const secFetchSite of ["cross-site", "same-site", "CROSS-SITE"]) {
    assert.equal(isAllowed({
      origin: "https://radar.example",
      "sec-fetch-site": secFetchSite,
    }), false);
  }
  assert.equal(isAllowed({
    origin: "https://radar.example",
    "sec-fetch-site": "same-origin",
  }), true);
});

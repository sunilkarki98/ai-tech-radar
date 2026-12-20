import assert from "node:assert/strict";
import test from "node:test";

const requestModule = await import("../lib/watchlist-request.ts").catch(() => null);

test("parseWatchlistRequestBody rejects oversized batches instead of silently truncating", () => {
  assert.ok(requestModule, "watchlist-request helper should exist");
  const targets = Array.from({ length: requestModule.MAX_BATCH_TARGETS + 1 }, (_, i) => `owner/repo-${i}`);
  const result = requestModule.parseWatchlistRequestBody({ targets });
  assert.deepEqual(result.targets, []);
  assert.match(result.error, /at most/i);
});

test("parseWatchlistRequestBody rejects overly long target strings and deduplicates", () => {
  assert.ok(requestModule, "watchlist-request helper should exist");
  const tooLong = requestModule.parseWatchlistRequestBody({
    target: `https://example.com/${"a".repeat(requestModule.MAX_WATCHLIST_TARGET_LENGTH)}`,
  });
  assert.deepEqual(tooLong.targets, []);
  assert.match(tooLong.error, /characters/i);

  const ok = requestModule.parseWatchlistRequestBody({
    target: " owner/repo ",
    targets: ["owner/repo", "https://example.com/app", "", 42],
  });
  assert.equal(ok.error, undefined);
  assert.deepEqual(ok.targets, ["owner/repo", "https://example.com/app"]);
});

test("readBoundedRequestBody rejects bodies over the byte limit from header or stream", async () => {
  assert.ok(requestModule, "watchlist-request helper should exist");
  const limit = requestModule.MAX_WATCHLIST_BODY_BYTES;

  const declared = new Request("https://radar.example/api/watchlist/check", {
    method: "POST",
    headers: { "content-length": String(limit + 1) },
    body: "{}",
  });
  await assert.rejects(
    () => requestModule.readBoundedRequestBody(declared),
    (error) => error instanceof requestModule.RequestBodyTooLargeError,
  );

  const streamed = new Request("https://radar.example/api/watchlist/check", {
    method: "POST",
    body: "x".repeat(limit + 1),
  });
  await assert.rejects(
    () => requestModule.readBoundedRequestBody(streamed),
    (error) => error instanceof requestModule.RequestBodyTooLargeError,
  );

  const small = new Request("https://radar.example/api/watchlist/check", {
    method: "POST",
    body: "{\"target\":\"owner/repo\"}",
  });
  assert.equal(await requestModule.readBoundedRequestBody(small), "{\"target\":\"owner/repo\"}");
});

test("getWatchlistClientKey does not trust spoofable generic forwarding headers", () => {
  assert.ok(requestModule, "watchlist-request helper should exist");
  const spoofed = new Headers({
    "x-forwarded-for": "203.0.113.10",
    "x-real-ip": "203.0.113.11",
  });
  assert.equal(requestModule.getWatchlistClientKey(spoofed, {}), "unknown");

  const vercelTrusted = new Headers({
    "x-vercel-forwarded-for": "198.51.100.5, 10.0.0.1",
    "x-forwarded-for": "203.0.113.10",
  });
  assert.equal(
    requestModule.getWatchlistClientKey(vercelTrusted, { VERCEL: "1" }),
    "198.51.100.5",
  );

  const invalidPlatformHeader = new Headers({
    "x-vercel-forwarded-for": "not-an-ip",
    "x-real-ip": "203.0.113.11",
  });
  assert.equal(
    requestModule.getWatchlistClientKey(invalidPlatformHeader, { VERCEL: "1" }),
    "unknown",
  );

  const cloudflareTrusted = new Headers({
    "cf-connecting-ip": "198.51.100.9",
  });
  assert.equal(
    requestModule.getWatchlistClientKey(cloudflareTrusted, { CF_PAGES: "1" }),
    "198.51.100.9",
  );
});

test("rateLimitMaxFromEnv applies the default and honors configured limits", () => {
  assert.ok(requestModule, "watchlist-request helper should exist");
  assert.equal(requestModule.rateLimitMaxFromEnv({}), 30);
  assert.equal(requestModule.rateLimitMaxFromEnv({ WATCHLIST_RATE_LIMIT_MAX: "" }), 30);
  assert.equal(requestModule.rateLimitMaxFromEnv({ WATCHLIST_RATE_LIMIT_MAX: "10" }), 10);
  assert.equal(requestModule.rateLimitMaxFromEnv({ WATCHLIST_RATE_LIMIT_MAX: "0" }), 30);
  assert.equal(requestModule.rateLimitMaxFromEnv({ WATCHLIST_RATE_LIMIT_MAX: "-3" }), 30);
  assert.equal(requestModule.rateLimitMaxFromEnv({ WATCHLIST_RATE_LIMIT_MAX: "abc" }), 30);
  assert.equal(requestModule.rateLimitMaxFromEnv({ WATCHLIST_RATE_LIMIT_MAX: "99999" }), 600);
});

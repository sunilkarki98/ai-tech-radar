import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_JSON_BYTES,
  readBoundedJson,
  readBoundedText,
  safeFetch,
} from "../lib/watchlist-fetch.server.ts";

const PINNED = { address: "93.184.216.34", family: 4 };

/**
 * Build safeFetch deps whose transport replays a scripted list of responses
 * and records every hop for assertions.
 */
function scriptedDeps(steps, overrides = {}) {
  const calls = [];
  let index = 0;
  return {
    calls,
    deps: {
      isSafeUrl: overrides.isSafeUrl ?? ((url) => !url.includes("internal.example")),
      resolveAddress: overrides.resolveAddress ?? (async () => PINNED),
      requestImpl: async (url, address, init) => {
        calls.push({ url: url.toString(), address, init });
        const step = steps[Math.min(index, steps.length - 1)];
        index += 1;
        if (typeof step === "function") return step(url);
        return step;
      },
      ...overrides.extra,
    },
  };
}

function redirect(location, status = 302) {
  return new Response(null, { status, headers: { location } });
}

function ok(body = "ok") {
  return new Response(body, { status: 200 });
}

test("returns a direct200 response without following anything", async () => {
  const { calls, deps } = scriptedDeps([ok()]);
  const response = await safeFetch("https://example.test/path", {}, deps);
  assert.equal(response.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://example.test/path");
  assert.deepEqual(calls[0].address, PINNED);
});

test("follows redirects to the resolved destination", async () => {
  const { calls, deps } = scriptedDeps([redirect("https://other.example/next"), ok("done")]);
  const response = await safeFetch("https://example.test/start", {}, deps);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "done");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, "https://other.example/next");
});

test("rejects an initial URL that fails the safety check", async () => {
  const { deps } = scriptedDeps([ok()]);
  await assert.rejects(
    () => safeFetch("http://internal.example/secrets", {}, deps),
    /Blocked unsafe or private URL target/,
  );
});

test("rejects redirects to unsafe targets", async () => {
  const { deps } = scriptedDeps([redirect("http://internal.example/steal"), ok()]);
  await assert.rejects(
    () => safeFetch("https://example.test/start", {}, deps),
    /Redirect target is not a public HTTP\(S\) host/,
  );
});

test("rejects HTTPS-to-HTTP downgrade redirects", async () => {
  const { deps } = scriptedDeps([redirect("http://example.test/down"), ok()]);
  await assert.rejects(
    () => safeFetch("https://example.test/start", {}, deps),
    /Blocked insecure HTTP downgrade redirect/,
  );
});

test("drops credential headers on cross-origin redirects", async () => {
  const { calls, deps } = scriptedDeps([redirect("https://other.example/next"), ok()]);
  await safeFetch(
    "https://example.test/start",
    { headers: { Authorization: "Bearer secret", "X-Keep": "1" } },
    deps,
  );

  const firstHeaders = new Headers(calls[0].init.headers);
  const secondHeaders = new Headers(calls[1].init.headers);
  assert.equal(firstHeaders.get("authorization"), "Bearer secret");
  assert.equal(secondHeaders.get("authorization"), null);
  assert.equal(secondHeaders.get("x-keep"), "1");
});

test("keeps credential headers on same-origin redirects", async () => {
  const { calls, deps } = scriptedDeps([redirect("/next"), ok()]);
  await safeFetch(
    "https://example.test/start",
    { headers: { Authorization: "Bearer secret" } },
    deps,
  );

  assert.equal(calls.length, 2);
  assert.equal(new Headers(calls[1].init.headers).get("authorization"), "Bearer secret");
});

test("returns the redirect response itself when no Location header is present", async () => {
  const { deps } = scriptedDeps([new Response(null, { status: 302 })]);
  const response = await safeFetch("https://example.test/start", {}, deps);
  assert.equal(response.status, 302);
});

test("fails after exceeding the redirect hop budget", async () => {
  const { calls, deps } = scriptedDeps([redirect("https://example.test/loop")]);
  await assert.rejects(
    () => safeFetch("https://example.test/start", {}, deps),
    /Too many redirects/,
  );
  assert.equal(calls.length, 3);
});

test("readBoundedText truncates oversized bodies at the limit", async () => {
  const response = new Response("0123456789ABCDEF");
  const text = await readBoundedText(response, 10);
  assert.equal(text, "0123456789");
});

test("readBoundedText keeps bodies within the limit intact", async () => {
  const response = new Response("<title>hello</title>");
  const text = await readBoundedText(response, 1024);
  assert.equal(text, "<title>hello</title>");
});

test("readBoundedJson parses valid JSON within the limit", async () => {
  const response = new Response(JSON.stringify({ ok: true }));
  const payload = await readBoundedJson(response);
  assert.deepEqual(payload, { ok: true });
});

test("readBoundedJson rejects oversized bodies with a clear error", async () => {
  const oversized = JSON.stringify({ blob: "x".repeat(MAX_JSON_BYTES) }).slice(
    0,
    MAX_JSON_BYTES + 100,
  );
  const response = new Response(oversized);
  await assert.rejects(() => readBoundedJson(response), /exceeded the \d+ byte limit/);
});

test("readBoundedJson reports invalid JSON instead of a raw parser error", async () => {
  const response = new Response('{"truncated":');
  await assert.rejects(
    () => readBoundedJson(response),
    /Watchlist check received an invalid JSON response/,
  );
});

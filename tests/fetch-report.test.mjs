import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { after, beforeEach, test } from "node:test";
import { fetchReportWithFallback } from "../lib/fetch-report.ts";

const FIXTURE_DIR = path.join("tests", ".tmp-fetch-report");
const LOCAL_PATH = path.join(FIXTURE_DIR, "local.json");
const originalFetch = globalThis.fetch;

const REMOTE_NEWER = {
  items: ["remote"],
  collected_at: "2026-12-20T00:00:00.000Z",
};
const LOCAL_NEWER = {
  items: ["local"],
  collected_at: "2026-12-21T00:00:00.000Z",
};

function validate(report) {
  if (!report || typeof report !== "object" || !Array.isArray(report.items)) {
    throw new Error("Radar report has an unexpected shape.");
  }
  return report;
}

function options(overrides = {}) {
  return {
    remoteUrl: "https://example.test/latest.json",
    localPath: LOCAL_PATH,
    validate,
    isEmpty: (report) => report.items.length === 0,
    isLocalNewer: (localTs, remoteTs) => Date.parse(localTs) > Date.parse(remoteTs),
    getTimestamp: (report) => report.collected_at,
    revalidate: 300,
    timeoutMs: 5000,
    context: "radar report",
    ...overrides,
  };
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function writeLocalReport(payload) {
  await fs.mkdir(FIXTURE_DIR, { recursive: true });
  await fs.writeFile(LOCAL_PATH, JSON.stringify(payload), "utf8");
}

beforeEach(() => {
  globalThis.fetch = originalFetch;
});

after(async () => {
  globalThis.fetch = originalFetch;
  await fs.rm(FIXTURE_DIR, { recursive: true, force: true });
});

test("returns the remote report when it is newer than the bundled copy", async () => {
  await writeLocalReport({ items: ["local"], collected_at: "2026-12-18T00:00:00.000Z" });
  globalThis.fetch = async () => jsonResponse(REMOTE_NEWER);

  const report = await fetchReportWithFallback(options());
  assert.deepEqual(report.items, ["remote"]);
});

test("returns the bundled local report when the remote fetch fails", async () => {
  await writeLocalReport(LOCAL_NEWER);
  globalThis.fetch = async () => {
    throw new Error("network down");
  };

  const report = await fetchReportWithFallback(options());
  assert.deepEqual(report.items, ["local"]);
});

test("returns the bundled local report when the remote responds with an error status", async () => {
  await writeLocalReport(LOCAL_NEWER);
  globalThis.fetch = async () => jsonResponse({ error: "boom" }, 500);

  const report = await fetchReportWithFallback(options());
  assert.deepEqual(report.items, ["local"]);
});

test("returns the bundled local report when the remote payload fails validation", async () => {
  await writeLocalReport(LOCAL_NEWER);
  globalThis.fetch = async () => jsonResponse({ not: "a report" });

  const report = await fetchReportWithFallback(options());
  assert.deepEqual(report.items, ["local"]);
});

test("prefers the local report when it is newer than the remote", async () => {
  await writeLocalReport(LOCAL_NEWER);
  globalThis.fetch = async () => jsonResponse(REMOTE_NEWER);

  const report = await fetchReportWithFallback(
    options({
      // Local timestamp is later than the remote one.
      getTimestamp: (r) => r.collected_at,
    }),
  );
  assert.deepEqual(report.items, ["local"]);
});

test("falls back to the bundled copy when the remote report is empty", async () => {
  await writeLocalReport(LOCAL_NEWER);
  globalThis.fetch = async () => jsonResponse({ items: [], collected_at: REMOTE_NEWER.collected_at });

  const report = await fetchReportWithFallback(options());
  assert.deepEqual(report.items, ["local"]);
});

test("returns null when the remote fails and no bundled report exists", async () => {
  await fs.mkdir(FIXTURE_DIR, { recursive: true });
  await fs.rm(LOCAL_PATH, { force: true });
  globalThis.fetch = async () => {
    throw new Error("network down");
  };

  const report = await fetchReportWithFallback(options());
  assert.equal(report, null);
});

test("merges fetchInit headers over the Accept default and keeps the timeout signal", async () => {
  await writeLocalReport(LOCAL_NEWER);
  let capturedInit = null;
  globalThis.fetch = async (_url, init) => {
    capturedInit = init;
    return jsonResponse(REMOTE_NEWER);
  };

  const customSignal = AbortSignal.timeout(1234);
  await fetchReportWithFallback(
    options({
      fetchInit: { headers: { "X-Custom": "yes" }, signal: customSignal },
    }),
  );

  assert.ok(capturedInit);
  assert.equal(capturedInit.headers.Accept, "application/json");
  assert.equal(capturedInit.headers["X-Custom"], "yes");
  assert.equal(capturedInit.signal, customSignal);
  assert.deepEqual(capturedInit.next, { revalidate: 300 });
});

test("lets fetchInit.next override the default revalidate window", async () => {
  await writeLocalReport(LOCAL_NEWER);
  let capturedInit = null;
  globalThis.fetch = async (_url, init) => {
    capturedInit = init;
    return jsonResponse(REMOTE_NEWER);
  };

  await fetchReportWithFallback(options({ fetchInit: { next: { revalidate: 42 } } }));
  assert.deepEqual(capturedInit.next, { revalidate: 42 });
});

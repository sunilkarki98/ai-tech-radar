import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { afterEach, test } from "node:test";
import { getRadarReport, sanitizeRadarReport, sanitizeTrendsReport, slimRadarReportForClient } from "../lib/radar.ts";
import { getToolsReport } from "../lib/tool-discovery.ts";

const localRadar = JSON.parse(await readFile(new URL("../reports/latest.json", import.meta.url), "utf8"));
const localTrends = JSON.parse(await readFile(new URL("../reports/trends.json", import.meta.url), "utf8"));
const localTools = JSON.parse(await readFile(new URL("../reports/tools.json", import.meta.url), "utf8"));
const originalFetch = globalThis.fetch;
// Trust Pack: reports are trust-sanitized at load, so bundled-data counts
// exclude any already-collected account-resale listings (e.g. lowb).
const cleanLocalRadar = sanitizeRadarReport(localRadar);
const cleanLocalTrends = sanitizeTrendsReport(
  localTrends,
  new Set(
    localRadar.items
      .filter((item) => !cleanLocalRadar.items.includes(item))
      .map((item) => new URL(item.url).hostname.replace(/^www\./, "") + new URL(item.url).pathname.replace(/\/+$/, "")),
  ),
);

function jsonResponse(body) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function serveReports({ radar = localRadar, trends = localTrends, tools = localTools } = {}) {
  globalThis.fetch = async (input) => {
    const pathname = new URL(String(input)).pathname;
    if (pathname.endsWith("/latest.json")) return jsonResponse(radar);
    if (pathname.endsWith("/trends.json")) return jsonResponse(trends);
    if (pathname.endsWith("/tools.json")) return jsonResponse(tools);
    return new Response("Not found", { status: 404 });
  };
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("uses the bundled radar report when the remote report is empty", async () => {
  serveReports({ radar: { ...localRadar, date: "2099-12-31", items: [] } });

  const report = await getRadarReport();

  assert.equal(report?.items.length, cleanLocalRadar.items.length);
  assert.equal(report?.items[0]?.title, localRadar.items[0]?.title);
});

test("uses the bundled tools report when the newer remote report is empty", async () => {
  serveReports({
    tools: { ...localTools, generated_at: "2099-12-31T00:00:00.000Z", total: 0, items: [] },
  });

  const report = await getToolsReport();

  assert.equal(report?.items.length, localTools.items.length);
  assert.equal(report?.items[0]?.name, localTools.items[0]?.name);
});

test("keeps a non-empty remote radar report over the bundled report", async () => {
  const remote = { ...localRadar, date: "2099-12-31", items: [localRadar.items[0]] };
  serveReports({ radar: remote });

  const report = await getRadarReport();

  assert.equal(report?.items.length, 1);
  assert.equal(report?.date, "2099-12-31");
});

test("keeps a newer non-empty remote tools report over the bundled report", async () => {
  const remote = {
    ...localTools,
    generated_at: "2099-12-31T00:00:00.000Z",
    total: 1,
    items: [localTools.items[0]],
  };
  serveReports({ tools: remote });

  const report = await getToolsReport();

  assert.equal(report?.items.length, 1);
  assert.equal(report?.items[0]?.name, localTools.items[0]?.name);
  assert.equal(report?.generated_at, "2099-12-31T00:00:00.000Z");
});

test("prefers newer bundled radar and trends reports over stale remote reports", async () => {
  serveReports({
    radar: { ...localRadar, collected_at: "2020-01-01T00:00:00.000Z", items: [localRadar.items[0]] },
    trends: { ...localTrends, generated_at: "2020-01-01T00:00:00.000Z", projects: [] },
  });

  const report = await getRadarReport();

  assert.equal(report?.items.length, cleanLocalRadar.items.length);
  assert.equal(report?.trends?.projects.length, cleanLocalTrends.projects.length);
});

test("slimRadarReportForClient strips heavy sections and optional trend tables", () => {
  const full = {
    ...localRadar,
    trends: localTrends,
  };
  const slim = slimRadarReportForClient(full);
  assert.equal(slim?.sections.length, 0);
  assert.equal(slim?.top_discoveries.length, 0);
  assert.equal(slim?.items.length, cleanLocalRadar.items.length);
  assert.equal(slim?.trends?.projects.length, cleanLocalTrends.projects.length);
  assert.equal(slim?.trends?.app_trends, undefined);
  assert.equal(slim?.trends?.model_trends, undefined);

  const fullTrends = slimRadarReportForClient(full, { includeFullTrends: true });
  assert.ok(fullTrends?.trends?.app_trends);
  assert.equal(fullTrends?.sections.length, 0);

  const exploreModels = slimRadarReportForClient(full, { includeExploreModels: true });
  assert.ok(exploreModels?.trends?.model_trends?.models.length);
  assert.deepEqual(exploreModels?.trends?.model_trends?.models[0]?.observations, []);
  assert.ok(exploreModels?.trends?.openrouter_trends);
  assert.equal(exploreModels?.trends?.app_trends, undefined);
});

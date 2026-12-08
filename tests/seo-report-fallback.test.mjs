import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { afterEach, test } from "node:test";
import { getRadarReport } from "../lib/radar.ts";
import { getToolsReport } from "../lib/tool-discovery.ts";

const localRadar = JSON.parse(await readFile(new URL("../reports/latest.json", import.meta.url), "utf8"));
const localTrends = JSON.parse(await readFile(new URL("../reports/trends.json", import.meta.url), "utf8"));
const localTools = JSON.parse(await readFile(new URL("../reports/tools.json", import.meta.url), "utf8"));
const originalFetch = globalThis.fetch;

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

  assert.equal(report?.items.length, localRadar.items.length);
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

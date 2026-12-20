import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  DEFAULT_RETENTION_DAYS,
  cutoffDate,
  pruneDatedFiles,
  pruneReports,
  retentionDaysFromEnv,
} from "../scripts/prune-reports.ts";

const NOW = new Date("2026-12-20T03:17:00.000Z");

async function makeReportsTree() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "prune-reports-"));
  const layout = {
    "snapshots/2026-06-01.json": "{}",
    "snapshots/2026-12-19.json": "{}",
    "model-snapshots/2026-06-01.json": "{}",
    "model-snapshots/2026-12-19.json": "{}",
    "tool-snapshots/2026-06-01.json": "{}",
    "2026-06-01.md": "# old report",
    "2026-12-19.md": "# recent report",
    "latest.json": "{}",
    "latest.md": "# latest",
    "latest-digest.md": "# digest",
    "trends.json": "{}",
    "tools.json": "{}",
    "news.json": "{}",
  };
  for (const [relative, content] of Object.entries(layout)) {
    const target = path.join(root, relative);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, "utf8");
  }
  return root;
}

async function listFiles(root) {
  const found = [];
  async function walk(directory) {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(full);
      else found.push(path.relative(root, full));
    }
  }
  await walk(root);
  return found.sort();
}

test("retentionDaysFromEnv honors valid values and falls back safely", () => {
  assert.equal(retentionDaysFromEnv({}), DEFAULT_RETENTION_DAYS);
  assert.equal(retentionDaysFromEnv({ RADAR_REPORT_RETENTION_DAYS: "" }), DEFAULT_RETENTION_DAYS);
  assert.equal(retentionDaysFromEnv({ RADAR_REPORT_RETENTION_DAYS: "0" }), 0);
  assert.equal(retentionDaysFromEnv({ RADAR_REPORT_RETENTION_DAYS: "30" }), 30);
  assert.equal(retentionDaysFromEnv({ RADAR_REPORT_RETENTION_DAYS: "30.9" }), 30);
  assert.equal(retentionDaysFromEnv({ RADAR_REPORT_RETENTION_DAYS: "-5" }), DEFAULT_RETENTION_DAYS);
  assert.equal(retentionDaysFromEnv({ RADAR_REPORT_RETENTION_DAYS: "soon" }), DEFAULT_RETENTION_DAYS);
});

test("cutoffDate keeps everything when retention is0", () => {
  assert.equal(cutoffDate(NOW, 0), null);
});

test("cutoffDate subtracts whole UTC days", () => {
  assert.equal(cutoffDate(NOW, 90), "2026-09-21");
  assert.equal(cutoffDate(NOW, 1), "2026-12-19");
});

test("pruneDatedFiles removes only dated files older than the cutoff", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "prune-dated-"));
  try {
    for (const name of ["2026-01-01.json", "2026-12-19.json", "latest.json", "notes.md"]) {
      await fs.writeFile(path.join(root, name), "{}", "utf8");
    }
    const removed = await pruneDatedFiles(root, "2026-09-21");
    assert.deepEqual(removed.map((file) => path.basename(file)), ["2026-01-01.json"]);
    const remaining = (await fs.readdir(root)).sort();
    assert.deepEqual(remaining, ["2026-12-19.json", "latest.json", "notes.md"]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("pruneReports enforces retention across snapshots and archives", async () => {
  const root = await makeReportsTree();
  try {
    const removed = await pruneReports(root, 90, NOW);
    assert.deepEqual(
      removed.map((file) => path.relative(root, file)).sort(),
      [
        path.join("model-snapshots", "2026-06-01.json"),
        path.join("snapshots", "2026-06-01.json"),
        path.join("tool-snapshots", "2026-06-01.json"),
        "2026-06-01.md",
      ].sort(),
    );
    const remaining = await listFiles(root);
    assert.deepEqual(remaining, [
      "2026-12-19.md",
      "latest-digest.md",
      "latest.json",
      "latest.md",
      "model-snapshots/2026-12-19.json",
      "news.json",
      "snapshots/2026-12-19.json",
      "tools.json",
      "trends.json",
    ].sort());
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("pruneReports keeps everything when retention is0", async () => {
  const root = await makeReportsTree();
  try {
    const removed = await pruneReports(root, 0, NOW);
    assert.deepEqual(removed, []);
    const remaining = await listFiles(root);
    assert.equal(remaining.includes(path.join("snapshots", "2026-06-01.json")), true);
    assert.equal(remaining.includes("2026-06-01.md"), true);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

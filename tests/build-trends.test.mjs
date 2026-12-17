import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildAppTrends,
  buildDemoTrends,
  buildModelTrends,
  buildTrends,
  canonicalGithubUrl,
  compareWindow,
  pruneExpiredSnapshots,
  writeTrends,
} from "../scripts/build-trends.ts";

async function writeSnapshot(directory, date, items) {
  await fs.writeFile(
    path.join(directory, `${date}.json`),
    JSON.stringify({ date, items }),
    "utf8",
  );
}

test("builds real 7d change and waits for 30d window", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "trends-test-"));
  try {
    await writeSnapshot(tmpDir, "2026-11-24", [
      { title: "Owner/Project", url: "https://github.com/Owner/Project", stars: 100, forks: 10 },
    ]);
    await writeSnapshot(tmpDir, "2026-12-01", [
      { title: "owner/project", url: "https://github.com/owner/project/", stars: 145, forks: 16 },
    ]);

    const report = await buildTrends(tmpDir, "2026-12-01T12:00:00+00:00");
    assert.equal(report.coverage.snapshot_days, 2);
    assert.equal(report.coverage.repositories_tracked, 1);
    const project = report.projects[0];
    assert.equal(project.change_7d?.stars?.delta, 45);
    assert.equal(project.change_7d?.forks?.delta, 6);
    assert.equal(project.change_7d?.from_date, "2026-11-24");
    assert.equal(project.change_30d, null);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("single snapshot does not fabricate a delta", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "trends-test-"));
  try {
    await writeSnapshot(tmpDir, "2026-12-01", [
      { title: "owner/project", url: "https://github.com/owner/project", stars: 145, forks: 16 },
    ]);
    const report = await buildTrends(tmpDir);
    const project = report.projects[0];
    assert.equal(project.observations.length, 1);
    assert.equal(project.change_7d, null);
    assert.equal(project.change_30d, null);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("compareWindow selects newest baseline at least N days old without interpolating", () => {
  const observations = [
    { date: "2026-11-20", stars: 10, forks: 1 },
    { date: "2026-11-22", stars: 15, forks: 2 },
    { date: "2026-12-01", stars: 25, forks: 4 },
  ];
  const change = compareWindow(observations, 7);
  assert.equal(change?.from_date, "2026-11-22");
  assert.equal(change?.elapsed_days, 9);
  assert.equal(change?.stars?.delta, 10);
});

test("excludes non-GitHub repository URLs and preserves negative deltas", async () => {
  assert.equal(canonicalGithubUrl("https://github.com/Owner/Repo.git/"), "https://github.com/owner/repo");
  assert.equal(canonicalGithubUrl("https://github.com/owner"), null);
  assert.equal(canonicalGithubUrl("https://example.com/owner/repo"), null);

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "trends-test-"));
  try {
    await writeSnapshot(tmpDir, "2026-12-01", [
      { title: "HN post", url: "https://news.ycombinator.com/item?id=1", points: 90 },
      { title: "HF space", url: "https://huggingface.co/spaces/owner/demo", likes: 80 },
      { title: "GitHub profile", url: "https://github.com/owner", stars: 300 },
    ]);
    const excluded = await buildTrends(tmpDir);
    assert.deepEqual(excluded.projects, []);

    await writeSnapshot(tmpDir, "2026-11-24", [
      { title: "owner/project", url: "https://github.com/owner/project", stars: 100, forks: null },
    ]);
    await writeSnapshot(tmpDir, "2026-12-01", [
      { title: "owner/project", url: "https://github.com/owner/project", stars: 90, forks: 14 },
    ]);
    const neg = await buildTrends(tmpDir);
    const change = neg.projects[0].change_7d;
    assert.equal(change?.stars?.delta, -10);
    assert.equal(change?.forks, null);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("writeTrends creates valid JSON output", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "trends-test-"));
  try {
    const snapshots = path.join(tmpDir, "snapshots");
    await fs.mkdir(snapshots, { recursive: true });
    await writeSnapshot(snapshots, "2026-12-01", []);
    const outputPath = path.join(tmpDir, "reports", "trends.json");
    await writeTrends(snapshots, outputPath, "2026-12-01T12:00:00+00:00");
    const parsed = JSON.parse(await fs.readFile(outputPath, "utf8"));
    assert.equal(parsed.coverage.snapshot_days, 1);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("buildDemoTrends tracks Hugging Face Space likes across daily tool snapshots", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "demo-trends-test-"));
  try {
    await fs.writeFile(
      path.join(tmpDir, "2026-11-24.json"),
      JSON.stringify({
        date: "2026-11-24",
        items: [
          {
            name: "MCP Studio",
            url: "https://huggingface.co/spaces/Sample/mcp-studio/",
            categories: ["Agent tools & integrations"],
            icon_url: "/app-icons/1234567890abcdef12345678.png",
            signals: { likes: 20 },
          },
          {
            name: "Show HN SaaS",
            url: "https://saas.example.com",
            categories: ["Model APIs & inference"],
            signals: { points: 50 },
          },
        ],
      }),
      "utf8",
    );
    await fs.writeFile(
      path.join(tmpDir, "2026-12-01.json"),
      JSON.stringify({
        date: "2026-12-01",
        items: [
          {
            name: "MCP Studio",
            url: "https://huggingface.co/spaces/sample/mcp-studio",
            categories: ["Agent tools & integrations"],
            signals: { likes: 38 },
          },
        ],
      }),
      "utf8",
    );

    const demoTrends = await buildDemoTrends(tmpDir);
    assert.equal(demoTrends.snapshot_days, 2);
    assert.equal(demoTrends.demos_tracked, 1);
    const demo = demoTrends.demos[0];
    assert.equal(demo.url, "https://huggingface.co/spaces/sample/mcp-studio");
    assert.equal(demo.icon_url, "/app-icons/1234567890abcdef12345678.png");
    assert.equal(demo.change_7d?.likes?.delta, 18);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("pruneExpiredSnapshots removes snapshots older than retention window while keeping recent and non-date files", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "radar-prune-"));
  try {
    await fs.writeFile(path.join(tmpDir, "2026-08-01.json"), "{}", "utf8");
    await fs.writeFile(path.join(tmpDir, "2026-11-29.json"), "{}", "utf8");
    await fs.writeFile(path.join(tmpDir, "2026-12-01.json"), "{}", "utf8");
    await fs.writeFile(path.join(tmpDir, "notes.json"), "{}", "utf8");

    const removed = await pruneExpiredSnapshots(tmpDir, 7);
    assert.deepEqual(removed, ["2026-08-01.json"]);
    const remaining = (await fs.readdir(tmpDir)).sort();
    assert.deepEqual(remaining, ["2026-11-29.json", "2026-12-01.json", "notes.json"]);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("buildAppTrends and buildModelTrends preserve managed icon URLs", async () => {
  const toolDir = await fs.mkdtemp(path.join(os.tmpdir(), "app-trends-test-"));
  const modelDir = await fs.mkdtemp(path.join(os.tmpdir(), "model-trends-test-"));
  try {
    await writeSnapshot(toolDir, "2026-12-01", [
      {
        name: "Audio Studio",
        url: "https://huggingface.co/spaces/owner/audio-studio",
        categories: ["Speech & audio"],
        discovery_sources: [{ type: "huggingface", url: "https://huggingface.co/spaces/owner/audio-studio" }],
        icon_url: "/app-icons/abcdef1234567890abcdef12.webp",
        signals: { likes: 10 },
      },
    ]);
    const appTrends = await buildAppTrends(toolDir);
    assert.equal(appTrends.apps[0].icon_url, "/app-icons/abcdef1234567890abcdef12.webp");

    await writeSnapshot(modelDir, "2026-12-01", [
      {
        id: "owner/model",
        url: "https://huggingface.co/owner/model",
        icon_url: "/app-icons/abcdef1234567890abcdef12.png",
        downloads: 100,
        downloadsAllTime: 1000,
        likes: 5,
        pipeline_tag: "text-generation",
        description: "Model",
        tags: [],
      },
    ]);
    const modelTrends = await buildModelTrends(modelDir);
    assert.equal(modelTrends.models[0].icon_url, "/app-icons/abcdef1234567890abcdef12.png");
  } finally {
    await fs.rm(toolDir, { recursive: true, force: true });
    await fs.rm(modelDir, { recursive: true, force: true });
  }
});

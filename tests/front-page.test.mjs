import assert from "node:assert/strict";
import test from "node:test";
import { selectFrontPageHighlights } from "../lib/front-page.ts";

test("selectFrontPageHighlights surfaces trending repos with velocity and top live apps", () => {
  const report = {
    date: "2026-12-02",
    collected_at: "2026-12-03T00:00:00Z",
    total: 2,
    score_max: 65,
    sources_unavailable: [],
    top_discoveries: [],
    sections: [],
    items: [
      {
        title: "fast/mcp-router",
        url: "https://github.com/fast/mcp-router",
        category: "Emerging AI projects (1–500 stars)",
        description: "Lightweight MCP router for coding agents.",
        score: 52,
        breakout_score: 78,
        stars: 240,
        language: "TypeScript",
      },
      {
        title: "mega/legacy-repo",
        url: "https://github.com/mega/legacy-repo",
        category: "Established AI projects",
        description: "Established framework.",
        score: 60,
        breakout_score: 48,
        stars: 200_000,
        language: "Python",
      },
    ],
    trends: {
      schema_version: 1,
      generated_at: "2026-12-03T00:00:00Z",
      coverage: {
        snapshot_days: 2,
        start_date: "2026-12-01",
        end_date: "2026-12-02",
        retention_days: 90,
        repositories_tracked: 2,
      },
      minimum_window_days: { "7d": 7, "30d": 30 },
      projects: [
        {
          title: "fast/mcp-router",
          url: "https://github.com/fast/mcp-router",
          first_observed: "2026-12-01",
          latest_observed: "2026-12-02",
          observations: [
            { date: "2026-12-01", stars: 120, forks: 10 },
            { date: "2026-12-02", stars: 240, forks: 24 },
          ],
          change_7d: null,
          change_30d: null,
        },
        {
          title: "mega/legacy-repo",
          url: "https://github.com/mega/legacy-repo",
          first_observed: "2026-12-01",
          latest_observed: "2026-12-02",
          observations: [
            { date: "2026-12-01", stars: 199_980, forks: 1000 },
            { date: "2026-12-02", stars: 200_000, forks: 1001 },
          ],
          change_7d: null,
          change_30d: null,
        },
      ],
    },
  };

  const toolsReport = {
    schema_version: 2,
    generated_at: "2026-12-03T00:00:00Z",
    total: 2,
    sources: [],
    sources_unavailable: [],
    verification_note: "",
    items: [
      {
        name: "MCP Router Cloud",
        description: "Hosted MCP routing web studio.",
        url: "https://router.example.com",
        categories: ["Agent tools & integrations"],
        discovery_sources: [{ type: "github", url: "https://github.com/fast/mcp-router" }],
        source_urls: ["https://github.com/fast/mcp-router"],
        signals: { stars: 240 },
        verification: { status: "verified", method: "public_product_page_http", verified_at: "2026-12-03T00:00:00Z" },
      },
      {
        name: "Voice Studio Space",
        description: "Interactive voice cloning HF Space.",
        url: "https://huggingface.co/spaces/demo/voice-studio",
        categories: ["Speech & audio"],
        discovery_sources: [{ type: "huggingface", url: "https://huggingface.co/spaces/demo/voice-studio" }],
        signals: { likes: 92 },
        verification: { status: "verified", method: "public_product_page_http", verified_at: "2026-12-03T00:00:00Z" },
      },
    ],
  };

  const result = selectFrontPageHighlights(report, toolsReport, 8);
  assert.equal(result.trendingRepos[0].title, "fast/mcp-router");
  assert.equal(result.trendingRepos[0].deltaStars, 120);
  assert.equal(result.trendingRepos[0].growthPercent, 100);
  assert.equal(result.trendingRepos[0].detailHref, "/tools/fast--mcp-router");

  assert.equal(result.trendingApps.length, 2);
  assert.equal(result.trendingApps[0].name, "MCP Router Cloud");
  assert.equal(result.trendingApps[0].deltaStars, 120);
  assert.equal(result.trendingApps[0].liveUrl, "https://router.example.com");
  assert.equal(result.trendingApps[0].surfaceLabel, "Open-Source App");
  assert.equal(result.trendingApps[1].surfaceLabel, "HF Space");
});

test("selectFrontPageHighlights degrades safely when reports are null", () => {
  const empty = selectFrontPageHighlights(null, null);
  assert.deepEqual(empty.trendingRepos, []);
  assert.deepEqual(empty.trendingApps, []);
  assert.equal(empty.totalRepos, 0);
  assert.equal(empty.totalApps, 0);
});

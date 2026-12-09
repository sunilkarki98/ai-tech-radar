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
  assert.equal(result.trendingRepos[0].url, "https://github.com/fast/mcp-router");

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

test("selectFrontPageHighlights excludes Established AI projects and >25k-star repos from trendingRepos and ranks breakouts by relative velocity", () => {
  const report = {
    date: "2026-12-02",
    collected_at: "2026-12-03T00:00:00Z",
    total: 4,
    score_max: 65,
    sources_unavailable: [],
    top_discoveries: [],
    sections: [],
    items: [
      {
        title: "mega/established-480k",
        url: "https://github.com/mega/established-480k",
        category: "Established AI projects",
        description: "Huge legacy repo.",
        score: 64,
        breakout_score: 64,
        stars: 487_000,
      },
      {
        title: "mega/large-50k",
        url: "https://github.com/mega/large-50k",
        category: "New AI projects",
        description: "Large high-star project above the 25k ceiling.",
        score: 62,
        breakout_score: 72,
        stars: 50_000,
      },
      {
        title: "large/slow-18k",
        url: "https://github.com/large/slow-18k",
        category: "New AI projects",
        description: "Steady mid-size repo with modest percent velocity.",
        score: 58,
        breakout_score: 66,
        stars: 18_400,
      },
      {
        title: "mid/breakout-1k",
        url: "https://github.com/mid/breakout-1k",
        category: "New AI projects",
        description: "Fast-growing small breakout repo.",
        score: 54,
        breakout_score: 76,
        stars: 1_300,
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
        repositories_tracked: 4,
      },
      minimum_window_days: { "7d": 7, "30d": 30 },
      projects: [
        {
          title: "mega/established-480k",
          url: "https://github.com/mega/established-480k",
          first_observed: "2026-12-01",
          latest_observed: "2026-12-02",
          observations: [
            { date: "2026-12-01", stars: 485_700, forks: 5000 },
            { date: "2026-12-02", stars: 487_000, forks: 5020 },
          ],
          change_7d: null,
          change_30d: null,
        },
        {
          title: "mega/large-50k",
          url: "https://github.com/mega/large-50k",
          first_observed: "2026-12-01",
          latest_observed: "2026-12-02",
          observations: [
            { date: "2026-12-01", stars: 49_100, forks: 800 },
            { date: "2026-12-02", stars: 50_000, forks: 820 },
          ],
          change_7d: null,
          change_30d: null,
        },
        {
          title: "large/slow-18k",
          url: "https://github.com/large/slow-18k",
          first_observed: "2026-12-01",
          latest_observed: "2026-12-02",
          observations: [
            { date: "2026-12-01", stars: 18_000, forks: 300 },
            { date: "2026-12-02", stars: 18_400, forks: 310 },
          ],
          change_7d: null,
          change_30d: null,
        },
        {
          title: "mid/breakout-1k",
          url: "https://github.com/mid/breakout-1k",
          first_observed: "2026-12-01",
          latest_observed: "2026-12-02",
          observations: [
            { date: "2026-12-01", stars: 1_000, forks: 50 },
            { date: "2026-12-02", stars: 1_300, forks: 65 },
          ],
          change_7d: null,
          change_30d: null,
        },
      ],
    },
  };

  const result = selectFrontPageHighlights(report, null, 8);
  assert.deepEqual(
    result.trendingRepos.map((repo) => repo.title),
    ["mid/breakout-1k", "large/slow-18k"],
  );
  assert.equal(result.trendingRepos[0].growthPercent, 30);
});

test("selectFrontPageHighlights prioritizes verified live SaaS and HF Spaces over mega-star legacy GitHub repos in trendingApps", () => {
  const report = {
    date: "2026-12-02",
    collected_at: "2026-12-03T00:00:00Z",
    total: 1,
    score_max: 65,
    sources_unavailable: [],
    top_discoveries: [],
    sections: [],
    items: [],
    trends: {
      schema_version: 1,
      generated_at: "2026-12-03T00:00:00Z",
      coverage: {
        snapshot_days: 2,
        start_date: "2026-12-01",
        end_date: "2026-12-02",
        retention_days: 90,
        repositories_tracked: 1,
      },
      minimum_window_days: { "7d": 7, "30d": 30 },
      projects: [
        {
          title: "n8n-io/n8n",
          url: "https://github.com/n8n-io/n8n",
          first_observed: "2026-12-01",
          latest_observed: "2026-12-02",
          observations: [
            { date: "2026-12-01", stars: 200_000, forks: 10000 },
            { date: "2026-12-02", stars: 200_300, forks: 10020 },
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
    total: 3,
    sources: [],
    sources_unavailable: [],
    verification_note: "",
    items: [
      {
        name: "n8n",
        description: "Open-source workflow automation.",
        url: "https://n8n.io",
        categories: ["Automation & integrations"],
        discovery_sources: [{ type: "github", url: "https://github.com/n8n-io/n8n" }],
        source_urls: ["https://github.com/n8n-io/n8n"],
        signals: { stars: 200_300 },
        verification: { status: "verified", method: "public_product_page_http", verified_at: "2026-12-03T00:00:00Z" },
      },
      {
        name: "Show HN Design Canvas",
        description: "Browser-based interactive UI builder powered by AI.",
        url: "https://canvas.example.com",
        categories: ["Design & UI/UX"],
        discovery_sources: [{ type: "hacker_news", url: "https://news.ycombinator.com/item?id=999" }],
        source_urls: ["https://news.ycombinator.com/item?id=999"],
        signals: { points: 45, comments: 12 },
        verification: { status: "verified", method: "public_product_page_http", verified_at: "2026-12-03T00:00:00Z" },
      },
      {
        name: "Interactive Image Studio",
        description: "Interactive image editing Space.",
        url: "https://huggingface.co/spaces/demo/image-studio",
        categories: ["Generative media"],
        discovery_sources: [{ type: "huggingface", url: "https://huggingface.co/spaces/demo/image-studio" }],
        source_urls: ["https://huggingface.co/spaces/demo/image-studio"],
        signals: { likes: 60 },
        verification: { status: "verified", method: "huggingface_space_api", verified_at: "2026-12-03T00:00:00Z" },
      },
    ],
  };

  const result = selectFrontPageHighlights(report, toolsReport, 8);
  assert.equal(result.trendingApps.length, 3);
  assert.notEqual(result.trendingApps[0].name, "n8n");
  assert.notEqual(result.trendingApps[1].name, "n8n");
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  buildHeroShippedFeed,
  filterHeroShippedEntries,
} from "../lib/hero-launches.ts";

function createSampleReport() {
  return {
    date: "2026-12-03",
    collected_at: "2026-12-03T05:15:00Z",
    total: 4,
    score_max: 65,
    sources_unavailable: [],
    top_discoveries: [],
    sections: [],
    items: [
      {
        title: "acme/agent-sdk",
        url: "https://github.com/acme/agent-sdk",
        category: "AI agent ecosystem",
        description: "Composable SDK for tool-calling agents.",
        stars: 14200,
        latest_release_tag: "v1.8.0",
        latest_release_age_days: 0,
        latest_release_published_at: "2026-12-03T04:00:00Z",
        topics: ["agents", "mcp"],
      },
      {
        title: "smaller/mcp-bridge",
        url: "https://github.com/smaller/mcp-bridge",
        category: "AI agent ecosystem",
        description: "Bridge local CLI utilities over MCP.",
        stars: 3200,
        latest_release_tag: "v0.4.2",
        latest_release_age_days: 0,
        latest_release_published_at: "2026-12-03T02:00:00Z",
      },
      {
        title: "media/video-cli",
        url: "https://github.com/media/video-cli",
        category: "New AI projects",
        description: "Batch video pipeline for creators.",
        stars: 9800,
        latest_release_tag: "v2.1.0",
        latest_release_age_days: 1,
        latest_release_published_at: "2026-12-02T12:00:00Z",
      },
      {
        title: "untagged/runtime-core",
        url: "https://github.com/untagged/runtime-core",
        category: "Established AI projects",
        description: "High-throughput inference engine with no tagged release.",
        stars: 42000,
      },
    ],
  };
}

function createSampleToolsReport() {
  return {
    schema_version: 1,
    generated_at: "2026-12-04T16:39:00Z",
    total: 3,
    sources: [
      { name: "product_hunt", status: "available" },
      { name: "huggingface", status: "available" },
    ],
    sources_unavailable: [],
    verification_note: "Verified URLs",
    items: [
      {
        name: "Agent SDK Duplicate",
        description: "Duplicate GitHub repo entry also present in releases.",
        url: "https://github.com/acme/agent-sdk",
        categories: ["Developer tools & infrastructure"],
        published_at: "2026-12-04T12:00:00.000Z",
        discovery_sources: [{ type: "github", url: "https://github.com/acme/agent-sdk" }],
        signals: { stars: 14200, updated_at: "2026-12-04T12:00:00.000Z" },
        verification: { status: "verified", method: "http_get", verified_at: "2026-12-04T16:39:00Z" },
      },
      {
        name: "Propello",
        description: "Launch full-stack AI apps from coding agent sessions.",
        url: "https://www.producthunt.com/products/propello",
        categories: ["Developer tools & infrastructure"],
        published_at: "2026-12-04T07:39:28.000Z",
        discovery_sources: [{ type: "product_hunt", url: "https://www.producthunt.com/products/propello" }],
        signals: { topics: ["developer tools"] },
        verification: { status: "verified", method: "http_get", verified_at: "2026-12-04T16:39:00Z" },
      },
      {
        name: "MiniMax Studio",
        description: "Interactive voice and image generation Space.",
        url: "https://huggingface.co/spaces/minimax/studio",
        categories: ["Design, media & audio"],
        published_at: "2026-12-03T20:00:00.000Z",
        discovery_sources: [{ type: "huggingface", url: "https://huggingface.co/spaces/minimax/studio" }],
        signals: { likes: 215, updated_at: "2026-12-03T20:00:00.000Z" },
        verification: { status: "verified", method: "http_get", verified_at: "2026-12-04T16:39:00Z" },
      },
      {
        name: "Older Space",
        description: "Earlier Space submission.",
        url: "https://huggingface.co/spaces/older/space",
        categories: ["Models & inference"],
        published_at: "2026-11-25T10:00:00.000Z",
        discovery_sources: [{ type: "huggingface", url: "https://huggingface.co/spaces/older/space" }],
        signals: { likes: 410 },
        verification: { status: "verified", method: "http_get", verified_at: "2026-12-04T16:39:00Z" },
      },
    ],
  };
}

test("buildHeroShippedFeed orders fresh releases and new launches separately and interleaves all view", () => {
  const feed = buildHeroShippedFeed(createSampleReport(), createSampleToolsReport());

  assert.equal(feed.releases.length, 3);
  assert.equal(feed.releases[0].title, "acme/agent-sdk");
  assert.equal(feed.releases[0].badgeText, "v1.8.0");
  assert.equal(feed.releases[0].freshnessLabel, "Today");
  assert.equal(feed.releases[0].externalUrl, "https://github.com/acme/agent-sdk");
  assert.equal(feed.releases[1].title, "smaller/mcp-bridge");
  assert.equal(feed.releases[2].freshnessLabel, "1d ago");

  assert.equal(feed.launches.length, 4);
  assert.equal(feed.launches[0].title, "Propello");
  assert.equal(feed.launches[0].badgeText, "Product Hunt");
  assert.equal(feed.launches[0].externalUrl, "https://www.producthunt.com/products/propello");
  assert.equal(feed.launches[2].title, "MiniMax Studio");
  assert.equal(feed.launches[2].badgeText, "HF Space");

  // Interleaved default feed puts a release and a distinct launch without duplicating acme/agent-sdk
  assert.equal(feed.all[0].kind, "release");
  assert.equal(feed.all[1].kind, "launch");
  assert.equal(feed.all[1].title, "Propello");
  assert.equal(
    feed.all.filter((entry) => entry.externalUrl === "https://github.com/acme/agent-sdk").length,
    1,
  );

  // Searchable pool covers untagged repos too
  assert.equal(feed.searchable.length, 7);
  assert.ok(feed.searchable.some((entry) => entry.title === "untagged/runtime-core"));
});

test("filterHeroShippedEntries filters by tab or searches across full repo + app catalog", () => {
  const feed = buildHeroShippedFeed(createSampleReport(), createSampleToolsReport());

  const releasesOnly = filterHeroShippedEntries(feed, { tab: "releases", query: "", limit: 5 });
  assert.equal(releasesOnly.items.length, 3);
  assert.ok(releasesOnly.items.every((entry) => entry.kind === "release"));

  const launchesOnly = filterHeroShippedEntries(feed, { tab: "launches", query: "", limit: 5 });
  assert.equal(launchesOnly.items.length, 4);
  assert.ok(launchesOnly.items.every((entry) => entry.kind === "launch"));

  // Searching finds untagged repos from the wider catalog even on releases tab
  const runtimeMatch = filterHeroShippedEntries(feed, {
    tab: "releases",
    query: "runtime-core",
    limit: 5,
  });
  assert.equal(runtimeMatch.isSearch, true);
  assert.equal(runtimeMatch.items.length, 1);
  assert.equal(runtimeMatch.items[0].title, "untagged/runtime-core");
  assert.equal(runtimeMatch.items[0].badgeText, "Open source");

  // Multi-word search matches cleanly
  const propelloMatch = filterHeroShippedEntries(feed, {
    tab: "all",
    query: "propello coding",
    limit: 5,
  });
  assert.equal(propelloMatch.totalMatched, 1);
  assert.equal(propelloMatch.items[0].title, "Propello");
});

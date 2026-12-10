import assert from "node:assert/strict";
import test from "node:test";
import { buildRssFeedXml } from "../lib/rss.ts";

test("buildRssFeedXml serializes breakout-ordered RSS 2.0 items with XML escaping and lane filtering", () => {
  const report = {
    date: "2026-12-03",
    collected_at: "2026-12-03T02:17:00Z",
    total: 3,
    score_max: 65,
    sources_unavailable: [],
    top_discoveries: [],
    sections: [],
    items: [
      {
        title: "mega/legacy & co",
        url: "https://github.com/mega/legacy",
        category: "Established AI projects",
        description: "Legacy <tool> & benchmark.",
        score: 59,
        breakout_score: 48,
        stars: 200_000,
        updated: "2026-12-02",
      },
      {
        title: "emerging/mcp-router",
        url: "https://github.com/emerging/mcp-router",
        category: "AI agent ecosystem",
        agent_ecosystem: true,
        agent_type: "MCP servers & integrations",
        description: "Fast MCP router for coding agents & tools.",
        score: 48,
        breakout_score: 76,
        stars: 420,
        cross_source_signals: ["Hacker News"],
        updated: "2026-12-03",
      },
      {
        title: "demo/space",
        url: "https://huggingface.co/spaces/demo/space",
        category: "Hugging Face AI demos",
        description: "Interactive demo.",
        likes: 30,
        score: null,
        published_at: "2026-12-03T01:00:00Z",
      },
    ],
  };

  const xml = buildRssFeedXml(report, { siteUrl: "https://ai-tech-radar.example" });
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<rss version="2.0"'));
  assert.ok(xml.includes("Fast MCP router for coding agents &amp; tools."));
  assert.ok(xml.includes("Legacy &lt;tool&gt; &amp; benchmark."));
  assert.ok(xml.includes("https://github.com/emerging/mcp-router"));

  const mcpIdx = xml.indexOf("emerging/mcp-router");
  const legacyIdx = xml.indexOf("mega/legacy &amp; co");
  assert.ok(mcpIdx > 0 && legacyIdx > 0 && mcpIdx < legacyIdx);

  const agentsOnly = buildRssFeedXml(report, {
    siteUrl: "https://ai-tech-radar.example",
    lane: "agents",
  });
  assert.ok(agentsOnly.includes("emerging/mcp-router"));
  assert.ok(agentsOnly.includes("<link>https://ai-tech-radar.example/explore</link>"));
  assert.ok(agentsOnly.includes('href="https://ai-tech-radar.example/rss.xml?lane=agents"'));
  assert.equal(agentsOnly.includes("mega/legacy"), false);
  assert.equal(agentsOnly.includes("demo/space"), false);

  const emptyXml = buildRssFeedXml(null, { siteUrl: "https://ai-tech-radar.example" });
  assert.ok(emptyXml.includes("<channel>"));
  assert.equal(emptyXml.includes("<item>"), false);
});

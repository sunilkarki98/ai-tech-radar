import test from "node:test";
import assert from "node:assert/strict";
import { isDiscoveredTool, isHttpUrl, validateToolsReport } from "../lib/tool-discovery.ts";

const validTool = {
  name: "Example Agent",
  description: "An open-source agent framework for developer workflows.",
  url: "https://example.com",
  categories: ["Agent tools & integrations"],
  published_at: "2026-12-01T10:00:00Z",
  repository_created_at: "2026-11-30T10:00:00Z",
  discovery_sources: [
    { type: "github", url: "https://github.com/example/agent", repository_created_at: "2026-11-30T10:00:00Z" },
    { type: "hacker_news", url: "https://news.ycombinator.com/item?id=123", published_at: "2026-12-01T10:00:00Z" },
  ],
  source_urls: ["https://github.com/example/agent"],
  signals: { stars: 120, forks: 12, updated_at: "2026-12-02T01:00:00Z", topics: ["agent", "workflow"] },
  verification: { status: "verified", method: "public_product_page_http", verified_at: "2026-12-02T02:00:00Z" },
};

const validReport = {
  schema_version: 2,
  generated_at: "2026-12-02T02:00:00Z",
  total: 1,
  sources: [{ name: "GitHub Repository Search API", status: "available" }],
  sources_unavailable: [],
  verification_note: "A reachable page is not an endorsement or security audit.",
  items: [validTool],
};

test("accepts only HTTP and HTTPS URLs", () => {
  assert.equal(isHttpUrl("https://example.com"), true);
  assert.equal(isHttpUrl("http://example.com"), true);
  assert.equal(isHttpUrl("javascript:alert(1)"), false);
  assert.equal(isHttpUrl("data:text/html,hello"), false);
});

test("validates a schema v2 tool discovery report", () => {
  const report = validateToolsReport(validReport);
  assert.equal(report.schema_version, 2);
  assert.equal(report.total, 1);
  assert.equal(report.items[0].name, "Example Agent");
});

test("drops malformed tool entries and recalculates the total", () => {
  const report = validateToolsReport({
    ...validReport,
    total: 2,
    items: [validTool, { ...validTool, url: "javascript:alert(1)" }],
  });
  assert.equal(report.total, 1);
  assert.equal(report.items.length, 1);
});

test("rejects unsupported schema versions", () => {
  assert.throws(
    () => validateToolsReport({ ...validReport, schema_version: 1 }),
    /unexpected shape/,
  );
});

test("rejects tool records with missing source provenance", () => {
  assert.equal(isDiscoveredTool({ ...validTool, discovery_sources: [] }), false);
  assert.equal(isDiscoveredTool({ ...validTool, discovery_sources: [{ type: "github", url: "javascript:alert(1)" }] }), false);
  assert.equal(isDiscoveredTool({ ...validTool, signals: { stars: "many" } }), false);
  assert.equal(isDiscoveredTool({ ...validTool, signals: { likes: "many" } }), false);
});

test("accepts Hugging Face Spaces tools with numeric likes signals", () => {
  const hfTool = {
    ...validTool,
    url: "https://huggingface.co/spaces/sample/speech-demo",
    discovery_sources: [
      {
        type: "huggingface",
        url: "https://huggingface.co/spaces/sample/speech-demo",
        published_at: "2026-12-01T10:00:00Z",
      },
    ],
    source_urls: ["https://huggingface.co/spaces/sample/speech-demo"],
    signals: { likes: 24, updated_at: "2026-12-01T10:00:00Z", topics: ["mcp"] },
  };
  assert.equal(isDiscoveredTool(hfTool), true);
});

test("accepts Product Hunt feed tools with product_hunt discovery_sources", () => {
  const phTool = {
    ...validTool,
    name: "CLIPZO",
    description: "Animate anything with one sentence.",
    url: "https://www.producthunt.com/products/clipzo",
    categories: ["Generative media"],
    discovery_sources: [
      {
        type: "product_hunt",
        url: "https://www.producthunt.com/products/clipzo",
        published_at: "2026-12-03T00:00:00Z",
      },
    ],
    source_urls: ["https://www.producthunt.com/products/clipzo"],
    signals: { updated_at: "2026-12-03T00:00:00Z", topics: ["product-hunt", "artificial-intelligence"] },
    verification: {
      status: "verified",
      method: "product_hunt_atom_feed",
      verified_at: "2026-12-03T00:05:00Z",
    },
  };
  assert.equal(isDiscoveredTool(phTool), true);
});

test("validates optional author and rejects unsafe app icon paths", () => {
  assert.equal(isDiscoveredTool({ ...validTool, author: "3d-arena" }), true);
  assert.equal(isDiscoveredTool({ ...validTool, author: "" }), false);
  assert.equal(isDiscoveredTool({ ...validTool, icon_url: "/app-icons/1234567890abcdef12345678.webp" }), true);
  assert.equal(isDiscoveredTool({ ...validTool, icon_url: "https://example.com/icon.png" }), false);
});

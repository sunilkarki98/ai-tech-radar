import assert from "node:assert/strict";
import test from "node:test";
import { discoverTools } from "../scripts/discover-tools.ts";
import {
  TOOL_COVERAGE_SENTINELS,
  auditToolCoverage,
  matchesToolCoverageSentinel,
} from "../scripts/tools/coverage-sentinels.ts";

const NOW = new Date("2026-12-02T03:00:00Z");

test("coverage sentinels match exact product names, canonical domains, and GitHub repositories", () => {
  assert.equal(TOOL_COVERAGE_SENTINELS.length, 5);
  const omniRoute = TOOL_COVERAGE_SENTINELS.find((entry) => entry.id === "omniroute");
  assert.ok(omniRoute);
  assert.equal(matchesToolCoverageSentinel(omniRoute, { name: "Omni Route" }), true);
  assert.equal(matchesToolCoverageSentinel(omniRoute, { url: "https://www.omniroute.online/docs?ref=github" }), true);
  assert.equal(matchesToolCoverageSentinel(omniRoute, {
    source_urls: ["https://github.com/cheaper-inference/OmniRoute.git?tab=readme"],
  }), true);
  assert.equal(matchesToolCoverageSentinel(omniRoute, { url: "https://notomniroute.online" }), false);
});

test("coverage audit distinguishes missing, unavailable, seen-but-unpublished, and category mismatch", () => {
  const [sentinel] = TOOL_COVERAGE_SENTINELS;
  const base = {
    generatedAt: NOW.toISOString(),
    sourceHealth: { github: "available" },
    candidatePool: [],
    selectedCandidates: [],
    publishedItems: [],
    sentinels: [sentinel],
  };

  const missing = auditToolCoverage(base);
  assert.equal(missing.items[0].status, "not_seen");

  const unavailable = auditToolCoverage({
    ...base,
    sourceHealth: { github: "unavailable" },
  });
  assert.equal(unavailable.items[0].status, "indeterminate");

  const observedWithoutHomepage = auditToolCoverage({
    ...base,
    observedGithubRepositories: [sentinel.githubRepository],
  });
  assert.equal(observedWithoutHomepage.items[0].status, "repository_seen_not_catalogued");

  const candidateNotSelected = auditToolCoverage({
    ...base,
    candidatePool: [{ repository_name: sentinel.githubRepository }],
  });
  assert.equal(candidateNotSelected.items[0].status, "candidate_not_selected");

  const candidateNotPublished = auditToolCoverage({
    ...base,
    candidatePool: [{ repository_name: sentinel.githubRepository }],
    selectedCandidates: [{ repository_name: sentinel.githubRepository }],
  });
  assert.equal(candidateNotPublished.items[0].status, "candidate_not_published");

  const categoryMismatch = auditToolCoverage({
    ...base,
    publishedItems: [{
      url: "https://omniroute.online",
      source_urls: [`https://github.com/${sentinel.githubRepository}`],
      categories: ["Developer tools & infrastructure"],
    }],
  });
  assert.equal(categoryMismatch.items[0].status, "category_mismatch");

  const discovered = auditToolCoverage({
    ...base,
    publishedItems: [{
      url: "https://omniroute.online",
      source_urls: [`https://github.com/${sentinel.githubRepository}`],
      categories: [sentinel.expectedCategory],
    }],
  });
  assert.equal(discovered.items[0].status, "discovered");
  assert.equal(discovered.counts.discovered, 1);
});

test("discoverTools reports sentinel coverage without injecting sentinel products into the catalog", async () => {
  const omniRouteCandidate = {
    name: "OmniRoute",
    description: "A model inference API gateway and router for multiple LLM providers.",
    url: "https://omniroute.online",
    source_url: "https://github.com/cheaper-inference/OmniRoute",
    repository_name: "cheaper-inference/OmniRoute",
    source_type: "github",
    repository_created_at: NOW.toISOString(),
    signals: { stars: 1200, topics: ["ai-gateway", "llm"] },
    homepage_needs_verification: true,
  };

  const report = await discoverTools({
    now: NOW,
    collectGithub: async () => [[omniRouteCandidate], [], [
      "cheaper-inference/OmniRoute",
      "Panniantong/Agent-Reach",
    ]],
    collectHackerNews: async () => [[], []],
    collectHuggingFace: async () => [[], []],
    collectProductHunt: async () => [[], []],
    verifyPage: async (url) => ({
      site_name: "OmniRoute",
      page_title: "OmniRoute",
      page_description: "A model inference API gateway and router for multiple LLM providers.",
      canonical: null,
      url,
      verified_at: NOW.toISOString(),
    }),
  });

  assert.equal(report.total, 1);
  assert.equal(report.items[0].name, "OmniRoute");
  assert.equal(report.items.some((item) => item.name === "Agent Reach"), false);
  assert.equal(report.items.some((item) => item.name === "fal.ai"), false);

  const coverage = report.coverage_audit;
  assert.ok(coverage);
  assert.equal(coverage.items.find((item) => item.id === "omniroute")?.status, "discovered");
  assert.equal(coverage.items.find((item) => item.id === "agent-reach")?.status, "repository_seen_not_catalogued");
  assert.equal(coverage.items.find((item) => item.id === "fal-ai")?.status, "not_seen");
  assert.equal(coverage.items.find((item) => item.id === "hermes-agent")?.status, "not_seen");
  assert.equal(coverage.items.find((item) => item.id === "n8n")?.status, "not_seen");
});

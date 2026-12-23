import assert from "node:assert/strict";
import test from "node:test";
import { accountResaleSignals, isAccountResaleListing } from "../lib/trust-filter.ts";
import { githubRepos } from "../scripts/radar/sources.ts";
import { mergeCandidates } from "../scripts/discover-tools.ts";

const LOWB = {
  title: "xuliang2024/lowb",
  url: "https://github.com/xuliang2024/lowb",
  homepage: "https://lowb.cc",
  description:
    "AI 订阅卡网比价、自助小店行情与 API 中转站监控雷达（lowb.cc）：聚合 1,400+ 卡网/发卡站 39,500+ 商品报价，对比 ChatGPT Plus/Pro、Claude、Gemini、Grok、Cursor 有货最低价、90 天价格历史与 170+ API 中转站可用率，内置 AI Agent 采购 CLI。AI subscription & API relay price comparison tracker.",
};

test("excludes the lowb-style subscription card-shop aggregator", () => {
  assert.equal(isAccountResaleListing(LOWB), true);
  assert.ok(accountResaleSignals(LOWB).length > 0);
});

test("excludes English account-resale listings", () => {
  const cases = [
    { title: "cheap-gpt", description: "Buy cheap ChatGPT Plus accounts, instant delivery." },
    { title: "Claude Shop", description: "Claude Pro account shop with discounted subscriptions." },
    { title: "shared-ai", description: "Shared ChatGPT account service — split the cost with strangers." },
    { title: "gemini-store", description: "Gemini Advanced subscriptions for sale, lowest price." },
    { title: "ai-accounts", description: "We sell AI accounts and subscriptions wholesale." },
    { title: "合租平台", description: "ChatGPT Plus 合租账号，共享账号低价出售。" },
    { title: "plus-deals", description: "Buy ChatGPT Plus at a discount, instant delivery." },
  ];
  for (const candidate of cases) {
    assert.equal(isAccountResaleListing(candidate), true, candidate.title);
  }
});

test("keeps legitimate tools that merely mention AI products", () => {
  const cases = [
    {
      title: "claude-code-router",
      description: "Route Claude Code requests to different model providers with your own API key.",
    },
    {
      title: "subscription-tracker",
      description: "Track your own ChatGPT Plus and Claude subscriptions and renewal dates for your team.",
    },
    {
      title: "pricing-compare",
      description: "Compare official ChatGPT, Claude, and Gemini subscription pricing and plan limits.",
    },
    {
      title: "account-dashboard",
      description: "Account management dashboard for AI teams using OpenAI and Anthropic APIs.",
    },
    {
      title: "agent-marketplace",
      description: "Sell your AI agents on a marketplace; buyers pay per run. Works with Claude and GPT models.",
    },
    {
      title: "cursor-rules",
      description: "Shared Cursor rules and prompts for TypeScript projects.",
    },
    {
      title: "api-gateway",
      description: "OpenAI-compatible API gateway with routing, caching, and usage analytics.",
    },
    {
      // Real false positive from tools.json: inference-economics discussion,
      // not an account shop. Brand alone after a commerce verb must not match.
      title: "Flat fee inference limited by speed, not tokens",
      description:
        "You can't be reselling Claude tokens as you'll just be crushed by heavy users. Thus you have to own the full stack.",
    },
  ];
  for (const candidate of cases) {
    assert.equal(isAccountResaleListing(candidate), false, candidate.title);
  }
});

test("githubRepos collector drops resale listings but keeps legitimate repos", async () => {
  const now = new Date("2026-12-22T00:00:00Z");
  const results = await githubRepos("topic:ai", "Test", "stars", 8, false, {
    now,
    getJson: async () => ({
      items: [
        {
          full_name: LOWB.title,
          html_url: LOWB.url,
          description: LOWB.description,
          homepage: LOWB.homepage,
          topics: ["ai"],
          stargazers_count: 500,
          forks_count: 10,
          pushed_at: now.toISOString(),
        },
        {
          full_name: "example/claude-router",
          html_url: "https://github.com/example/claude-router",
          description: "Route Claude Code requests to model providers with your own API key.",
          topics: ["ai"],
          stargazers_count: 100,
          forks_count: 5,
          pushed_at: now.toISOString(),
        },
      ],
    }),
  });
  assert.deepEqual(results.map((item) => item.title), ["example/claude-router"]);
});

test("mergeCandidates drops resale tool candidates", () => {
  const merged = mergeCandidates([
    {
      name: "Lowb",
      description: LOWB.description,
      url: "https://lowb.cc",
      source_url: LOWB.url,
      source_type: "github",
      signals: { stars: 500 },
    },
    {
      name: "Model Router",
      description: "A model inference API gateway for Claude and GPT models.",
      url: "https://example.com/router",
      source_url: "https://github.com/sample/router",
      source_type: "github",
      signals: { stars: 42 },
    },
  ]);
  assert.deepEqual(merged.map((item) => item.name), ["Model Router"]);
});

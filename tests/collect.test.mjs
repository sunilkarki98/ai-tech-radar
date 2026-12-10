import assert from "node:assert/strict";
import test from "node:test";
import { fetchJson, HttpStatusError, retryDelaySeconds } from "../scripts/shared/http.ts";
import { clean, extractReadmeSummary, findDuplicateGroups, parseDatetime, safeInt } from "../scripts/shared/text.ts";
import {
  aiRepoRelevance,
  aiRepoRelevanceDecision,
  breakoutRankScore,
  buildAudienceEvidence,
  repoSignalScore,
} from "../scripts/radar/scoring.ts";
import {
  isAgentCategoryRelevant,
} from "../scripts/radar/classifiers.ts";
import {
  buildDigestMarkdown,
  generateRadarReport,
} from "../scripts/radar/report.ts";
import {
  SOURCES,
  agentEcosystem,
  creatorAndMediaRepos,
  emergingAiRepos,
  establishedAiRepos,
  githubLatestRelease,
  githubRepos,
  hackerNews,
  huggingfacePapers,
  huggingfaceSpaces,
  localAiAndRagRepos,
} from "../scripts/radar/sources.ts";

const NOW = new Date("2026-12-01T12:00:00Z");

test("agentEcosystem classifies broad candidates and deduplicates", async () => {
  const repo = (name, description, topics = []) => ({
    title: `owner/${name}`,
    url: `https://github.com/owner/${name}`,
    category: "AI agent ecosystem",
    description,
    score: 10,
    updated: "2026-12-01",
    stars: 10,
    topics,
  });

  const batches = [
    [
      repo("skill-library", "Reusable skills for AI agents and coding assistants."),
      repo("framework", "A framework for building and orchestrating autonomous agents."),
      repo("browser-toolkit", "Browser use and tool calling for LLM agents."),
      repo("filesystem-mcp-server", "A server implementing the Model Context Protocol."),
      repo("memory-kit", "Long-term memory and retrieval for LLM agents."),
      repo("agent-evals", "Evaluation and tracing for LLM agents."),
      repo("prompt-guard", "Prompt injection guardrails and red team firewall for LLM agents."),
      repo("internships", "A list of internships and new graduate jobs."),
    ],
    [repo("memory-kit", "Long-term memory and retrieval for LLM agents.")],
    [repo("filesystem-mcp-server", "A server implementing the Model Context Protocol.")],
    [repo("prompt-guard", "Prompt injection guardrails and red team firewall for LLM agents.")],
  ];

  const queriedCategories = [];
  let idx = 0;
  const results = await agentEcosystem({
    githubReposFn: async (query) => {
      queriedCategories.push(query);
      const batch = batches[idx] ?? [];
      idx += 1;
      return batch;
    },
  });

  assert.equal(results.length, 7);
  assert.equal(queriedCategories.length, 7);
  assert.ok(queriedCategories.includes("topic:agent-skills"));
  assert.ok(queriedCategories.includes("topic:llm-security"));
  assert.deepEqual(
    new Set(results.map((item) => item.agent_type)),
    new Set([
      "Agent skills",
      "Agent frameworks",
      "Agent tools & integrations",
      "MCP servers & integrations",
      "Agent memory & retrieval",
      "Agent evaluation & observability",
      "Agent security & guardrails",
    ]),
  );
  assert.equal(results.some((item) => item.url.endsWith("/internships")), false);
  assert.ok(results.every((item) => item.agent_ecosystem));
  const memory = results.find((item) => item.url.endsWith("/memory-kit"));
  assert.deepEqual(memory.agent_types, ["Agent memory & retrieval"]);
});

test("agent category validation rejects keyword false positives", () => {
  const irrelevant = [
    ["Agent evaluation & observability", { title: "jobs/internships", description: "Internship and new graduate job listings.", topics: ["jobs"] }],
    ["Agent frameworks", { title: "tools/free-proxy-list", description: "A list of public HTTP proxies.", topics: ["proxy"] }],
    ["Agent tools & integrations", { title: "health/dashboard", description: "A personal health dashboard.", topics: ["health"] }],
    ["Agent memory & retrieval", { title: "stranger-test", description: "Security testing for agent memory isolation, IDOR and cross-tenant authorization.", topics: ["agent-memory", "security-testing"] }],
    ["Agent skills", { title: "morluto/rea", description: "Reverse engineer anything with agents, from app behavior down to native binaries.", topics: ["agent-skills"] }],
    ["MCP servers & integrations", { title: "n8n-io/n8n", description: "Fair-code workflow automation platform with native AI capabilities and 400+ integrations.", topics: ["mcp-server"] }],
    ["Agent memory & retrieval", { title: "pingcap/tidb", description: "Database built for agentic workloads with transactions, analytics and vector search.", topics: ["agent-memory"] }],
    ["Agent frameworks", { title: "microsoft/ai-agents-for-beginners", description: "18 lessons to get started building AI agents.", topics: ["ai-agents"] }],
  ];
  for (const [category, item] of irrelevant) {
    assert.equal(isAgentCategoryRelevant(item, category), false, `${category}: ${item.title}`);
  }
});

test("agent category validation accepts real component descriptions", () => {
  const valid = [
    ["Agent skills", { title: "agent-skills", description: "Reusable skills for Claude and other AI agents.", topics: [] }],
    ["Agent skills", { title: "workflow-library", description: "Reusable skill definitions for engineering workflows.", topics: ["agent-skills", "claude-code"] }],
    ["Agent frameworks", { title: "langgraph", description: "Build stateful, multi-agent applications with an orchestration framework.", topics: [] }],
    ["Agent tools & integrations", { title: "browser-toolkit", description: "Browser use and tool calling for LLM agents.", topics: [] }],
    ["MCP servers & integrations", { title: "filesystem-mcp-server", description: "A server implementing the Model Context Protocol.", topics: [] }],
    ["Agent memory & retrieval", { title: "memory-kit", description: "Long-term memory and retrieval for LLM agents.", topics: [] }],
    ["Agent evaluation & observability", { title: "agent-evals", description: "Evaluation, tracing and observability for AI agents.", topics: [] }],
    ["Agent security & guardrails", { title: "llm-guard", description: "Prompt injection detection and guardrails for LLM agents.", topics: ["llm-security"] }],
  ];
  for (const [category, item] of valid) {
    assert.equal(isAgentCategoryRelevant(item, category), true, `${category}: ${item.title}`);
  }
  assert.equal(
    isAgentCategoryRelevant({ title: "nmap", description: "Network scanner and security auditing utility.", topics: ["security"] }, "Agent security & guardrails"),
    false,
  );
});

test("SOURCES stays focused on open-source AI repos, papers, and repo-linked discussions with zero app overlap", () => {
  assert.equal(SOURCES.some((s) => s.heading.includes("Security & Ethical Hacking")), false);
  assert.equal(SOURCES.some((s) => s.heading.includes("Hugging Face AI demos")), false);
  assert.ok(SOURCES.some((s) => s.heading.includes("AI agent ecosystem")));
  assert.ok(SOURCES.some((s) => s.heading.includes("Hugging Face AI papers")));
  assert.ok(SOURCES.some((s) => s.heading.includes("Hacker News discussions")));
});

test("parseDatetime normalizes ISO timestamps and returns null on invalid input", () => {
  const parsed = parseDatetime("2026-12-01T10:30:00Z");
  assert.equal(parsed?.toISOString(), "2026-12-01T10:30:00.000Z");
  assert.equal(parseDatetime(null), null);
  assert.equal(parseDatetime("not-a-date"), null);
});

test("safeInt handles strings, negative values, nulls, and booleans", () => {
  assert.equal(safeInt("42"), 42);
  assert.equal(safeInt("-3"), 0);
  assert.equal(safeInt("unknown"), 0);
  assert.equal(safeInt(null), 0);
  assert.equal(safeInt(true), 0);
});

test("buildAudienceEvidence uses source fields without claiming demand", () => {
  const evidence = buildAudienceEvidence({
    url: "https://github.com/example/tool",
    description: "A tool that helps developers automate repetitive work.",
    language: "Python",
    license: "MIT",
    stars: 120,
    forks: 30,
    topics: ["automation", "agents"],
    updated: "2026-12-01",
    homepage: "https://example.com",
  });
  assert.ok(evidence.developers.some((v) => v.includes("Python")));
  assert.ok(evidence.founders.some((v) => v.includes("120 stars")));
  assert.ok(evidence.founders.some((v) => v.includes("do not establish customer demand")));
  assert.ok(evidence.creators.some((v) => v.includes("Primary source:")));
});

test("buildAudienceEvidence includes release fields and distinguishes 404 releases", () => {
  const withRelease = buildAudienceEvidence({
    url: "https://github.com/example/tool",
    title: "example/tool",
    description: "A useful tool for building agents.",
    language: "Python",
    license: "MIT",
    latest_release_tag: "v1.2.0",
    latest_release_published_at: "2026-11-30T10:00:00Z",
    latest_release_url: "https://github.com/example/tool/releases/tag/v1.2.0",
  });
  assert.ok(withRelease.developers.some((v) => v.includes("v1.2.0")));
  assert.ok(withRelease.founders.some((v) => v.includes("Latest recorded release")));
  assert.ok(withRelease.creators.some((v) => v.includes("Latest release to inspect")));

  const noRelease = buildAudienceEvidence({
    url: "https://github.com/example/tool",
    release_lookup_status: "no_published_release",
  });
  assert.ok(noRelease.developers.some((v) => v.includes("tags may still exist")));
});

test("clean strips markup and normalizes whitespace", () => {
  assert.equal(clean("<b>AI</b>   tool &amp; demo"), "AI tool & demo");
});

test("extractReadmeSummary extracts concise prose and ignores badges, nav bars, and code", () => {
  const markdown = `# Example tool

[![Build](https://example.com/badge.svg)](https://example.com)

Example Tool helps teams turn customer support conversations into searchable knowledge.
It connects a shared inbox to a searchable workspace and keeps answers linked to their source.

## Installation

\`\`\`bash
pip install example-tool
\`\`\`
`;
  const summary = extractReadmeSummary(markdown);
  assert.ok(summary);
  assert.ok(summary.includes("customer support conversations"));
  assert.ok(summary.includes("searchable workspace"));
  assert.equal(summary.includes("badge.svg"), false);
  assert.equal(summary.includes("pip install"), false);
  assert.equal(extractReadmeSummary("# Project\n\nComing soon."), null);
});

test("extractReadmeSummary skips badges, navigation, release notes, and language switchers", () => {
  const navMarkdown = `# WebsiteBench

[![Project Page](https://example.com/page.svg)](https://example.com)

Paper · Quickstart · Tasks · Run in the cloud · Docs · PyPI · Citation

WebsiteBench evaluates whether browser-using AI agents can reconstruct real websites.
It provides benchmark tasks, a reproducible evaluation workflow and a public leaderboard.
`;
  const navSummary = extractReadmeSummary(navMarkdown);
  assert.ok(navSummary?.includes("browser-using AI agents"));
  assert.equal(navSummary?.includes("Quickstart"), false);

  const releaseMarkdown = `# Local model server

New since launch: release notes, changelog and package updates.

Run language models locally on ordinary CPUs without a GPU. The server exposes an
OpenAI-compatible API so existing applications can connect to it.
`;
  const relSummary = extractReadmeSummary(releaseMarkdown);
  assert.ok(relSummary?.includes("ordinary CPUs"));
  assert.equal(relSummary?.includes("release notes"), false);

  const langMarkdown = `# rea

English · 简体中文 · 繁體中文 · 日本語 · 한국어 · Türkçe · Русский · Tiếng Việt

See a feature you like. Understand how it works, down to the binary level.

## About

Reverse engineer applications with AI agents, from visible behavior down to native binaries.
The project helps inspect how software works and trace behavior to lower-level components.
`;
  const langSummary = extractReadmeSummary(langMarkdown);
  assert.ok(langSummary?.includes("Reverse engineer applications"));
  assert.equal(langSummary?.includes("简体中文"), false);
  assert.equal(langSummary?.includes("See a feature you like"), false);

  const communityMarkdown = `# REA

One MCP for reverse engineering across binaries, applications, and runtime behavior.
Join the Reverse Engineering Community Discord · Q&A · Show and Tell Follow REA on X @reatools · Releases · Showcases
`;
  const commSummary = extractReadmeSummary(communityMarkdown);
  assert.ok(commSummary?.startsWith("One MCP for reverse engineering"));
  assert.equal(commSummary?.includes("Join the Reverse Engineering Community"), false);
});

test("extractReadmeSummary bounds length at sentence and word boundaries", () => {
  const multiSentence = `# Project

OpenClaw is an open-source AI assistant that runs on your own computer and connects to the
messaging channels you already use. It supports multiple devices, local models and plugins.
It also includes many additional configuration options and integration details that are
documented in the full README for users who want to explore them.
`;
  const s1 = extractReadmeSummary(multiSentence);
  assert.ok(s1 && s1.length <= 280 && s1.endsWith("."));

  const longSingle = `# Project\n\nA platform ${Array(30).fill("helps teams automate useful work").join(" ")}`;
  const s2 = extractReadmeSummary(longSingle);
  assert.ok(s2 && s2.length <= 280 && s2.endsWith("…"));
  assert.equal(/\s/.test(s2[s2.length - 2]), false);
});

test("retryDelaySeconds is bounded and fetchJson retries temporary network errors", async () => {
  assert.equal(retryDelaySeconds(2, { "Retry-After": "999" }), 15);

  let calls = 0;
  const result = await fetchJson("https://example.invalid/data", {
    useRunCache: false,
    sleepImpl: async () => undefined,
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) throw new Error("temporary network issue");
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });
  assert.deepEqual(result, { ok: true });
  assert.equal(calls, 2);
});

test("repoSignalScore rewards recent activity, handles missing timestamps, and penalizes archived repos", () => {
  const active = {
    pushed_at: new Date(NOW.getTime() - 2 * 3_600_000).toISOString(),
    stargazers_count: 100,
    forks_count: 20,
    license: { spdx_id: "MIT" },
    topics: ["ai"],
    description: "A useful project description that is long enough.",
  };
  const { score, signals, breakdown } = repoSignalScore(active, NOW);
  assert.ok(score >= 0 && score <= 65);
  assert.equal(breakdown.activity, 25);
  assert.equal(breakdown.activity + breakdown.adoption + breakdown.fork_activity + breakdown.completeness, score);
  assert.ok(signals.some((s) => s.includes("activity: 25/25")));

  const archived = repoSignalScore({ ...active, archived: true }, NOW);
  assert.equal(archived.breakdown.penalty, 25);
  assert.equal(archived.score, Math.max(0, score - 25));

  const missing = repoSignalScore({ stargazers_count: 0 }, NOW);
  assert.equal(missing.breakdown.activity, 0);
  assert.ok(missing.score >= 0);

  const zeroForkSpam = repoSignalScore({ ...active, stargazers_count: 250, forks_count: 0 }, NOW);
  assert.equal(zeroForkSpam.breakdown.spam_penalty, 20);
  assert.ok(zeroForkSpam.signals.some((s) => s.includes("zero-fork star anomaly: -20")));

  const tinyNewRepo = repoSignalScore({ ...active, stargazers_count: 15, forks_count: 0 }, NOW);
  assert.equal(tinyNewRepo.breakdown.spam_penalty ?? 0, 0);
});

test("breakoutRankScore favors emerging cross-source releases over legacy mega-repos", () => {
  const emerging = {
    title: "owner/new-mcp-runtime",
    score: 48,
    stars: 450,
    forks: 35,
    latest_release_age_days: 3,
    cross_source_signals: ["Hacker News"],
  };
  const legacyGiant = {
    title: "mega/legacy-agent",
    score: 60,
    stars: 250_000,
    forks: 20_000,
    latest_release_age_days: 60,
  };

  assert.ok(breakoutRankScore(emerging, null) > breakoutRankScore(legacyGiant, null));

  const withVelocity = breakoutRankScore(emerging, {
    title: "owner/new-mcp-runtime",
    url: "https://github.com/owner/new-mcp-runtime",
    first_observed: "2026-11-24",
    latest_observed: "2026-12-01",
    observations: [
      { date: "2026-11-24", stars: 150, forks: 10 },
      { date: "2026-12-01", stars: 450, forks: 35 },
    ],
    change_7d: {
      from_date: "2026-11-24",
      to_date: "2026-12-01",
      elapsed_days: 7,
      stars: { start: 150, end: 450, delta: 300 },
      forks: { start: 10, end: 35, delta: 25 },
    },
    change_30d: null,
  });
  assert.ok(withVelocity > breakoutRankScore(emerging, null));
});

test("githubRepos exposes decision-relevant evidence and filters AI relevance", async () => {
  const results = await githubRepos("topic:ai", "Test category", "stars", 8, false, {
    now: NOW,
    getJson: async () => ({
      items: [
        {
          full_name: "example/useful-tool",
          html_url: "https://github.com/example/useful-tool",
          description: "A useful project description long enough for metadata.",
          created_at: NOW.toISOString(),
          pushed_at: NOW.toISOString(),
          stargazers_count: 120,
          forks_count: 25,
          language: "Python",
          license: { spdx_id: "MIT", name: "MIT License" },
          topics: ["ai", "automation"],
          archived: false,
          disabled: false,
          open_issues_count: 7,
          homepage: "https://example.com",
          default_branch: "main",
        },
      ],
    }),
  });
  assert.equal(results[0].license, "MIT");
  assert.deepEqual(results[0].topics, ["ai", "automation"]);
  assert.equal(results[0].open_issues_count, 7);
  assert.equal(results[0].homepage, "https://example.com");
  assert.equal(results[0].archived, false);

  assert.equal(aiRepoRelevance({ full_name: "example/ai-wallpaper", description: "A collection of desktop wallpapers for AI enthusiasts.", topics: ["ai"] })[0], false);
  assert.equal(aiRepoRelevance({ full_name: "example/ai-internships", description: "AI internships and job listings for machine learning engineers.", topics: ["ai"] })[0], false);
  const [ok, evidence] = aiRepoRelevance({ full_name: "example/local-inference", description: "Run quantized language models locally with CPU inference.", topics: ["ai", "llm"], stargazers_count: 1 });
  assert.equal(ok, true);
  assert.ok(evidence.includes("inference"));

  const recruitment = aiRepoRelevanceDecision({ full_name: "example/New-Grad-Data-Science-Jobs-2027", description: "2027 entry-level data science and machine learning jobs.", topics: ["ai"] });
  assert.equal(recruitment.relevant, false);
  assert.ok(recruitment.reason?.includes("Recruitment"));

  let queriedUrl = "";
  const filtered = await githubRepos("topic:ai", "Test", "stars", 1, true, {
    now: NOW,
    getJson: async (url) => {
      queriedUrl = url;
      return {
        items: [
          { full_name: "example/ai-wallpapers", html_url: "https://github.com/example/ai-wallpapers", description: "Wallpapers for AI enthusiasts.", topics: ["ai"] },
          { full_name: "example/tiny-llm", html_url: "https://github.com/example/tiny-llm", description: "A tiny local language model inference runtime.", topics: ["ai", "llm"], stargazers_count: 2, forks_count: 0, pushed_at: NOW.toISOString() },
        ],
      };
    },
  });
  assert.equal(new URL(queriedUrl).searchParams.get("per_page"), "3");
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].title, "example/tiny-llm");
  assert.equal(filtered[0].ai_relevance_filter_summary?.rejected_candidates, 1);
});

test("emergingAiRepos queries small repositories and githubLatestRelease distinguishes 404", async () => {
  let capturedUrl = "";
  await emergingAiRepos({
    now: NOW,
    getJson: async (url) => {
      capturedUrl = url;
      return { items: [] };
    },
  });
  const q = new URL(capturedUrl).searchParams.get("q") ?? "";
  assert.ok(q.includes("stars:1..500"));
  assert.ok(q.includes("pushed:>="));

  const found = await githubLatestRelease("example/tool", {
    now: NOW,
    getJson: async () => ({
      tag_name: "v2.1.0",
      published_at: "2026-11-30T10:00:00Z",
      html_url: "https://github.com/example/tool/releases/tag/v2.1.0",
      prerelease: false,
    }),
  });
  assert.equal(found.release_lookup_status, "found");
  assert.equal(found.latest_release_tag, "v2.1.0");

  const missing = await githubLatestRelease("example/tool", {
    now: NOW,
    getJson: async () => {
      throw new HttpStatusError("https://api.github.com/repos/example/tool/releases/latest", 404, "Not Found", new Headers());
    },
  });
  assert.equal(missing.release_lookup_status, "no_published_release");
});

test("huggingfaceSpaces, huggingfacePapers, hackerNews, and establishedAiRepos work accurately", async () => {
  const spaceUrls = [];
  const spaces = await huggingfaceSpaces({
    now: NOW,
    getJson: async (url) => {
      spaceUrls.push(url);
      return [
        {
          id: "demo/recent-space",
          lastModified: new Date(NOW.getTime() - 86_400_000).toISOString(),
          likes: 12,
          sdk: "gradio",
          tags: ["text-generation", "agents"],
          cardData: { short_description: "A language model demo.", license: "apache-2.0" },
          disabled: false,
        },
      ];
    },
  });
  assert.equal(spaceUrls.length, 6);
  assert.equal(spaces[0].sdk, "gradio");
  assert.equal(spaces[0].license, "apache-2.0");

  const papers = await huggingfacePapers({
    getJson: async () => [
      {
        title: "EnterpriseSim: Agent Benchmark",
        publishedAt: "2026-12-01T19:00:00.000Z",
        numComments: 3,
        paper: {
          id: "2612.01881",
          upvotes: 14,
          githubRepo: "https://github.com/EnterpriseSim/enterprisesim",
          projectPage: "https://enterprisesim.github.io/",
          summary: "A benchmark and simulation environment for multi-step AI agent reliability.",
        },
      },
    ],
  });
  assert.equal(papers.length, 1);
  assert.equal(papers[0].url, "https://huggingface.co/papers/2612.01881");
  assert.equal(papers[0].category, "Hugging Face AI papers");
  assert.equal(papers[0].discussion_url, "https://github.com/EnterpriseSim/enterprisesim");

  let hnCalls = 0;
  const hn = await hackerNews({
    now: NOW,
    getJson: async () => {
      hnCalls += 1;
      if (hnCalls === 2) throw new Error("temporary Algolia error");
      return {
        hits: [
          { title: "Quiet post", url: "https://example.com/quiet", objectID: "1", points: 1, num_comments: 0 },
          { title: "Active AI discussion", url: "https://github.com/owner/active-ai", objectID: "2", points: 50, num_comments: 20 },
          { title: "Show HN: MCP Server", url: "https://example.com/mcp", objectID: "3", points: 12, num_comments: 3 },
          { title: "Show HN: Open Paper Benchmarks", url: "https://huggingface.co/papers/2612.01881", objectID: "4", points: 18, num_comments: 4 },
          { title: "General AI opinion essay", url: "https://blog.example.com/essay", objectID: "5", points: 120, num_comments: 30 },
        ],
      };
    },
  });
  assert.equal(hnCalls, 6);
  assert.deepEqual(hn.map((item) => item.title), ["Active AI discussion", "Show HN: Open Paper Benchmarks"]);

  const shared = { title: "owner/shared", url: "https://github.com/owner/shared", score: 50, stars: 2000, updated: "2026-12-01" };
  const llmOnly = { title: "owner/llm-engine", url: "https://github.com/owner/llm-engine", score: 55, stars: 5000, updated: "2026-12-01" };
  const batches = [[shared], [shared, llmOnly]];
  let batchIdx = 0;
  const established = await establishedAiRepos({
    githubReposFn: async () => batches[batchIdx++] ?? [],
  });
  assert.deepEqual(established.map((i) => i.url), [
    "https://github.com/owner/llm-engine",
    "https://github.com/owner/shared",
  ]);
});

test("findDuplicateGroups flags near-identical repositories and keeps forks visible", () => {
  const description =
    "A chain region scanner that finds proxy configurations for Google AI Studio and Gemini across Windows macOS Linux and Android platforms.";
  const first = { title: "owner/Gemini-Config-Checker", description, url: "https://github.com/owner/Gemini-Config-Checker" };
  const second = { title: "another-owner/Gemini-Config-Checker-", description, url: "https://github.com/another-owner/Gemini-Config-Checker-" };
  const unrelated = { title: "owner/local-llm-runtime", description: "A local inference runtime for quantized language models on CPU devices.", url: "https://github.com/owner/local-llm-runtime" };

  const items = [first, second, unrelated];
  const groups = findDuplicateGroups(items);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].repositories.length, 2);
  assert.ok("duplicate_review" in first);
  assert.ok("duplicate_review" in second);
  assert.equal("duplicate_review" in unrelated, false);
  assert.equal(items.length, 3);

  const sameNameA = { title: "owner/agent-toolkit", description: "A toolkit for building and evaluating autonomous AI agents with reproducible benchmarks." };
  const sameNameB = { title: "other/agent-toolkit", description: "A collection of reusable browser automation utilities for frontend testing and QA workflows." };
  assert.deepEqual(findDuplicateGroups([sameNameA, sameNameB]), []);
});

test("generateRadarReport collapses duplicate clones, links cross-source signals, and prioritizes emerging enrichment", async () => {
  const cloneDesc =
    "Chain region scanner that finds proxy configurations for Google AI Studio and Gemini across Windows macOS Linux and Android.";
  const cloneItems = ["a", "b", "c", "d"].map((suffix, idx) => ({
    title: `bot${suffix}/Gemini-Config-Checker-`,
    url: `https://github.com/bot${suffix}/Gemini-Config-Checker-`,
    description: cloneDesc,
    category: "New AI projects",
    score: 32,
    stars: 250 + idx,
    forks: 0,
    updated: "2026-12-01",
    pushed_at: "2026-12-01T00:00:00Z",
  }));

  const emergingRepo = {
    title: "emerging/mcp-router",
    url: "https://github.com/emerging/mcp-router",
    description: "Lightweight Model Context Protocol router for multi-agent coding tools.",
    category: "Emerging AI projects (1–500 stars)",
    score: 48,
    stars: 420,
    forks: 30,
    updated: "2026-12-01",
    pushed_at: "2026-12-01T10:00:00Z",
  };

  const legacyGiants = Array.from({ length: 32 }, (_, idx) => ({
    title: `mega/legacy-ai-${idx}`,
    url: `https://github.com/mega/legacy-ai-${idx}`,
    description: `Established AI framework number ${idx} with huge legacy star count.`,
    category: "Established AI projects",
    score: 60,
    stars: 200_000 + idx,
    forks: 15_000,
    updated: "2026-12-01",
    pushed_at: "2026-12-01T10:00:00Z",
  }));

  const enrichedRepos = [];
  const report = await generateRadarReport({
    now: NOW,
    sources: [
      { heading: "New AI projects", collect: async () => cloneItems },
      { heading: "Emerging AI projects", collect: async () => [emergingRepo] },
      { heading: "Established AI projects", collect: async () => legacyGiants },
      {
        heading: "Hacker News discussions",
        collect: async () => [
          {
            title: "Show HN: mcp-router",
            url: "https://github.com/emerging/mcp-router",
            external_url: "https://github.com/emerging/mcp-router",
            discussion_url: "https://news.ycombinator.com/item?id=999",
            description: "Show HN thread",
            category: "Hacker News discussions",
            score: null,
            meta: "▲ 80 points · 20 comments",
            points: 80,
            comments: 20,
          },
        ],
      },
      {
        heading: "Hugging Face AI papers",
        collect: async () => [
          {
            title: "MCP Routing Paper",
            url: "https://huggingface.co/papers/2612.99999",
            discussion_url: "https://github.com/emerging/mcp-router",
            homepage: "https://github.com/emerging/mcp-router",
            description: "Paper linked to mcp-router.",
            category: "Hugging Face AI papers",
            score: null,
            meta: "▲ 40 upvotes · 5 comments",
            points: 40,
            comments: 5,
          },
        ],
      },
    ],
    ctx: {
      getJson: async (url) => {
        const match = String(url).match(/\/repos\/([^/]+\/[^/]+)\/(readme|releases\/latest)/);
        if (match && match[2] === "releases/latest") {
          enrichedRepos.push(match[1]);
          return {
            tag_name: "v1.2.0",
            published_at: "2026-11-30T10:00:00Z",
            html_url: `https://github.com/${match[1]}/releases/tag/v1.2.0`,
            prerelease: false,
          };
        }
        if (match && match[2] === "readme") {
          return {
            encoding: "base64",
            content: Buffer.from("# Project\n\nConcise real overview of this MCP router project.").toString("base64"),
          };
        }
        throw new Error(`Unexpected URL ${url}`);
      },
    },
  });

  const clonesInItems = report.payload.items.filter((i) => i.title.includes("Gemini-Config-Checker"));
  assert.equal(clonesInItems.length, 1);
  assert.equal(report.payload.duplicate_groups.length, 1);
  assert.equal(report.payload.duplicate_groups[0].repositories.length, 4);

  const emergingItem = report.payload.items.find((i) => i.title === "emerging/mcp-router");
  assert.ok(emergingItem);
  assert.ok(emergingItem.cross_source_signals?.includes("Hacker News"));
  assert.ok(emergingItem.cross_source_signals?.includes("Hugging Face Daily Papers"));
  assert.ok(enrichedRepos.includes("emerging/mcp-router"));
  assert.equal(report.payload.top_discoveries[0].title, "emerging/mcp-router");
});

test("buildDigestMarkdown produces a concise Top-5 breakout brief with demos, papers, and HN", () => {
  const digest = buildDigestMarkdown({
    date: "2026-12-03",
    items: [
      {
        title: "mega/legacy-giant",
        url: "https://github.com/mega/legacy-giant",
        category: "Established AI projects",
        description: "Legacy incumbent.",
        stars: 200_000,
        score: 59,
        breakout_score: 48,
        license: "MIT",
      },
      {
        title: "emerging/mcp-router",
        url: "https://github.com/emerging/mcp-router",
        category: "Emerging AI projects (1–500 stars)",
        description: "Fast MCP router for coding agents.",
        stars: 420,
        score: 48,
        breakout_score: 76,
        license: "MIT",
        cross_source_signals: ["Hacker News"],
      },
      {
        title: "demo/voice-studio",
        url: "https://huggingface.co/spaces/demo/voice-studio",
        category: "Hugging Face AI demos",
        description: "Interactive voice cloning studio.",
        likes: 95,
        score: null,
      },
      {
        title: "Paper: Diff4Diff",
        url: "https://huggingface.co/papers/2612.00001",
        category: "Hugging Face AI papers",
        description: "Differential quantization paper.",
        points: 42,
        comments: 6,
        score: null,
      },
      {
        title: "Show HN: Local MCP",
        url: "https://news.ycombinator.com/item?id=555",
        category: "Hacker News discussions",
        description: "Show HN thread",
        points: 85,
        comments: 21,
        score: null,
      },
    ],
  });

  assert.ok(digest.includes("2026-12-03"));
  assert.ok(digest.includes("emerging/mcp-router"));
  assert.equal(digest.includes("mega/legacy-giant"), false);
  assert.ok(digest.includes("demo/voice-studio"));
  assert.ok(digest.includes("Paper: Diff4Diff"));
  assert.ok(digest.includes("Show HN: Local MCP"));
});

test("agentEcosystem balances across lanes with a bounded cap and non-agent repo lanes run cleanly", async () => {
  const mk = (prefix, idx, desc, stars) => ({
    title: `owner/${prefix}-${idx}`,
    url: `https://github.com/owner/${prefix}-${idx}`,
    category: "AI agent ecosystem",
    description: desc,
    score: 20,
    updated: "2026-12-01",
    stars,
    topics: [],
  });

  const manyFrameworks = Array.from({ length: 10 }, (_, idx) =>
    mk("fw", idx, "A framework for orchestrating autonomous agents.", 500 - idx),
  );
  const skills = Array.from({ length: 4 }, (_, idx) =>
    mk("skill", idx, "Reusable skills for AI agents.", 100 - idx),
  );
  const capped = await agentEcosystem(
    {
      githubReposFn: async (query) => (query === "topic:ai-agents" ? [...manyFrameworks, ...skills] : []),
    },
    6,
  );
  assert.equal(capped.length, 6);
  const frameworkCount = capped.filter((item) => item.agent_type === "Agent frameworks").length;
  const skillCount = capped.filter((item) => item.agent_type === "Agent skills").length;
  assert.equal(frameworkCount, 3);
  assert.equal(skillCount, 3);

  const localQueries = [];
  await localAiAndRagRepos({
    now: NOW,
    githubReposFn: async (query) => {
      localQueries.push(query);
      return [];
    },
  });
  assert.ok(localQueries.some((q) => q.includes("llama-cpp")));
  assert.ok(localQueries.some((q) => q.includes("rag")));

  const mediaQueries = [];
  await creatorAndMediaRepos({
    now: NOW,
    githubReposFn: async (query) => {
      mediaQueries.push(query);
      return [];
    },
  });
  assert.ok(mediaQueries.some((q) => q.includes("comfyui")));
  assert.ok(mediaQueries.some((q) => q.includes("text-to-speech")));
  assert.ok(SOURCES.some((s) => s.heading.includes("Local AI & RAG")));
  assert.ok(SOURCES.some((s) => s.heading.includes("Generative media & audio")));
});

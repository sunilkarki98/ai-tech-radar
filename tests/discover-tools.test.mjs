import assert from "node:assert/strict";
import test from "node:test";
import {
  fetchPublicJson,
  isPublicHost,
  normalizeUrl,
  parseHtmlMetadata,
  validateRedirectTarget,
} from "../scripts/shared/http.ts";
import {
  containsPhrase,
  hasUsefulDescription,
  isToolCandidate,
  selectProductName,
  toolCategory,
} from "../scripts/tools/filters.ts";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  discoverTools,
  githubCandidates,
  hackerNewsCandidates,
  huggingfaceSpaceCandidates,
  mergeCandidates,
  parseProductHuntAtomFeed,
  productHuntCandidates,
  saveToolSnapshot,
} from "../scripts/discover-tools.ts";
import {
  TOOL_COVERAGE_SENTINELS,
  auditToolCoverage,
  matchesToolCoverageSentinel,
} from "../scripts/tools/coverage-sentinels.ts";

const NOW = new Date("2026-12-02T03:00:00Z");

test("normalizeUrl cleans tracking parameters, fragments, and default ports while keeping security", () => {
  assert.equal(
    normalizeUrl("HTTPS://WWW.Example.com:443/products/router/?utm_source=hn#pricing"),
    "https://example.com/products/router",
  );
  assert.equal(normalizeUrl("https://example.com:8443/tool"), "https://example.com:8443/tool");
  assert.equal(normalizeUrl("javascript:alert(1)"), null);
  assert.equal(normalizeUrl("https://user:secret@example.com/tool"), null);
});

test("isPublicHost rejects private and local destinations", async () => {
  assert.equal(await isPublicHost("127.0.0.1"), false);
  assert.equal(await isPublicHost("localhost"), false);
  assert.equal(await isPublicHost("metadata.google.internal"), false);
});

test("validateRedirectTarget rejects HTTPS downgrades and non-HTTP schemes", () => {
  assert.equal(validateRedirectTarget("https://public.example/product", "http://other.example/product"), null);
  assert.equal(validateRedirectTarget("https://public.example/product", "file:///etc/passwd"), null);
  const valid = validateRedirectTarget("https://public.example/product", "https://127.0.0.1/admin");
  assert.equal(valid?.hostname, "127.0.0.1");
});

test("parseHtmlMetadata extracts title, description, site_name, and canonical link", () => {
  const result = parseHtmlMetadata(
    '<html><head><title>Model Router</title><meta property="og:description" content="Route model API requests."><meta property="og:site_name" content="Example AI"><link rel="canonical" href="/products/router"></head></html>',
  );
  assert.equal(result.page_title, "Model Router");
  assert.equal(result.page_description, "Route model API requests.");
  assert.equal(result.site_name, "Example AI");
  assert.equal(result.canonical, "/products/router");
});

test("phrase matching, relevance gate, category classifier, and product naming work accurately", () => {
  assert.equal(containsPhrase("capital projects", "api"), false);
  assert.equal(containsPhrase("an api gateway", "api"), true);

  assert.equal(isToolCandidate("Awesome AI tools", "A curated list of AI tools and APIs."), false);
  assert.equal(isToolCandidate("Free Proxy List", "Free proxy list with a keyless API and MCP server."), false);
  assert.equal(isToolCandidate("Model Gateway", "A model inference API and routing gateway."), true);

  assert.equal(toolCategory("Agent browser tool with MCP integration"), "Agent tools & integrations");
  assert.equal(toolCategory("Hosted model inference API"), "Model APIs & inference");
  assert.equal(toolCategory("Speech recognition toolkit with MCP serving"), "Speech & audio");
  assert.equal(toolCategory("Workflow automation platform"), "Automation & integrations");
  assert.equal(toolCategory("Figma wireframe and UI component builder"), "Design & UI/UX");
  assert.equal(toolCategory("Brand studio product-hunt design-tools"), "Design & UI/UX");
  assert.equal(toolCategory("SEO content brief and landing page optimization tool"), "Marketing & growth");
  assert.equal(toolCategory("Interactive product demo for customers product-hunt marketing"), "Marketing & growth");
  assert.equal(toolCategory("AI API gateway relay for 307 models ($0.0085/image)"), "Model APIs & inference");

  assert.equal(
    selectProductName({ site_name: "GitHub", page_title: "GitHub" }, "Open LLM inference engine for AWS Trainium"),
    "Open LLM inference engine for AWS Trainium",
  );
  assert.equal(
    selectProductName({ site_name: "Example Product", page_title: "Documentation" }, "repo-name"),
    "Example Product",
  );

  assert.equal(hasUsefulDescription("[](https://npm-compare.com/package) [](https://npmjs.com/package)"), false);
  assert.equal(hasUsefulDescription("A coding assistant that edits code, runs tests, and manages tasks."), true);
});

test("githubCandidates uses broad search queries and preserves repo provenance", async () => {
  const urls = [];
  const [candidates, failures, observedRepositories] = await githubCandidates(NOW, {
    fetchGithubJson: async (url) => {
      urls.push(url);
      return {
        items: [
          {
            full_name: "sample/model-router",
            html_url: "https://github.com/sample/model-router",
            homepage: "https://example.com/router",
            description: "A model inference gateway with an OpenAI-compatible API.",
            created_at: NOW.toISOString(),
            updated_at: NOW.toISOString(),
            pushed_at: NOW.toISOString(),
            stargazers_count: 42,
            forks_count: 7,
            topics: ["llm", "inference"],
          },
          {
            full_name: "sample/code-only-lib",
            html_url: "https://github.com/sample/code-only-lib",
            homepage: null,
            description: "A Python inference SDK and local agent runtime.",
            created_at: NOW.toISOString(),
            updated_at: NOW.toISOString(),
            pushed_at: NOW.toISOString(),
            stargazers_count: 90,
            forks_count: 10,
            topics: ["llm", "sdk"],
          },
          {
            full_name: "sample/repo-homepage",
            html_url: "https://github.com/sample/repo-homepage",
            homepage: "https://github.com/sample/repo-homepage#readme",
            description: "An open source inference CLI and tool calling package.",
            created_at: NOW.toISOString(),
            updated_at: NOW.toISOString(),
            pushed_at: NOW.toISOString(),
            stargazers_count: 70,
            forks_count: 8,
            topics: ["llm", "cli"],
          },
        ],
      };
    },
  });

  assert.deepEqual(failures, []);
  assert.equal(urls.length, 5);
  assert.equal(candidates.length, 5);
  assert.equal(candidates[0].source_url, "https://github.com/sample/model-router");
  assert.equal(candidates[0].url, "https://example.com/router");
  assert.equal(candidates[0].homepage_needs_verification, true);
  assert.ok(observedRepositories.includes("sample/code-only-lib"));
  assert.ok(observedRepositories.includes("sample/repo-homepage"));
  assert.ok((new URL(urls[0]).searchParams.get("q") ?? "").includes("pushed:>=2026-08-04"));
});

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

test("hackerNewsCandidates only queries Show HN launches", async () => {
  const urls = [];
  const [candidates, failures] = await hackerNewsCandidates(NOW, {
    fetchPublic: async (url) => {
      urls.push(url);
      return {
        hits: [
          {
            title: "Show HN: Agent Browser Runtime",
            url: "https://example.com/agent-browser",
            objectID: "12345",
            created_at: NOW.toISOString(),
            points: 12,
            num_comments: 4,
            story_text: "An agent browser and tool-calling runtime.",
          },
        ],
      };
    },
  });

  assert.deepEqual(failures, []);
  assert.equal(urls.length, 9);
  assert.equal(candidates[0].name, "Agent Browser Runtime");
  assert.equal(new URL(urls[0]).searchParams.get("tags"), "show_hn");
  assert.equal(candidates[0].source_url, "https://news.ycombinator.com/item?id=12345");
});

test("huggingfaceSpaceCandidates requires real capability description and fetches all 7 task filters", async () => {
  const urls = [];
  const [candidates, failures] = await huggingfaceSpaceCandidates(NOW, {
    fetchPublic: async (url) => {
      urls.push(url);
      return [
        {
          id: "sample/speech-recognition-demo",
          lastModified: NOW.toISOString(),
          likes: 23,
          disabled: false,
          description: null,
          cardData: {
            title: "Speech Recognition Demo",
            short_description: "A speech recognition demo that transcribes audio into searchable text using an open source AI model.",
          },
          tags: ["automatic-speech-recognition", "audio"],
        },
        {
          id: "sample/empty-demo",
          lastModified: NOW.toISOString(),
          likes: 1,
          disabled: false,
          description: null,
          cardData: {},
          tags: ["agents"],
        },
      ];
    },
  });

  assert.deepEqual(failures, []);
  assert.equal(urls.length, 7);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].source_type, "huggingface");
  assert.equal(candidates[0].signals?.likes, 23);
  assert.equal(candidates[0].url, "https://huggingface.co/spaces/sample/speech-recognition-demo");
});

test("fetchPublicJson retries transient failures and never forwards GITHUB_TOKEN", async () => {
  const prevToken = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = "secret-test-token";
  try {
    let calls = 0;
    let seenHeaders;
    const result = await fetchPublicJson("https://huggingface.co/api/spaces", {
      useRunCache: false,
      sleepImpl: async () => undefined,
      fetchImpl: async (_url, init) => {
        calls += 1;
        seenHeaders = init?.headers;
        if (calls === 1) throw new Error("temporary failure");
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });
    assert.deepEqual(result, { ok: true });
    assert.equal(calls, 2);
    assert.equal(seenHeaders.Authorization, undefined);
  } finally {
    if (prevToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = prevToken;
  }
});

test("mergeCandidates deduplicates product URLs and combines cross-source signals", () => {
  const merged = mergeCandidates([
    {
      name: "Model Router",
      description: "A model inference API.",
      url: "https://www.example.com/router?utm_source=github",
      source_url: "https://github.com/sample/router",
      source_type: "github",
      repository_created_at: NOW.toISOString(),
      signals: { stars: 42 },
    },
    {
      name: "Show HN: Model Router",
      description: "A model inference API and gateway product.",
      url: "https://example.com/router#pricing",
      source_url: "https://news.ycombinator.com/item?id=123",
      source_type: "hacker_news",
      published_at: NOW.toISOString(),
      signals: { points: 8, comments: 3 },
    },
  ]);

  assert.equal(merged.length, 1);
  assert.deepEqual(new Set(merged[0].source_types), new Set(["github", "hacker_news"]));
  assert.equal(merged[0].signals?.stars, 42);
  assert.equal(merged[0].signals?.points, 8);
});

test("discoverTools merges cross-source items, drops unreachable Show HN, and protects Hugging Face budget", async () => {
  const verifiedUrls = [];
  const report1 = await discoverTools({
    now: NOW,
    collectGithub: async () => [[{
      name: "Model Router",
      description: "A model inference gateway.",
      url: "https://example.com/router",
      source_url: "https://github.com/sample/router",
      source_type: "github",
      repository_created_at: NOW.toISOString(),
      signals: { stars: 42 },
      homepage_needs_verification: true,
    }], []],
    collectHackerNews: async () => [[{
      name: "Show HN: Model Router",
      description: "A model inference API.",
      url: "https://example.com/router",
      source_url: "https://news.ycombinator.com/item?id=123",
      source_type: "hacker_news",
      published_at: NOW.toISOString(),
      signals: { points: 8 },
    }], []],
    collectHuggingFace: async () => [[], []],
    collectProductHunt: async () => [[], []],
    verifyPage: async (url) => {
      verifiedUrls.push(url);
      return {
        site_name: "Example Router",
        page_title: "Model Router",
        page_description: "A hosted model inference API and routing gateway.",
        canonical: null,
        url: "https://example.com/router",
        verified_at: NOW.toISOString(),
      };
    },
  });
  assert.equal(report1.total, 1);
  assert.equal(report1.items[0].name, "Example Router");
  assert.deepEqual(verifiedUrls, ["https://example.com/router"]);

  const report2 = await discoverTools({
    now: NOW,
    collectGithub: async () => [[], []],
    collectHackerNews: async () => [[{
      name: "Show HN: Agent Tool",
      description: "An agent tool integration.",
      url: "https://example.com/agent-tool",
      source_url: "https://news.ycombinator.com/item?id=456",
      source_type: "hacker_news",
      published_at: NOW.toISOString(),
      signals: { points: 2 },
    }], []],
    collectHuggingFace: async () => [[], []],
    collectProductHunt: async () => [[], []],
    verifyPage: async () => null,
  });
  assert.equal(report2.total, 0);

  const githubFlood = Array.from({ length: 110 }, (_, i) => ({
    name: `Agent Tool ${i}`,
    description: "An AI agent runtime and SDK for tool calling workflows.",
    url: `https://tool-${i}.example.com`,
    source_url: `https://github.com/sample/tool-${i}`,
    source_type: "github",
    repository_created_at: NOW.toISOString(),
    signals: { stars: 500 + i },
    homepage_needs_verification: true,
  }));
  const report3 = await discoverTools({
    now: NOW,
    collectGithub: async () => [githubFlood, []],
    collectHackerNews: async () => [[], []],
    collectHuggingFace: async () => [[{
      name: "MCP Server Studio",
      description: "An interactive MCP server workflow and agent testing Space.",
      url: "https://huggingface.co/spaces/sample/mcp-studio",
      source_url: "https://huggingface.co/spaces/sample/mcp-studio",
      source_type: "huggingface",
      published_at: NOW.toISOString(),
      signals: { likes: 18, topics: ["mcp"] },
      homepage_needs_verification: true,
    }], []],
    collectProductHunt: async () => [[], []],
    verifyPage: async (url) => ({
      site_name: null,
      page_title: url,
      page_description: "An interactive MCP server workflow and agent testing Space.",
      canonical: null,
      url,
      verified_at: NOW.toISOString(),
    }),
  });
  const hfItems = report3.items.filter((item) => item.discovery_sources.some((src) => src.type === "huggingface"));
  assert.equal(hfItems.length, 1);
  assert.equal(hfItems[0].signals.likes, 18);

  const hnFlood = Array.from({ length: 40 }, (_, i) => ({
    name: `Show HN: Agent Tool ${i}`,
    description: "An AI agent workflow integration tool.",
    url: `https://hn-${i}.example.com`,
    source_url: `https://news.ycombinator.com/item?id=${1000 + i}`,
    source_type: "hacker_news",
    published_at: NOW.toISOString(),
    signals: { points: 500 + i, comments: 20 },
  }));
  const report4 = await discoverTools({
    now: NOW,
    collectGithub: async () => [[], []],
    collectHackerNews: async () => [hnFlood, []],
    collectHuggingFace: async () => [[{
      name: "UI Prototype Studio",
      description: "Interactive Figma wireframe and UI design studio Space.",
      url: "https://huggingface.co/spaces/sample/ui-studio",
      source_url: "https://huggingface.co/spaces/sample/ui-studio",
      source_type: "huggingface",
      published_at: NOW.toISOString(),
      signals: { likes: 12, topics: ["image-generation"] },
      homepage_needs_verification: true,
    }], []],
    collectProductHunt: async () => [[], []],
    verifyPage: async (url) => ({
      site_name: null,
      page_title: url,
      page_description: "Verified interactive UI design tool.",
      canonical: null,
      url,
      verified_at: NOW.toISOString(),
    }),
  });
  const hfInFlood = report4.items.filter((item) => item.discovery_sources.some((src) => src.type === "huggingface"));
  assert.equal(hfInFlood.length, 1);

  const report5 = await discoverTools({
    now: NOW,
    collectGithub: async () => [[
      {
        name: "Code Only Fallback",
        description: "An AI agent runtime that fails homepage verification and only has a GitHub repo.",
        url: "https://down.example.com/agent",
        source_url: "https://github.com/sample/code-only-fallback",
        source_type: "github",
        repository_created_at: NOW.toISOString(),
        signals: { stars: 300 },
        homepage_needs_verification: true,
      },
      {
        name: "Redirect To Repo",
        description: "An AI tool whose homepage redirects back to its GitHub repository.",
        url: "https://redirect.example.com/tool",
        source_url: "https://github.com/sample/redirect-to-repo",
        source_type: "github",
        repository_created_at: NOW.toISOString(),
        signals: { stars: 250 },
        homepage_needs_verification: true,
      },
    ], []],
    collectHackerNews: async () => [[], []],
    collectHuggingFace: async () => [[], []],
    collectProductHunt: async () => [[], []],
    verifyPage: async (url) => {
      if (url.includes("redirect.example.com")) {
        return {
          site_name: "GitHub",
          page_title: "GitHub - sample/redirect-to-repo",
          page_description: "Code repository",
          canonical: null,
          url: "https://github.com/sample/redirect-to-repo",
          verified_at: NOW.toISOString(),
        };
      }
      return null;
    },
  });
  assert.equal(report5.total, 0);

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "tool-snapshot-test-"));
  try {
    const snapshotPath = await saveToolSnapshot(
      {
        schema_version: 2,
        generated_at: "2026-12-02T23:30:00Z",
        total: 0,
        sources: [],
        sources_unavailable: [],
        verification_note: "",
        items: [],
      },
      tmpDir,
    );
    assert.ok(snapshotPath.endsWith("2026-12-02.json"));
    const saved = JSON.parse(await fs.readFile(snapshotPath, "utf8"));
    assert.equal(saved.date, "2026-12-02");
    assert.deepEqual(saved.items, []);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("parseProductHuntAtomFeed decodes Atom entries, ignores unsafe URLs, and extracts taglines", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xml:lang="en-US" xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>tag:www.producthunt.com,2005:Post/1341333</id>
    <published>2026-12-01T22:56:55Z</published>
    <link rel="alternate" type="text/html" href="https://www.producthunt.com/products/clipzo"/>
    <title>CLIPZO &amp; Studio</title>
    <content type="html">&lt;p&gt;Animate anything with one sentence&lt;/p&gt;</content>
  </entry>
  <entry>
    <id>tag:www.producthunt.com,2005:Post/999</id>
    <published>2026-12-01T10:00:00Z</published>
    <link rel="alternate" type="text/html" href="javascript:alert(1)"/>
    <title>Bad Scheme</title>
    <content type="html">&lt;p&gt;Unsafe link&lt;/p&gt;</content>
  </entry>
  <entry>
    <id>tag:www.producthunt.com,2005:Post/1000</id>
    <published>2026-12-01T10:00:00Z</published>
    <link rel="alternate" type="text/html" href="https://www.producthunt.com/products/job-board"/>
    <title>AI Job Board</title>
    <content type="html">&lt;p&gt;Job listing board for remote roles&lt;/p&gt;</content>
  </entry>
</feed>`;

  const entries = parseProductHuntAtomFeed(xml, "design-tools", NOW);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].name, "CLIPZO & Studio");
  assert.equal(entries[0].url, "https://producthunt.com/products/clipzo");
  assert.equal(entries[0].description, "Animate anything with one sentence");
  assert.equal(entries[0].source_type, "product_hunt");
  assert.deepEqual(entries[0].signals?.topics, ["product-hunt", "design-tools"]);
});

test("productHuntCandidates fetches Product Hunt category feeds cleanly without hitting redirect links", async () => {
  const fetched = [];
  const [candidates, failures] = await productHuntCandidates(NOW, {
    fetchPublicText: async (url) => {
      fetched.push(url);
      return `<feed xmlns="http://www.w3.org/2005/Atom">
        <entry>
          <published>2026-12-02T01:00:00Z</published>
          <link rel="alternate" href="https://www.producthunt.com/products/brand-flow" />
          <title>BrandFlow AI</title>
          <content type="html">&lt;p&gt;SEO landing page and campaign copy studio&lt;/p&gt;</content>
        </entry>
      </feed>`;
    },
  });
  assert.deepEqual(failures, []);
  assert.ok(fetched.length >= 3);
  assert.ok(fetched.every((url) => url.includes("producthunt.com/feed")));
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].url, "https://producthunt.com/products/brand-flow");
});

test("huggingfaceSpaceCandidates uses sort=trendingScore and accepts interactive media Spaces", async () => {
  const urls = [];
  const [candidates, failures] = await huggingfaceSpaceCandidates(NOW, {
    fetchPublic: async (url) => {
      urls.push(url);
      return [
        {
          id: "studio/face-swap-outpaint",
          lastModified: NOW.toISOString(),
          likes: 95,
          disabled: false,
          description: null,
          cardData: {
            title: "Qwen Image Edit Studio",
            short_description: "Interactive outpaint and image editing playground for designers and visual creators.",
          },
          tags: ["image-editing", "gradio"],
        },
      ];
    },
  });

  assert.deepEqual(failures, []);
  assert.equal(new URL(urls[0]).searchParams.get("sort"), "trendingScore");
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].name, "Qwen Image Edit Studio");
});

test("discoverTools preserves Product Hunt, Show HN, and Hugging Face quotas under mega-star GitHub flood", async () => {
  const githubMegaFlood = Array.from({ length: 120 }, (_, i) => ({
    name: `Mega Agent ${i}`,
    description: "An AI agent runtime and SDK for developer workflows.",
    url: `https://mega-${i}.example.com`,
    source_url: `https://github.com/mega/tool-${i}`,
    source_type: "github",
    repository_created_at: NOW.toISOString(),
    signals: { stars: 50_000 + i },
    homepage_needs_verification: true,
  }));

  const report = await discoverTools({
    now: NOW,
    collectGithub: async () => [githubMegaFlood, []],
    collectHackerNews: async () => [[{
      name: "Show HN: Wireframe Studio",
      description: "Browser UI wireframe and prototype generator.",
      url: "https://wireframe.example.com",
      source_url: "https://news.ycombinator.com/item?id=777",
      source_type: "hacker_news",
      published_at: NOW.toISOString(),
      signals: { points: 5, comments: 2 },
    }], []],
    collectHuggingFace: async () => [[{
      name: "Audio Dubbing Studio",
      description: "Interactive speech synthesis and audio studio.",
      url: "https://huggingface.co/spaces/demo/dubbing",
      source_url: "https://huggingface.co/spaces/demo/dubbing",
      source_type: "huggingface",
      published_at: NOW.toISOString(),
      signals: { likes: 15, topics: ["text-to-speech"] },
      homepage_needs_verification: true,
    }], []],
    collectProductHunt: async () => [[{
      name: "PageCraft AI",
      description: "Landing page copywriting and conversion workflow tool.",
      url: "https://www.producthunt.com/products/pagecraft-ai",
      source_url: "https://www.producthunt.com/products/pagecraft-ai",
      source_type: "product_hunt",
      published_at: NOW.toISOString(),
      signals: { topics: ["product-hunt", "marketing"] },
    }], []],
    verifyPage: async (url) => {
      if (url.includes("wireframe.example.com")) {
        return {
          site_name: "Wireframe Studio",
          page_title: "Wireframe Studio",
          page_description: "Browser UI wireframe and prototype generator for teams.",
          canonical: null,
          url,
          verified_at: NOW.toISOString(),
        };
      }
      if (url.includes("huggingface.co")) return null;
      return {
        site_name: null,
        page_title: url,
        page_description: "An AI agent runtime and SDK for developer workflows.",
        canonical: null,
        url,
        verified_at: NOW.toISOString(),
      };
    },
  });

  const srcTypes = new Set(report.items.flatMap((it) => it.discovery_sources.map((s) => s.type)));
  assert.equal(srcTypes.has("product_hunt"), true);
  assert.equal(srcTypes.has("hacker_news"), true);
  assert.equal(srcTypes.has("huggingface"), true);
  const ph = report.items.find((it) => it.url.includes("producthunt.com/products/pagecraft-ai"));
  assert.equal(ph?.verification.method, "product_hunt_atom_feed");
  assert.equal(ph?.categories[0], "Marketing & growth");
});

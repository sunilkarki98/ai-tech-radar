import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRadarDispatch,
  collectNews,
  getNewsReport,
  mergeNewsAndPapers,
  parseFeedXml,
  validateNewsReport,
} from "../lib/news.ts";

const NOW = new Date("2026-12-04T10:00:00Z");

test("parseFeedXml parses RSS 2.0 and Atom entries, strips HTML, decodes entities, and rejects unsafe links", () => {
  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <item>
      <title>New Model Release &amp; Eval Suite</title>
      <link>https://openai.com/index/new-model</link>
      <pubDate>Thu, 04 Dec 2026 08:00:00 GMT</pubDate>
      <dc:creator>Research Team</dc:creator>
      <description><![CDATA[<p>Faster reasoning with <strong>open weights</strong> &amp; tool use.</p>]]></description>
    </item>
    <item>
      <title>Bad Scheme</title>
      <link>javascript:alert(1)</link>
      <description>Should be skipped.</description>
    </item>
  </channel>
</rss>`;

  const rssItems = parseFeedXml(rss, {
    sourceName: "OpenAI News",
    sourceId: "openai",
    category: "AI Labs",
    sourceUrl: "https://openai.com/news/rss.xml",
  });

  assert.equal(rssItems.length, 1);
  assert.equal(rssItems[0].title, "New Model Release & Eval Suite");
  assert.equal(rssItems[0].url, "https://openai.com/index/new-model");
  assert.equal(rssItems[0].author, "Research Team");
  assert.equal(rssItems[0].summary, "Faster reasoning with open weights & tool use.");
  assert.equal(rssItems[0].category, "AI Labs");

  const atom = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>Running MCP Locally</title>
    <link rel="alternate" type="text/html" href="https://simonwillison.net/2026/Dec/4/mcp/" />
    <published>2026-12-04T06:00:00Z</published>
    <author><name>Simon Willison</name></author>
    <summary>&lt;p&gt;Practical notes on local tool servers.&lt;/p&gt;</summary>
  </entry>
</feed>`;

  const atomItems = parseFeedXml(atom, {
    sourceName: "Simon Willison",
    sourceId: "simon-willison",
    category: "Engineering",
    sourceUrl: "https://simonwillison.net/atom/everything/",
  });

  assert.equal(atomItems.length, 1);
  assert.equal(atomItems[0].url, "https://simonwillison.net/2026/Dec/4/mcp/");
  assert.equal(atomItems[0].author, "Simon Willison");
  assert.equal(atomItems[0].summary, "Practical notes on local tool servers.");
});

test("buildRadarDispatch extracts breakout releases and HF Daily Papers with internal profile links", () => {
  const dispatch = buildRadarDispatch({
    date: "2026-12-04",
    collected_at: "2026-12-04T00:00:00Z",
    total: 2,
    score_max: 65,
    sources_unavailable: [],
    sections: [],
    top_discoveries: [
      {
        title: "mega/established-400k",
        url: "https://github.com/mega/established-400k",
        category: "Established AI projects",
        description: "Legacy mega repo.",
        stars: 400_000,
      },
      {
        title: "kajisho5/ffmpeg-skill",
        url: "https://github.com/kajisho5/ffmpeg-skill",
        category: "New AI projects",
        description: "Local video editor for coding agents.",
        stars: 13708,
        breakout_score: 79,
        latest_release_tag: "v4.39.0",
      },
    ],
    items: [
      {
        title: "kajisho5/ffmpeg-skill",
        url: "https://github.com/kajisho5/ffmpeg-skill",
        category: "New AI projects",
        description: "Local video editor for coding agents.",
        stars: 13708,
        breakout_score: 79,
        latest_release_tag: "v4.39.0",
      },
      {
        title: "Diff4Diff Quantization",
        url: "https://huggingface.co/papers/2611.36272",
        category: "Hugging Face AI papers",
        description: "Low-bit quantization for diffusion transformers.",
        likes: 18,
      },
    ],
  });

  assert.equal(dispatch.length, 2);
  assert.equal(dispatch[0].sourceHref, "https://github.com/kajisho5/ffmpeg-skill");
  assert.equal(dispatch[0].releaseTag, "v4.39.0");
  assert.equal(dispatch[1].kind, "paper");
  assert.equal(dispatch[1].sourceHref, "https://huggingface.co/papers/2611.36272");
});

test("collectNews merges feeds, deduplicates URLs, sorts newest first, and degrades when a feed fails", async () => {
  const report = await collectNews({
    now: NOW,
    feeds: [
      {
        sourceId: "feed-a",
        sourceName: "Hugging Face Blog",
        category: "AI Labs",
        url: "https://huggingface.co/blog/feed.xml",
        kind: "xml",
      },
      {
        sourceId: "feed-b",
        sourceName: "Broken Feed",
        category: "Industry News",
        url: "https://broken.example.com/rss",
        kind: "xml",
      },
    ],
    fetchText: async (url) => {
      if (url.includes("broken")) throw new Error("503 Unavailable");
      return `<rss version="2.0"><channel><item>
        <title>Open Agent Benchmark</title>
        <link>https://huggingface.co/blog/agent-bench</link>
        <pubDate>Fri, 04 Dec 2026 09:00:00 GMT</pubDate>
        <description>Evaluating open agent workflows cleanly.</description>
      </item></channel></rss>`;
    },
  });

  const validated = validateNewsReport(report);
  assert.equal(validated.total, 1);
  assert.deepEqual(validated.sources_unavailable, ["Broken Feed"]);
  assert.equal(validated.items[0].sourceName, "Hugging Face Blog");
});

test("mergeNewsAndPapers brings Hugging Face research papers into the News briefing", () => {
  const newsReport = {
    schema_version: 1,
    generated_at: "2026-12-08T10:00:00Z",
    total: 1,
    sources: [{ id: "openai", name: "OpenAI News", category: "AI Labs", url: "https://openai.com/news/rss.xml", status: "available" }],
    sources_unavailable: [],
    items: [
      {
        id: "openai::https://openai.com/index/post",
        title: "OpenAI Update",
        url: "https://openai.com/index/post",
        summary: "Summary.",
        published_at: "2026-12-08T08:00:00Z",
        sourceId: "openai",
        sourceName: "OpenAI News",
        sourceUrl: "https://openai.com/news/rss.xml",
        category: "AI Labs",
      },
    ],
  };
  const radarReport = {
    date: "2026-12-08",
    collected_at: "2026-12-08T12:00:00Z",
    total: 2,
    score_max: 65,
    sources_unavailable: [],
    top_discoveries: [],
    sections: [],
    items: [
      {
        title: "Test Paper",
        url: "https://huggingface.co/papers/2612.00001",
        category: "Hugging Face AI papers",
        description: "Paper abstract.",
        published_at: "2026-12-08T09:00:00Z",
        points: 42,
        discussion_url: "https://github.com/example/paper-code",
      },
      {
        title: "example/repo",
        url: "https://github.com/example/repo",
        category: "New AI projects",
      },
    ],
  };

  const merged = mergeNewsAndPapers(newsReport, radarReport);
  assert.equal(merged?.total, 2);
  assert.equal(merged?.items[0].category, "Research Papers");
  assert.equal(merged?.items[0].discussionUrl, "https://github.com/example/paper-code");
  assert.equal(merged?.items[1].category, "AI Labs");
});

test("getNewsReport never collects live feeds during the production build phase", async () => {
  // Regression: with a snapshot older than STALE_SNAPSHOT_MS (which is most
  // of the day between daily collections), `next build` used to run the full
  // live feed collection inside the static-export worker and time out.
  const previousPhase = process.env.NEXT_PHASE;
  const originalFetch = globalThis.fetch;
  const fetchCalls = [];
  globalThis.fetch = async (url) => {
    fetchCalls.push(String(url));
    return new Response(JSON.stringify({ error: "offline" }), { status: 500 });
  };
  process.env.NEXT_PHASE = "phase-production-build";
  try {
    const report = await getNewsReport();
    assert.ok(report, "the saved snapshot must still be served during build");
    assert.ok(report.items.length > 0, "saved snapshot should contain items");
    assert.ok(
      fetchCalls.length <= 1,
      `only the bounded remote snapshot lookup is allowed during build, saw ${fetchCalls.length} fetches`,
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (previousPhase === undefined) delete process.env.NEXT_PHASE;
    else process.env.NEXT_PHASE = previousPhase;
  }
});

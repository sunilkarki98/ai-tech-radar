import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRadarItemFromGithubApi,
  buildRadarItemFromGithubAtom,
  extractWebAppSignal,
  isSafePublicHttpUrl,
  parseWatchlistTarget,
} from "../lib/watchlist-checker.ts";
import * as watchlistSecurity from "../lib/watchlist-checker.ts";
import * as watchlistNetwork from "../lib/watchlist-ssrf.server.ts";

test("isSafePublicHttpUrl blocks loopback, private ranges, metadata IPs, and non-HTTP schemes", () => {
  assert.equal(isSafePublicHttpUrl("https://github.com/vercel/ai"), true);
  assert.equal(isSafePublicHttpUrl("https://cursor.com/changelog"), true);
  assert.equal(isSafePublicHttpUrl("http://localhost:3000/feed.xml"), false);
  assert.equal(isSafePublicHttpUrl("http://127.0.0.1/status"), false);
  assert.equal(isSafePublicHttpUrl("http://10.0.0.5/internal"), false);
  assert.equal(isSafePublicHttpUrl("http://192.168.1.10/"), false);
  assert.equal(isSafePublicHttpUrl("http://172.16.4.2/"), false);
  assert.equal(isSafePublicHttpUrl("http://169.254.169.254/latest/meta-data"), false);
  assert.equal(isSafePublicHttpUrl("http://[::1]/"), false);
  assert.equal(isSafePublicHttpUrl("http://[::ffff:a9fe:a9fe]/"), false);
  assert.equal(isSafePublicHttpUrl("http://[::ffff:7f00:1]/"), false);
  assert.equal(isSafePublicHttpUrl("http://[fc00::1]/"), false);
  assert.equal(isSafePublicHttpUrl("http://[fdff:ffff::1]/"), false);
  assert.equal(isSafePublicHttpUrl("http://[fe80::1]/"), false);
  assert.equal(isSafePublicHttpUrl("http://[febf::1]/"), false);
  assert.equal(isSafePublicHttpUrl("http://[2001:db8::1]/"), false);
  assert.equal(isSafePublicHttpUrl("http://[2002::1]/"), false);
  assert.equal(isSafePublicHttpUrl("http://192.0.2.5/"), false);
  assert.equal(isSafePublicHttpUrl("http://198.18.0.1/"), false);
  assert.equal(isSafePublicHttpUrl("http://224.0.0.1/"), false);
  assert.equal(isSafePublicHttpUrl("file:///etc/passwd"), false);
  assert.equal(isSafePublicHttpUrl("javascript:alert(1)"), false);
});

test("isPublicIpAddress allows globally routable IPs and blocks special ranges", () => {
  assert.equal(watchlistSecurity.isPublicIpAddress?.("1.1.1.1"), true);
  assert.equal(watchlistSecurity.isPublicIpAddress?.("2606:4700:4700::1111"), true);
  assert.equal(watchlistSecurity.isPublicIpAddress?.("::ffff:7f00:1"), false);
  assert.equal(watchlistSecurity.isPublicIpAddress?.("fc00::1"), false);
  assert.equal(watchlistSecurity.isPublicIpAddress?.("fdff:ffff::1"), false);
  assert.equal(watchlistSecurity.isPublicIpAddress?.("fe80::1"), false);
  assert.equal(watchlistSecurity.isPublicIpAddress?.("febf::1"), false);
  assert.equal(watchlistSecurity.isPublicIpAddress?.("3fff::1"), false);
  assert.equal(watchlistSecurity.isPublicIpAddress?.("192.0.2.5"), false);
});

test("resolvePublicAddress rejects any private DNS answer before selecting a public address", async () => {
  const publicAnswer = await watchlistNetwork.resolvePublicAddress(
    "safe.example",
    watchlistSecurity.isPublicIpAddress,
    async () => [{ address: "1.1.1.1", family: 4 }],
  );
  assert.deepEqual(publicAnswer, { address: "1.1.1.1", family: 4 });

  await assert.rejects(
    watchlistNetwork.resolvePublicAddress("mixed.example", watchlistSecurity.isPublicIpAddress, async () => [
      { address: "1.1.1.1", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ]),
    /unsafe|private|public/i,
  );
});

test("resolvePublicAddress times out when DNS lookup stalls", async () => {
  await assert.rejects(
    watchlistNetwork.resolvePublicAddress(
      "slow.example",
      watchlistSecurity.isPublicIpAddress,
      () => new Promise((resolve) => setTimeout(
        () => resolve([{ address: "1.1.1.1", family: 4 }]),
        30,
      )),
      5,
    ),
    /DNS lookup timed out/i,
  );
});

test("buildPinnedRequestTarget connects to the vetted IP while preserving Host and TLS SNI", () => {
  const target = watchlistNetwork.buildPinnedRequestTarget(
    "https://safe.example:8443/changelog?q=1",
    { address: "93.184.216.34", family: 4 },
    watchlistSecurity.isPublicIpAddress,
  );

  assert.deepEqual(target, {
    hostname: "93.184.216.34",
    family: 4,
    port: 8443,
    path: "/changelog?q=1",
    hostHeader: "safe.example:8443",
    servername: "safe.example",
  });
});

test("cross-origin redirects drop credentials while same-origin redirects preserve them", () => {
  assert.equal(typeof watchlistNetwork.headersForRedirect, "function");
  const headers = new Headers({
    authorization: "Bearer secret",
    cookie: "session=secret",
    "proxy-authorization": "Basic secret",
    accept: "application/json",
  });

  const sameOrigin = watchlistNetwork.headersForRedirect(
    "https://api.github.com/repos/acme/ai",
    "https://api.github.com/repos/acme/ai/",
    headers,
  );
  assert.equal(sameOrigin.get("authorization"), "Bearer secret");

  const crossOrigin = watchlistNetwork.headersForRedirect(
    "https://api.github.com/repos/acme/ai",
    "https://example.com/redirected",
    headers,
  );
  assert.equal(crossOrigin.get("authorization"), null);
  assert.equal(crossOrigin.get("cookie"), null);
  assert.equal(crossOrigin.get("proxy-authorization"), null);
  assert.equal(crossOrigin.get("accept"), "application/json");
});

test("parseWatchlistTarget classifies GitHub shorthand, GitHub URLs, Hugging Face Spaces, and public web apps", () => {
  assert.deepEqual(parseWatchlistTarget("vercel/ai"), {
    kind: "github",
    owner: "vercel",
    repo: "ai",
    canonicalUrl: "https://github.com/vercel/ai",
  });

  assert.deepEqual(parseWatchlistTarget("https://github.com/ollama/ollama/releases"), {
    kind: "github",
    owner: "ollama",
    repo: "ollama",
    canonicalUrl: "https://github.com/ollama/ollama",
  });

  assert.deepEqual(
    parseWatchlistTarget("https://huggingface.co/spaces/open-llm/leaderboard?tab=main"),
    {
      kind: "huggingface_space",
      owner: "open-llm",
      space: "leaderboard",
      canonicalUrl: "https://huggingface.co/spaces/open-llm/leaderboard",
    },
  );

  assert.deepEqual(parseWatchlistTarget("https://cursor.com/changelog"), {
    kind: "web_app",
    canonicalUrl: "https://cursor.com/changelog",
  });

  assert.equal(parseWatchlistTarget("http://127.0.0.1:8080/changelog"), null);
  assert.equal(parseWatchlistTarget("not a url or repo"), null);
});

test("buildRadarItemFromGithubApi maps repo metadata and published releases cleanly", () => {
  const item = buildRadarItemFromGithubApi({
    repoData: {
      full_name: "vercel/ai",
      html_url: "https://github.com/vercel/ai",
      description: "Build AI-powered applications with TypeScript.",
      stargazers_count: 14500,
      forks_count: 2100,
      language: "TypeScript",
      license: { spdx_id: "Apache-2.0" },
      pushed_at: "2026-12-04T09:15:00Z",
      updated_at: "2026-12-04T09:20:00Z",
      topics: ["ai", "sdk", "typescript"],
    },
    releaseData: {
      tag_name: "ai@4.1.0",
      published_at: "2026-12-04T09:00:00Z",
      html_url: "https://github.com/vercel/ai/releases/tag/ai@4.1.0",
      prerelease: false,
    },
    nowMs: Date.parse("2026-12-04T12:00:00Z"),
  });

  assert.equal(item.title, "vercel/ai");
  assert.equal(item.url, "https://github.com/vercel/ai");
  assert.equal(item.latest_release_tag, "ai@4.1.0");
  assert.equal(item.latest_release_age_days, 0);
  assert.equal(item.release_lookup_status, "found");
  assert.equal(item.stars, 14500);
  assert.equal(item.license, "Apache-2.0");
});

test("extractWebAppSignal extracts RSS/Atom entries or HTML title + alternate feed links", () => {
  const rssResult = extractWebAppSignal({
    url: "https://cursor.com/changelog.xml",
    contentType: "application/rss+xml",
    body: `<?xml version="1.0"?><rss version="2.0"><channel><title>Cursor Changelog</title><item><title>Cursor 0.48 Released</title><link>https://cursor.com/changelog/0-48</link><pubDate>Thu, 04 Dec 2026 08:00:00 GMT</pubDate><description>Faster composer agent edits.</description></item></channel></rss>`,
    lastModifiedHeader: null,
  });

  assert.equal(rssResult.title, "Cursor Changelog");
  assert.equal(rssResult.latestHeadline, "Cursor 0.48 Released");
  assert.equal(rssResult.latestUrl, "https://cursor.com/changelog/0-48");
  assert.ok(rssResult.updatedAt && rssResult.updatedAt.startsWith("2026-12-04"));

  const htmlResult = extractWebAppSignal({
    url: "https://example.ai/changelog",
    contentType: "text/html",
    body: `<html><head><title>Example AI — Product Updates</title><meta name="description" content="Weekly releases for Example AI."><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head><body><h1>Updates</h1></body></html>`,
    lastModifiedHeader: "Thu, 04 Dec 2026 06:00:00 GMT",
  });

  assert.equal(htmlResult.title, "Example AI");
  assert.equal(htmlResult.description, "Weekly releases for Example AI.");
  assert.equal(htmlResult.discoveredFeedUrl, "https://example.ai/feed.xml");
  assert.ok(htmlResult.updatedAt && htmlResult.updatedAt.startsWith("2026-12-04"));
});

test("buildRadarItemFromGithubAtom decodes release tags and commit dates when API is rate-limited", () => {
  const item = buildRadarItemFromGithubAtom({
    owner: "vercel",
    repo: "ai",
    canonicalUrl: "https://github.com/vercel/ai",
    releasesSignal: {
      title: "Release notes from ai",
      description: "",
      updatedAt: "2026-12-04T09:00:00Z",
      latestHeadline: "ai@4.1.0",
      latestUrl: "https://github.com/vercel/ai/releases/tag/ai%404.1.0",
      discoveredFeedUrl: null,
    },
    commitsSignal: {
      title: "Recent Commits to ai:main",
      description: "",
      updatedAt: "2026-12-04T11:30:00Z",
      latestHeadline: "feat: support structured outputs",
      latestUrl: "https://github.com/vercel/ai/commit/abc123",
      discoveredFeedUrl: null,
    },
    nowMs: Date.parse("2026-12-04T12:00:00Z"),
  });

  assert.equal(item.title, "vercel/ai");
  assert.equal(item.latest_release_tag, "ai@4.1.0");
  assert.equal(item.release_lookup_status, "found");
  assert.equal(item.latest_release_age_days, 0);
  assert.equal(item.pushed_at, "2026-12-04T11:30:00Z");
});

test("extractWebAppSignal rejects javascript: and private IP links in feeds", () => {
  const result = extractWebAppSignal({
    url: "https://example.ai/feed.xml",
    contentType: "application/rss+xml",
    body: `<?xml version="1.0"?><rss version="2.0"><channel><title>Example</title><item><title>XSS Attempt</title><link>javascript:alert(1)</link><pubDate>Thu, 04 Dec 2026 08:00:00 GMT</pubDate></item></channel></rss>`,
    lastModifiedHeader: null,
  });
  assert.equal(result.latestUrl, null);

  const privateResult = extractWebAppSignal({
    url: "https://example.ai/feed.xml",
    contentType: "application/rss+xml",
    body: `<?xml version="1.0"?><rss version="2.0"><channel><title>Example</title><item><title>Localhost</title><link>http://127.0.0.1/admin</link></item></channel></rss>`,
    lastModifiedHeader: null,
  });
  assert.equal(privateResult.latestUrl, null);
});

test("BoundedTtlCache evicts expired and least-recently-used entries", () => {
  const cache = new watchlistNetwork.BoundedTtlCache(2, 1000);
  cache.set("a", 1, 100);
  cache.set("b", 2, 100);
  assert.equal(cache.get("a", 200), 1);
  cache.set("c", 3, 200);
  assert.equal(cache.get("b", 200), undefined);
  assert.equal(cache.get("a", 200), 1);
  assert.equal(cache.get("c", 1300), undefined);
});

test("SlidingWindowRateLimiter enforces request caps per window", () => {
  const limiter = new watchlistNetwork.SlidingWindowRateLimiter(2, 1000);
  assert.equal(limiter.check("1.2.3.4", 100).allowed, true);
  assert.equal(limiter.check("1.2.3.4", 200).allowed, true);
  const blocked = limiter.check("1.2.3.4", 300);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
  assert.equal(limiter.check("1.2.3.4", 1200).allowed, true);
});

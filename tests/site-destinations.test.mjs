import assert from "node:assert/strict";
import test from "node:test";
import nextConfig from "../next.config.ts";

test("legacy discovery routes redirect directly to Explore", async () => {
  const redirects = await nextConfig.redirects();
  const bySource = new Map(redirects.map((redirect) => [redirect.source, redirect.destination]));

  assert.equal(bySource.get("/dashboard"), "/explore");
  assert.equal(bySource.get("/open-source-radar"), "/explore");
  assert.equal(bySource.has("/trending"), false);
  assert.equal(bySource.get("/tools"), "/explore");
  assert.equal(bySource.has("/tools/:slug"), false);
  assert.equal(bySource.get("/tools/discovered/:slug"), "/explore");
});

test("legacy Explore trending links redirect to the standalone Trending page", async () => {
  const redirects = await nextConfig.redirects();
  const trendingRedirect = redirects.find(
    (redirect) =>
      redirect.source === "/explore" &&
      Array.isArray(redirect.has) &&
      redirect.has.some((condition) => condition.type === "query" && condition.key === "view" && condition.value === "trending"),
  );

  assert.ok(trendingRedirect, "expected an /explore?view=trending redirect");
  assert.equal(trendingRedirect.destination, "/trending");
});

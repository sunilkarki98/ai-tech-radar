import assert from "node:assert/strict";
import test from "node:test";
import nextConfig from "../next.config.ts";

test("legacy discovery routes redirect directly to Explore", async () => {
  const redirects = await nextConfig.redirects();
  const bySource = new Map(redirects.map((redirect) => [redirect.source, redirect.destination]));

  assert.equal(bySource.get("/dashboard"), "/explore");
  assert.equal(bySource.get("/open-source-radar"), "/explore");
  assert.equal(bySource.get("/trending"), "/explore?view=trending");
  assert.equal(bySource.get("/tools"), "/explore");
  assert.equal(bySource.has("/tools/:slug"), false);
  assert.equal(bySource.get("/tools/discovered/:slug"), "/explore");
});

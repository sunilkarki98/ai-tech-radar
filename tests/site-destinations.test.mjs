import assert from "node:assert/strict";
import test from "node:test";
import nextConfig from "../next.config.ts";

test("dashboard redirects directly to Explore", async () => {
  const redirects = await nextConfig.redirects();
  const dashboardRedirect = redirects.find((redirect) => redirect.source === "/dashboard");

  assert.equal(dashboardRedirect?.destination, "/explore");
});

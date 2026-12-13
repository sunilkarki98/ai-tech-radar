import assert from "node:assert/strict";
import test from "node:test";

const mod = await import("../lib/route-search-params.ts").catch(() => null);

test("getRouteSearchParam returns string value for single value", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getRouteSearchParam({ q: "search term" }, "q"), "search term");
});

test("getRouteSearchParam returns first value for array", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getRouteSearchParam({ tags: ["a", "b", "c"] }, "tags"), "a");
});

test("getRouteSearchParam returns null for missing key", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getRouteSearchParam({}, "missing"), null);
});

test("getRouteSearchParam returns null for undefined value", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getRouteSearchParam({ q: undefined }, "q"), null);
});

test("getRouteSearchParam returns null for empty array", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getRouteSearchParam({ tags: [] }, "tags"), null);
});

test("getRouteSearchParam returns empty string for array with empty first element (?? does not coerce empty string)", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getRouteSearchParam({ tags: ["", "b"] }, "tags"), "");
});

test("getRouteSearchParam returns empty string for empty string value", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getRouteSearchParam({ q: "" }, "q"), "");
});
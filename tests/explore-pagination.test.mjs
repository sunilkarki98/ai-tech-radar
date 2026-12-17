import assert from "node:assert/strict";
import test from "node:test";

const paginationModule = await import("../lib/explore-pagination.ts").catch(() => null);

test("parseExplorePagination falls back safely for non-numeric and invalid values", () => {
  assert.ok(paginationModule, "explore-pagination helper should exist");
  assert.deepEqual(
    paginationModule.parseExplorePagination(new URLSearchParams("page=abc&pageSize=NaN")),
    { page: 1, pageSize: 50 },
  );
  assert.deepEqual(
    paginationModule.parseExplorePagination(new URLSearchParams("page=-4&pageSize=0")),
    { page: 1, pageSize: 1 },
  );
  assert.deepEqual(
    paginationModule.parseExplorePagination(new URLSearchParams("page=3&pageSize=1000")),
    { page: 3, pageSize: 100 },
  );
  assert.deepEqual(
    paginationModule.parseExplorePagination(new URLSearchParams("page=2.9&pageSize=12.8")),
    { page: 2, pageSize: 12 },
  );
});

test("normalizeExplorePagination sanitizes direct callers and keeps finite values", () => {
  assert.ok(paginationModule, "explore-pagination helper should exist");
  assert.deepEqual(paginationModule.normalizeExplorePagination(Number.NaN, Number.NaN), {
    page: 1,
    pageSize: 50,
  });
  assert.deepEqual(paginationModule.normalizeExplorePagination(Number.POSITIVE_INFINITY, -10), {
    page: 1,
    pageSize: 1,
  });
  assert.deepEqual(paginationModule.normalizeExplorePagination(4, 200), {
    page: 4,
    pageSize: 100,
  });
});

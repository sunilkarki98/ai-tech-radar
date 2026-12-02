import assert from "node:assert/strict";
import test from "node:test";
import { collapsePossibleDuplicates } from "../lib/duplicate-review.ts";

const item = (title, group) => ({
  title,
  url: `https://github.com/${title}`,
  category: "New AI projects",
  ...(group ? {
    duplicate_review: {
      group,
      reason: "Similar repository name and description.",
      related_repositories: [],
    },
  } : {}),
});

test("keeps the first ranked representative and preserves unrelated discoveries", () => {
  const results = collapsePossibleDuplicates([
    item("owner/primary", "possible-duplicate-1"),
    item("owner/copy-a", "possible-duplicate-1"),
    item("owner/unique"),
    item("owner/copy-b", "possible-duplicate-1"),
    item("other/cluster", "possible-duplicate-2"),
  ]);

  assert.deepEqual(results.map((entry) => entry.title), [
    "owner/primary",
    "owner/unique",
    "other/cluster",
  ]);
});

test("does not collapse repositories without duplicate-review metadata", () => {
  const results = collapsePossibleDuplicates([
    item("owner/one"),
    item("owner/two"),
  ]);

  assert.equal(results.length, 2);
});

test("does not mutate the original report items", () => {
  const source = [
    item("owner/primary", "group-1"),
    item("owner/related", "group-1"),
  ];
  collapsePossibleDuplicates(source);

  assert.equal(source.length, 2);
});

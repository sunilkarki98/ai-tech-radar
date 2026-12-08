import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const projectSlugModule = await import("../lib/project-slug.ts");

test("gives distinct tools with the same name stable, unique detail slugs", () => {
  const tools = [
    { name: "Example Space", url: "https://huggingface.co/spaces/first/example" },
    { name: "Example Space", url: "https://huggingface.co/spaces/second/example" },
    { name: "Example Space", url: "https://huggingface.co/spaces/second/example" },
    { name: "Different Tool", url: "https://tools.example/different" },
  ];

  assert.equal(typeof projectSlugModule.getDiscoveredToolSlugMap, "function");
  const slugMap = projectSlugModule.getDiscoveredToolSlugMap(tools);
  const firstSlug = slugMap.get(tools[0].url);
  const secondSlug = slugMap.get(tools[1].url);

  assert.equal(firstSlug, "example-space");
  assert.notEqual(secondSlug, firstSlug);
  assert.match(secondSlug, /^example-space--[a-z0-9-]+$/);
  assert.equal(slugMap.get(tools[2].url), secondSlug);
  assert.equal(new Set(slugMap.values()).size, 3);

  const reorderedSlugMap = projectSlugModule.getDiscoveredToolSlugMap([...tools].reverse());
  for (const url of new Set(tools.map(({ url }) => url))) {
    assert.equal(reorderedSlugMap.get(url), slugMap.get(url));
  }

  const suffixCollidingSlug = slugMap.get(tools[1].url);
  const overlappingGroups = [
    ...tools.slice(0, 2),
    { name: suffixCollidingSlug, url: "https://tools.example/overlap-first" },
    { name: suffixCollidingSlug, url: "https://tools.example/overlap-second" },
  ];
  const overlapMap = projectSlugModule.getDiscoveredToolSlugMap(overlappingGroups);
  const reorderedOverlapMap = projectSlugModule.getDiscoveredToolSlugMap([...overlappingGroups].reverse());
  for (const url of new Set(overlappingGroups.map(({ url }) => url))) {
    assert.equal(reorderedOverlapMap.get(url), overlapMap.get(url));
  }
  assert.equal(new Set(overlapMap.values()).size, 4);
});

test("keeps every distinct checked-in tool URL reachable by a unique detail slug", async () => {
  const report = JSON.parse(await readFile(new URL("../reports/tools.json", import.meta.url), "utf8"));
  const tools = report.items;
  const slugMap = projectSlugModule.getDiscoveredToolSlugMap(tools);
  const uniqueUrls = [...new Set(tools.map(({ url }) => url))];

  assert.ok(uniqueUrls.length > 0);
  assert.equal(new Set(uniqueUrls.map((url) => slugMap.get(url))).size, uniqueUrls.length);
});

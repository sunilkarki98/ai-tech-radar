import assert from "node:assert/strict";
import test from "node:test";
import { buildCatalogEntities } from "../lib/entities.ts";

const popularity = await import("../lib/popularity.ts").catch(() => null);

function makeEntity(overrides) {
  return {
    id: "entity",
    slug: "entity",
    title: "Entity",
    description: "",
    kinds: ["repos"],
    category: "Tools",
    sourceHref: "https://example.com/entity",
    updatedAt: "2026-12-13",
    licenseStatus: "unknown",
    hostingModes: [],
    costTier: "unknown",
    costLabel: "Unknown",
    tasks: [],
    capabilities: [],
    ...overrides,
  };
}

test("getEntityPopularity uses cumulative metrics for apps and repos", () => {
  assert.ok(popularity, "popularity helper should exist");
  assert.deepEqual(popularity.getEntityPopularity(makeEntity({ kinds: ["repos"], stars: 498105 })), {
    value: 498105,
    kind: "stars",
  });
  assert.deepEqual(popularity.getEntityPopularity(makeEntity({ kinds: ["apps"], stars: 214035, likes: 900 })), {
    value: 214035,
    kind: "stars",
  });
  assert.deepEqual(popularity.getEntityPopularity(makeEntity({ kinds: ["apps"], likes: 500 })), {
    value: 500,
    kind: "likes",
  });
  assert.deepEqual(popularity.getEntityPopularity(makeEntity({ kinds: ["apps"], points: 420 })), {
    value: 420,
    kind: "points",
  });
  assert.equal(popularity.getEntityPopularity(makeEntity({ kinds: ["apps"], stars: 0, likes: 0 })), null);
});

test("getEntityPopularity uses all-time downloads for Hugging Face models and excludes OpenRouter", () => {
  assert.ok(popularity, "popularity helper should exist");
  assert.deepEqual(
    popularity.getEntityPopularity(makeEntity({
      kinds: ["models"],
      modelSource: "huggingface",
      downloads: 148364601,
      downloadsAllTime: 4417287221,
      likes: 5916,
    })),
    { value: 4417287221, kind: "downloads" },
  );
  assert.deepEqual(
    popularity.getEntityPopularity(makeEntity({
      kinds: ["models"],
      modelSource: "huggingface",
      downloads: 148364601,
    })),
    { value: 148364601, kind: "downloads" },
  );
  assert.deepEqual(
    popularity.getEntityPopularity(makeEntity({
      kinds: ["models"],
      modelSource: "huggingface",
      likes: 5916,
    })),
    { value: 5916, kind: "likes" },
  );
  assert.equal(
    popularity.getEntityPopularity(makeEntity({
      kinds: ["models"],
      modelSource: "openrouter",
      tokens: "123456",
      likes: 10,
    })),
    null,
  );
});

test("rankEntitiesByPopularity groups by kind, ranks within each group, and sorts unranked last", () => {
  assert.ok(popularity, "popularity helper should exist");
  const ranked = popularity.rankEntitiesByPopularity([
    makeEntity({ id: "model:hf:small", kinds: ["models"], modelSource: "huggingface", title: "small-model", downloadsAllTime: 100 }),
    makeEntity({ id: "model:or:one", kinds: ["models"], modelSource: "openrouter", title: "openrouter-model", tokens: "999999" }),
    makeEntity({ id: "repo:a", kinds: ["repos"], title: "repo-a", stars: 50 }),
    makeEntity({ id: "app:one", kinds: ["apps"], title: "app-one", stars: 500 }),
    makeEntity({ id: "repo:b", kinds: ["repos"], title: "repo-b", stars: 400 }),
    makeEntity({ id: "repo:tie", kinds: ["repos"], title: "Alpha", stars: 50 }),
    makeEntity({ id: "app:merged", kinds: ["apps", "repos"], title: "merged-app", stars: 900 }),
    makeEntity({ id: "model:hf:big", kinds: ["models"], modelSource: "huggingface", title: "big-model", downloadsAllTime: 900 }),
  ]);

  assert.deepEqual(
    ranked.map((item) => [item.group, item.entry.id, item.rank]),
    [
      ["repos", "repo:b", 1],
      ["repos", "repo:tie", 2],
      ["repos", "repo:a", 3],
      ["apps", "app:merged", 1],
      ["apps", "app:one", 2],
      ["models", "model:hf:big", 1],
      ["models", "model:hf:small", 2],
      ["models", "model:or:one", null],
    ],
  );
});

test("sortEntitiesByPopularity ranks a single-type list together with ties broken by title", () => {
  assert.ok(popularity, "popularity helper should exist");
  const ranked = popularity.sortEntitiesByPopularity([
    makeEntity({ id: "b", kinds: ["apps", "repos"], title: "Beta", stars: 100 }),
    makeEntity({ id: "a", kinds: ["repos"], title: "Alpha", stars: 100 }),
    makeEntity({ id: "no-stars", kinds: ["repos"], title: "Zeta" }),
    makeEntity({ id: "c", kinds: ["repos"], title: "Gamma", stars: 300 }),
  ]);

  assert.deepEqual(
    ranked.map((item) => [item.entry.id, item.rank]),
    [
      ["c", 1],
      ["a", 2],
      ["b", 3],
      ["no-stars", null],
    ],
  );
});

test("buildCatalogEntities exposes all-time downloads from the latest model observation", () => {
  const entities = buildCatalogEntities({
    modelTrends: [
      {
        name: "sentence-transformers/all-MiniLM-L6-v2",
        url: "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2",
        pipeline_tag: "sentence-similarity",
        description: null,
        downloads_30d: 148364601,
        likes: 5916,
        tags: ["sentence-transformers"],
        first_observed: "2026-12-07",
        latest_observed: "2026-12-13",
        observations: [
          { date: "2026-12-12", downloads: 4412930939 },
          { date: "2026-12-13", downloads: 4417287221 },
        ],
        change_7d: null,
        change_30d: null,
      },
      {
        name: "org/no-observations",
        url: "https://huggingface.co/org/no-observations",
        pipeline_tag: null,
        description: null,
        downloads_30d: 500,
        likes: 5,
        tags: [],
        first_observed: "2026-12-07",
        latest_observed: "2026-12-13",
        observations: [],
        change_7d: null,
        change_30d: null,
      },
    ],
  });

  const minilm = entities.find((entry) => entry.id === "model:hf:https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2");
  assert.ok(minilm);
  assert.equal(minilm.downloadsAllTime, 4417287221);
  assert.equal(minilm.downloads, 148364601);

  const noObs = entities.find((entry) => entry.id === "model:hf:https://huggingface.co/org/no-observations");
  assert.ok(noObs);
  assert.equal(noObs.downloadsAllTime, undefined);
});

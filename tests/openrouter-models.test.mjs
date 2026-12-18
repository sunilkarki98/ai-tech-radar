import assert from "node:assert/strict";
import test from "node:test";
import {
  buildOpenRouterModelIndex,
  lookupOpenRouterModelMetadata,
} from "../lib/openrouter-models.ts";

test("buildOpenRouterModelIndex matches historical usage slugs through canonical_slug", () => {
  const index = buildOpenRouterModelIndex({
    data: [
      {
        id: "deepseek/deepseek-v4.1-flash-1017:batch",
        canonical_slug: "deepseek/deepseek-v4.1-flash-20261017",
        name: "DeepSeek: DeepSeek V4.1 Flash 1017 (batch)",
        description: "Batch model.",
        pricing: { prompt: "0.000000035", completion: "0.000000149" },
      },
      {
        id: "deepseek/deepseek-v4.1-flash-1017",
        canonical_slug: "deepseek/deepseek-v4.1-flash-20261017",
        name: "DeepSeek: DeepSeek V4.1 Flash 1017",
        description: "A multimodal model built for coding and reasoning.",
        context_length: 1048576,
        pricing: { prompt: "0.00000015", completion: "0.0000006" },
      },
      {
        id: "unrelated/model",
        canonical_slug: "unrelated/model-20261201",
        name: "Unrelated model",
      },
    ],
  });

  const dated = lookupOpenRouterModelMetadata(index, "deepseek/deepseek-v4.1-flash-20261017");
  assert.equal(dated?.description, "A multimodal model built for coding and reasoning.");
  assert.equal(dated?.context_length, 1048576);
  assert.deepEqual(dated?.pricing, { prompt_per_million: 0.15, completion_per_million: 0.6 });

  const live = lookupOpenRouterModelMetadata(index, "deepseek/deepseek-v4.1-flash-1017");
  assert.equal(live?.description, "A multimodal model built for coding and reasoning.");

  const batch = lookupOpenRouterModelMetadata(index, "deepseek/deepseek-v4.1-flash-1017:batch");
  assert.equal(batch?.description, "Batch model.");
  assert.deepEqual(batch?.pricing, { prompt_per_million: 0.035, completion_per_million: 0.149 });

  assert.equal(lookupOpenRouterModelMetadata(index, "owner/missing"), undefined);
});

test("buildOpenRouterModelIndex ignores malformed and unrelated catalogue entries", () => {
  assert.equal(buildOpenRouterModelIndex({ data: [null, {}, { id: "invalid" }] }).size, 0);
  assert.equal(buildOpenRouterModelIndex({ data: "not-an-array" }).size, 0);
});

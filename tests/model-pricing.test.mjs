import assert from "node:assert/strict";
import test from "node:test";
import {
  formatContextWindow,
  formatModelPricing,
  formatModelPricingDetail,
  hasModelPricing,
  isFreeModelPricing,
} from "../lib/model-pricing.ts";
import { buildCatalogEntities } from "../lib/entities.ts";

test("context windows format compactly", () => {
  assert.equal(formatContextWindow(1048576), "1M");
  assert.equal(formatContextWindow(1000000), "1M");
  assert.equal(formatContextWindow(524288), "524K");
  assert.equal(formatContextWindow(131072), "131K");
  assert.equal(formatContextWindow(32768), "32.8K");
  assert.equal(formatContextWindow(4000), "4K");
  assert.equal(formatContextWindow(512), "512");
  assert.equal(formatContextWindow(undefined), null);
  assert.equal(formatContextWindow(0), null);
});

test("model pricing labels cover free, token, and request pricing", () => {
  assert.equal(formatModelPricing({ prompt_per_million: 0, completion_per_million: 0 }), "Free");
  assert.equal(
    formatModelPricing({ prompt_per_million: 0.1, completion_per_million: 0.4 }),
    "$0.10 / $0.40 per 1M",
  );
  assert.equal(
    formatModelPricing({ prompt_per_million: 0.029, completion_per_million: 0.175 }),
    "$0.029 / $0.175 per 1M",
  );
  assert.equal(
    formatModelPricing({ prompt_per_million: 5.5, completion_per_million: 15 }),
    "$5.50 / $15.00 per 1M",
  );
  assert.equal(formatModelPricing({ prompt_per_million: 0.1 }), "$0.10 input / 1M");
  assert.equal(formatModelPricing({ request: 0.1 }), "$0.10 per request");
  assert.equal(formatModelPricing(undefined), null);

  assert.equal(
    formatModelPricingDetail({ prompt_per_million: 0, completion_per_million: 0 }),
    "$0 input / $0 output per 1M tokens",
  );
  assert.equal(
    formatModelPricingDetail({ prompt_per_million: 0.1, completion_per_million: 0.4 }),
    "$0.10 input / $0.40 output per 1M tokens",
  );

  assert.equal(isFreeModelPricing({ prompt_per_million: 0, completion_per_million: 0 }), true);
  assert.equal(isFreeModelPricing({ prompt_per_million: 0, completion_per_million: 0.1 }), false);
  assert.equal(isFreeModelPricing({ prompt_per_million: 0, completion_per_million: 0, request: 0.1 }), false);
  assert.equal(hasModelPricing({}), false);
});

test("buildCatalogEntities carries OpenRouter context and pricing into entities and cost tiers", () => {
  const report = {
    schema_version: 1,
    generated_at: "2026-12-16T00:00:00Z",
    status: "available",
    as_of: "2026-12-16T00:00:00Z",
    errors: [],
    apps: {},
    models: {
      week: {
        start_date: "2026-12-10",
        end_date: "2026-12-16",
        as_of: "2026-12-16T00:00:00Z",
        rows: [
          {
            id: "deepseek/deepseek-v4.1-flash-20261017",
            name: "deepseek/deepseek-v4.1-flash-20261017",
            url: "https://openrouter.ai/deepseek/deepseek-v4.1-flash-20261017",
            description: "DeepSeek V4.1 Flash model summary.",
            rank: 1,
            total_tokens: "304488287546290",
            context_length: 1048576,
            pricing: { prompt_per_million: 0.1, completion_per_million: 0.4 },
          },
          {
            id: "nvidia/nemotron-3.5-super-vl-20261015:free",
            name: "nvidia/nemotron-3.5-super-vl-20261015:free",
            url: "https://openrouter.ai/nvidia/nemotron-3.5-super-vl-20261015%3Afree",
            rank: 2,
            total_tokens: "1000000000000",
            context_length: 1000000,
            pricing: { prompt_per_million: 0, completion_per_million: 0 },
          },
        ],
      },
    },
    app_attribution: null,
    model_attribution: null,
  };

  const entities = buildCatalogEntities({ openRouterTrends: report });
  const paid = entities.find((entity) => entity.id.includes("deepseek-v4.1-flash"));
  const free = entities.find((entity) => entity.id.includes("nemotron-3.5-super-vl"));
  assert.ok(paid);
  assert.equal(paid.description, "DeepSeek V4.1 Flash model summary.");
  assert.equal(paid.contextLength, 1048576);
  assert.deepEqual(paid.pricing, { prompt_per_million: 0.1, completion_per_million: 0.4 });
  assert.equal(paid.costTier, "paid");
  assert.equal(paid.costLabel, "Paid");

  assert.ok(free);
  assert.equal(free.contextLength, 1000000);
  assert.equal(free.costTier, "free_tier");
  assert.equal(free.costLabel, "Free tier available");
});

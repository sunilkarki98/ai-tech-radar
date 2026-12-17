import assert from "node:assert/strict";
import test from "node:test";
import { extractHuggingFaceModelDescription } from "../scripts/shared/text.ts";
import { fillHuggingFaceModelDescriptions } from "../scripts/collect-models.ts";
import { buildCatalogEntities } from "../lib/entities.ts";

test("extractHuggingFaceModelDescription reads model-card prose past frontmatter, badges, and metadata", () => {
  const summary = extractHuggingFaceModelDescription(`---
license: apache-2.0
pipeline_tag: image-text-to-text
---

# Example Model

<a href="https://example.com"><img alt="Chat" src="https://example.com/badge.svg"></a>

**Model Name:** Example Model
**Paper:** [arXiv](https://arxiv.org/abs/2612.01234)
**Project Page:** [https://example.com/demo](https://example.com/demo)

## Introduction

Example Model is a compact vision-language model that reads screenshots and answers questions about them locally. It supports quantized inference on consumer GPUs.

## Usage

\`\`\`python
model = load_model()
\`\`\`
`);
  assert.ok(summary);
  assert.ok(summary.startsWith("Example Model is a compact vision-language model that reads screenshots"));
  assert.equal(summary.includes("pipeline_tag"), false);
  assert.equal(summary.includes("Model Name"), false);
  assert.equal(summary.includes("arxiv.org"), false);
  assert.equal(summary.includes("load_model"), false);
});

test("extractHuggingFaceModelDescription uses frontmatter descriptions and skips boilerplate", () => {
  const fromFrontmatter = extractHuggingFaceModelDescription(`---
license: mit
description: A lightweight speech model for local transcription.
---
# Speech Model`);
  assert.equal(fromFrontmatter, "A lightweight speech model for local transcription.");

  const fromBoilerplate = extractHuggingFaceModelDescription(`---
license: apache-2.0
---

# Chronos

**Update Jun 5, 2026:** Try the new hosted deployment guide for batch forecasting.

**Chronos-2** is a compact time-series foundation model for zero-shot forecasting across many domains.
`);
  assert.equal(
    fromBoilerplate,
    "Chronos-2 is a compact time-series foundation model for zero-shot forecasting across many domains.",
  );

  const colonEnding = extractHuggingFaceModelDescription(
    "# Model\n\nModel highlights include the following key enhancements:\n\n- Fast decoding\n",
  );
  assert.equal(colonEnding, "Model highlights include the following key enhancements.");

  assert.equal(extractHuggingFaceModelDescription(""), null);
  assert.equal(extractHuggingFaceModelDescription("# Model\n\nComing soon."), null);
});

test("fillHuggingFaceModelDescriptions only fetches missing cards and tolerates gated models", async () => {
  const items = [
    {
      id: "org/with-card",
      url: "https://huggingface.co/org/with-card",
      downloads: 10,
      downloadsAllTime: 100,
      likes: 1,
      pipeline_tag: "text-generation",
      description: null,
      tags: [],
    },
    {
      id: "org/existing",
      url: "https://huggingface.co/org/existing",
      downloads: 10,
      downloadsAllTime: 100,
      likes: 1,
      pipeline_tag: null,
      description: "Already curated.",
      tags: [],
    },
    {
      id: "org/gated",
      url: "https://huggingface.co/org/gated",
      downloads: 10,
      downloadsAllTime: 100,
      likes: 1,
      pipeline_tag: null,
      description: null,
      tags: [],
    },
  ];
  const requested = [];
  const fetchText = async (url) => {
    requested.push(url);
    if (url.includes("/org/gated/")) throw new Error("HTTP 401");
    return `---
license: mit
---
# Card

This model turns short prompts into structured JSON for local agent workflows and tests.
`;
  };
  const enriched = await fillHuggingFaceModelDescriptions(items, fetchText, 2);
  assert.deepEqual(requested.sort(), [
    "https://huggingface.co/org/gated/raw/main/README.md",
    "https://huggingface.co/org/with-card/raw/main/README.md",
  ]);
  assert.equal(
    enriched[0].description,
    "This model turns short prompts into structured JSON for local agent workflows and tests.",
  );
  assert.equal(enriched[1].description, "Already curated.");
  assert.equal(enriched[2].description, null);
  assert.equal(items[0].description, null);
});

test("buildCatalogEntities maps descriptions from Hugging Face and OpenRouter models", () => {
  const entities = buildCatalogEntities({
    modelTrends: [
      {
        name: "org/hf-model",
        url: "https://huggingface.co/org/hf-model",
        pipeline_tag: "text-generation",
        description: "HF model-card summary.",
        downloads_30d: 1200,
        likes: 4,
        tags: ["transformers"],
        first_observed: "2026-12-10",
        latest_observed: "2026-12-16",
        observations: [],
        change_7d: null,
        change_30d: null,
      },
    ],
    openRouterTrends: {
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
              id: "org/or-model",
              name: "org/or-model",
              url: "https://openrouter.ai/org/or-model",
              description: "OpenRouter model-card summary.",
              rank: 1,
              total_tokens: "123000",
              context_length: 128000,
              pricing: { prompt_per_million: 1, completion_per_million: 2, request: 0.01 },
            },
            {
              id: "org/fallback-model",
              name: "org/fallback-model",
              url: "https://openrouter.ai/org/fallback-model",
              rank: 2,
              total_tokens: "456000",
            },
          ],
        },
      },
      app_attribution: null,
      model_attribution: null,
    },
  });

  const hf = entities.find((entity) => entity.modelSource === "huggingface");
  assert.equal(hf?.description, "HF model-card summary.");
  const openRouter = entities.find((entity) => entity.id === "model:or:org/or-model");
  assert.equal(openRouter?.description, "OpenRouter model-card summary.");
  const fallback = entities.find((entity) => entity.id === "model:or:org/fallback-model");
  assert.equal(fallback?.description, "API model by org routed on OpenRouter.");
});

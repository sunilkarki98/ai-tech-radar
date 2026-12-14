import assert from "node:assert/strict";
import test from "node:test";
import { buildCatalogEntities, catalogEntityToSavedModel, findCatalogEntityBySlug } from "../lib/entities.ts";

test("buildCatalogEntities merges app+repo overlaps via repo url and homepage, excludes papers, and assigns unique slugs", () => {
  const entities = buildCatalogEntities({
    tools: [
      {
        name: "n8n",
        description: "Workflow automation platform.",
        url: "https://n8n.io",
        categories: ["Agent tools & integrations"],
        published_at: "2026-12-08T10:00:00Z",
        discovery_sources: [{ type: "github", url: "https://github.com/n8n-io/n8n" }],
        source_urls: ["https://github.com/n8n-io/n8n"],
        signals: { stars: 214000, updated_at: "2026-12-08T10:00:00Z" },
        verification: { status: "verified", method: "public_product_page_http", verified_at: "2026-12-08T12:00:00Z" },
      },
      {
        name: "Cursor",
        description: "AI code editor.",
        url: "https://cursor.com",
        categories: ["Developer tools & infrastructure"],
        published_at: "2026-12-07T10:00:00Z",
        discovery_sources: [{ type: "product_hunt", url: "https://cursor.com" }],
        verification: { status: "verified", method: "product_hunt_atom_feed", verified_at: "2026-12-07T12:00:00Z" },
      },
      {
        name: "Cursor",
        description: "Duplicate name product for collision test.",
        url: "https://cursor-other.example.com",
        categories: ["Developer tools & infrastructure"],
        published_at: "2026-12-06T10:00:00Z",
        discovery_sources: [{ type: "web", url: "https://cursor-other.example.com" }],
        verification: { status: "verified", method: "public_product_page_http", verified_at: "2026-12-06T12:00:00Z" },
      },
    ],
    items: [
      {
        title: "n8n-io/n8n",
        url: "https://github.com/n8n-io/n8n",
        category: "AI agent ecosystem",
        description: "Workflow automation.",
        stars: 214000,
        pushed_at: "2026-12-09T09:00:00Z",
      },
      {
        title: "Sample HF Paper",
        url: "https://huggingface.co/papers/2612.01234",
        category: "Hugging Face AI papers",
        description: "Paper summary.",
      },
    ],
    modelTrends: [
      {
        name: "meta-llama/Llama-3.3-70B",
        url: "https://huggingface.co/meta-llama/Llama-3.3-70B",
        pipeline_tag: "text-generation",
        description: null,
        downloads_30d: 1500000,
        likes: 2100,
        tags: ["text-generation"],
        first_observed: "2026-12-01",
        latest_observed: "2026-12-09",
        observations: [],
        change_7d: null,
        change_30d: null,
      },
    ],
    openRouterTrends: {
      schema_version: 1,
      generated_at: "2026-12-09T00:00:00Z",
      status: "available",
      as_of: "2026-12-09T00:00:00Z",
      errors: [],
      apps: {},
      models: {
        day: {
          start_date: "2026-12-08",
          end_date: "2026-12-09",
          as_of: "2026-12-09T00:00:00Z",
          rows: [
            {
              id: "deepseek/deepseek-v4",
              name: "deepseek/deepseek-v4",
              url: "https://openrouter.ai/deepseek/deepseek-v4",
              rank: 1,
              total_tokens: "304500000000",
              growth_percent: 283.8,
            },
          ],
        },
      },
      app_attribution: null,
      model_attribution: null,
    },
  });

  // 3 apps (n8n merged with repo) + 2 models; paper excluded
  assert.equal(entities.length, 5);
  assert.equal(entities.some((e) => e.sourceHref.includes("/papers/")), false);

  const n8n = entities.find((e) => e.title === "n8n");
  assert.ok(n8n);
  assert.deepEqual(n8n.kinds, ["apps", "repos"]);
  assert.equal(n8n.licenseStatus, "open_source");
  assert.equal(n8n.repoSourceHref, "https://github.com/n8n-io/n8n");
  assert.equal(n8n.updatedAt, "2026-12-09T09:00:00Z");

  const slugs = new Set(entities.map((e) => e.slug));
  assert.equal(slugs.size, entities.length);

  assert.equal(findCatalogEntityBySlug(entities, n8n.slug)?.id, n8n.id);
  assert.equal(n8n.costTier, "freemium");
  assert.ok(n8n.enrichment?.pricingNote.includes("n8n.io"));
  assert.ok(n8n.tasks.includes("automation"));

  const llama = entities.find((e) => e.title.includes("Llama"));
  assert.equal(llama?.costTier, "open_source_free");

  const unenrichedApp = entities.find((e) => e.title === "Cursor");
  assert.equal(unenrichedApp?.costTier, "unknown");
  assert.equal(unenrichedApp?.enrichment, undefined);
});


test("OpenRouter model catalogue metadata enriches profiles without changing existing slugs", () => {
  const entities = buildCatalogEntities({
    openRouterTrends: {
      schema_version: 1,
      generated_at: "2026-12-14T00:00:00Z",
      status: "available",
      as_of: "2026-12-14T00:00:00Z",
      errors: [],
      apps: {},
      models: {
        day: {
          start_date: "2026-12-13",
          end_date: "2026-12-14",
          as_of: "2026-12-14T00:00:00Z",
          rows: [{
            id: "deepseek/deepseek-v4.1-flash-20261017",
            name: "deepseek/deepseek-v4.1-flash-20261017",
            url: "https://openrouter.ai/deepseek/deepseek-v4.1-flash-20261017",
            rank: 2,
            total_tokens: "304488287546290",
            growth_percent: 283.77,
          }],
        },
      },
      model_metadata: [{
        id: "deepseek/deepseek-v4.1-flash-1017",
        canonical_slug: "deepseek/deepseek-v4.1-flash-20261017",
        name: "DeepSeek: DeepSeek V4.1 Flash 1017",
        description: "A sparse multimodal model designed for coding, tool-driven agents and visual understanding.",
        context_length: 1048576,
        architecture: {
          modality: "text+image->text",
          input_modalities: ["text", "image"],
          output_modalities: ["text"],
          tokenizer: "DeepSeek",
        },
        pricing: { prompt: "0.00000015", completion: "0.0000006", input_cache_read: "0.000000003" },
        top_provider: { context_length: 1048576, max_completion_tokens: 393216, is_moderated: false },
        supported_parameters: ["tools", "tool_choice", "reasoning"],
        is_open_weight: true,
        hugging_face_id: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
      }],
      app_attribution: null,
      model_attribution: null,
    },
  });

  const model = entities.find((entity) => entity.modelSource === "openrouter");
  assert.ok(model);
  assert.equal(model.title, "deepseek/deepseek-v4.1-flash-20261017");
  assert.ok(model.slug.includes("20261017"));
  assert.equal(model.displayTitle, "DeepSeek: DeepSeek V4.1 Flash 1017");
  assert.match(model.description, /coding, tool-driven agents/);
  assert.deepEqual(model.openRouterMetadata?.architecture?.input_modalities, ["text", "image"]);
  assert.ok(model.tags?.includes("tool calling"));
  assert.ok(model.tags?.includes("vision"));
  assert.equal(model.costTier, "paid");
  assert.equal(model.costLabel, "Paid");

  const saved = catalogEntityToSavedModel(model);
  assert.equal(saved?.name, "DeepSeek: DeepSeek V4.1 Flash 1017");
});

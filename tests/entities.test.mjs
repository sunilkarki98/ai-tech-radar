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

test("catalogEntityToSavedModel keeps encoded OpenRouter model URLs and model ids", () => {
  const sourceHref = "https://openrouter.ai/perplexity/pplx-decider-v1.3-20261112%3Afree";
  const saved = catalogEntityToSavedModel({
    id: "model:or:perplexity/pplx-decider-v1.3-20261112:free",
    slug: "",
    title: "Perplexity Decider",
    description: "Free routed model.",
    kinds: ["models"],
    category: "OpenRouter model",
    sourceHref,
    updatedAt: "2026-12-09T00:00:00Z",
    tags: ["openrouter"],
    modelSource: "openrouter",
  });

  assert.ok(saved);
  assert.equal(saved.url, sourceHref);
  assert.equal(saved.modelId, "perplexity/pplx-decider-v1.3-20261112:free");
  assert.equal(saved.id, "openrouter:perplexity/pplx-decider-v1.3-20261112:free");
});

test("CatalogEntity carries managed icons to saved models and drops unsafe paths", () => {
  const sourceHref = "https://huggingface.co/org/model";
  const entity = {
    id: "model:hf:org/model",
    slug: "model",
    title: "Model",
    description: "A model.",
    kinds: ["models"],
    category: "text generation",
    sourceHref,
    iconUrl: "/app-icons/abcdef1234567890abcdef12.png",
    updatedAt: "2026-12-09T00:00:00Z",
    tags: [],
    modelSource: "huggingface",
  };
  const saved = catalogEntityToSavedModel(entity);
  assert.equal(saved?.icon_url, "/app-icons/abcdef1234567890abcdef12.png");

  const unsafe = catalogEntityToSavedModel({
    ...entity,
    iconUrl: "https://example.com/logo.png",
  });
  assert.equal(unsafe?.icon_url, undefined);

  const entities = buildCatalogEntities({
    tools: [{
      name: "HF Space",
      description: "Interactive demo.",
      url: "https://huggingface.co/spaces/owner/demo",
      categories: ["Speech & audio"],
      icon_url: "/app-icons/1234567890abcdef12345678.webp",
      discovery_sources: [{ type: "huggingface", url: "https://huggingface.co/spaces/owner/demo" }],
      verification: { status: "verified", method: "public_product_page_http", verified_at: "2026-12-09T00:00:00Z" },
    }],
    items: [],
    modelTrends: [{
      ...entity,
      icon_url: "/app-icons/abcdef1234567890abcdef12.png",
      name: "org/model",
      url: sourceHref,
      pipeline_tag: "text-generation",
      description: "A model.",
      downloads_30d: 100,
      likes: 5,
      tags: [],
      first_observed: "2026-12-01",
      latest_observed: "2026-12-09",
      observations: [],
      change_7d: null,
      change_30d: null,
    }],
  });
  const app = entities.find((entry) => entry.kinds.includes("apps"));
  assert.equal(app?.iconUrl, "/app-icons/1234567890abcdef12345678.webp");
  const catalogModel = entities.find((entry) => entry.kinds.includes("models"));
  assert.equal(catalogModel?.iconUrl, "/app-icons/abcdef1234567890abcdef12.png");
  assert.equal(catalogEntityToSavedModel(catalogModel)?.icon_url, "/app-icons/abcdef1234567890abcdef12.png");
});

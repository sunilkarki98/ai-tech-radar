import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { VERIFIED_ENRICHMENT_ENTRIES, findVerifiedEnrichment } from "../data/verified-enrichment.mjs";
import { buildCatalogEntities } from "../lib/entities.ts";
import { matchUserIntent } from "../lib/intent-matcher.mjs";
import { classifyEntityTasks } from "../lib/taxonomy.mjs";

const rootDir = process.cwd();

test("VERIFIED_ENRICHMENT_ENTRIES have valid provenance URLs and pricing tiers", () => {
  const validTiers = new Set(["open_source_free", "free_tier", "freemium", "paid"]);
  for (const entry of VERIFIED_ENRICHMENT_ENTRIES) {
    assert.ok(entry.canonicalKey.startsWith("https://"), `Invalid canonicalKey: ${entry.canonicalKey}`);
    assert.ok(validTiers.has(entry.pricingTier), `Invalid pricingTier on ${entry.canonicalKey}`);
    assert.ok(entry.pricingNote.length > 10, `Missing pricingNote on ${entry.canonicalKey}`);
    assert.ok(entry.pricingUrl.startsWith("https://"), `Invalid pricingUrl on ${entry.canonicalKey}`);
    assert.ok(entry.useCase.length > 10, `Missing useCase on ${entry.canonicalKey}`);
  }

  const n8n = findVerifiedEnrichment(["https://n8n.io/"]);
  assert.equal(n8n?.pricingTier, "freemium");
});

test("classifyEntityTasks classifies tools accurately and defaults unknown items cleanly", () => {
  const localLlm = classifyEntityTasks({
    title: "Ollama GGUF Runner",
    description: "Run quantized open-weights models locally on Apple Silicon MLX.",
    category: "Developer tools",
  });
  assert.ok(localLlm.tasks.includes("local-ai"));

  const genericUnclassified = classifyEntityTasks({
    title: "Acme",
    description: "Miscellaneous utility",
    category: "Other",
  });
  assert.deepEqual(genericUnclassified.tasks, []);
});

test("matchUserIntent maps natural-language goals with free-first preferences to catalog tools", () => {
  const toolsJson = JSON.parse(fs.readFileSync(path.join(rootDir, "reports/tools.json"), "utf8"));
  const latestJson = JSON.parse(fs.readFileSync(path.join(rootDir, "reports/latest.json"), "utf8"));
  const entities = buildCatalogEntities({
    tools: toolsJson.items ?? [],
    items: latestJson.items ?? [],
    modelTrends: latestJson.trends?.model_trends?.models ?? [],
    openRouterTrends: latestJson.trends?.openrouter_trends ?? null,
  });

  const videoResult = matchUserIntent(
    "I want to create faceless educational videos using free AI tools",
    entities,
  );
  assert.equal(videoResult.preferFree, true);
  assert.equal(videoResult.matchedTasks[0]?.id, "video-production");
  assert.ok(
    videoResult.matchedEntities.some((entry) => entry.entity.slug === "heygen-com--hyperframes"),
  );

  const localResult = matchUserIntent("run private open weights local LLM on my laptop", entities);
  assert.equal(localResult.preferFree, true);
  assert.ok(
    localResult.matchedEntities.some((entry) => entry.entity.slug === "unslothai--unsloth"),
  );
});

test("classifyEntityTasks avoids substring and modality false positives", () => {
  const multimodalModel = classifyEntityTasks({
    title: "google/gemma-vision",
    description: "A multimodal model supporting text and image input with text output.",
    category: "image text to text",
  });
  assert.equal(multimodalModel.tasks.includes("image-design"), false);

  const reasoningModel = classifyEntityTasks({
    title: "meta/muse-ember",
    description: "Designed for complex reasoning execution and agent workflows.",
    category: "OpenRouter model",
  });
  assert.equal(reasoningModel.tasks.includes("image-design"), false);

  const genericGuide = classifyEntityTasks({
    title: "upstage/solar-mini",
    description: "Build a guide with a service mesh; storage included.",
    category: "Emerging AI projects",
  });
  assert.equal(genericGuide.tasks.includes("image-design"), false);
  assert.equal(genericGuide.tasks.includes("research-docs"), false);

  const designTool = classifyEntityTasks({
    title: "Figma wireframe studio",
    description: "Figma wireframe and UI component builder with image editing.",
    category: "Design & UI/UX",
  });
  assert.ok(designTool.tasks.includes("image-design"));

  const imageModel = classifyEntityTasks({
    title: "Qwen-Image",
    description: "A text-to-image diffusion model.",
    category: "text to image",
  });
  assert.ok(imageModel.tasks.includes("image-design"));
});

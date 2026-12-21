import assert from "node:assert/strict";
import test from "node:test";
import { VERIFIED_ENRICHMENT_ENTRIES, findVerifiedEnrichment } from "../data/verified-enrichment.mjs";
import { classifyEntityTasks } from "../lib/taxonomy.mjs";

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
    description: "A UI component builder for wireframes and interface prototyping.",
    category: "Design & UI/UX",
  });
  assert.ok(designTool.tasks.includes("ui-design"));
  assert.equal(designTool.tasks.includes("image-design"), false);

  const graphicDesignTool = classifyEntityTasks({
    title: "Vector Studio",
    description: "Create logos, brand identities, posters, and vector graphics.",
    category: "Graphic design",
  });
  assert.ok(graphicDesignTool.tasks.includes("ui-design"));
  assert.equal(graphicDesignTool.tasks.includes("image-design"), false);

  const imageModel = classifyEntityTasks({
    title: "Qwen-Image",
    description: "A text-to-image diffusion model.",
    category: "text to image",
  });
  assert.ok(imageModel.tasks.includes("image-design"));
  assert.equal(imageModel.tasks.includes("ui-design"), false);
});

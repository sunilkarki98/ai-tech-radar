import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { CURATED_WORKFLOWS, findWorkflowsReferencingEntity, getWorkflowBySlug } from "../data/workflows.mjs";
import { VERIFIED_ENRICHMENT_ENTRIES, findVerifiedEnrichment } from "../data/verified-enrichment.mjs";
import { buildCatalogEntities, findCatalogEntityBySlug } from "../lib/entities.ts";
import { matchUserIntent } from "../lib/intent-matcher.mjs";
import { classifyEntityTasks, TASK_DEFINITIONS } from "../lib/taxonomy.mjs";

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

test("CURATED_WORKFLOWS all reference real catalog entities in local reports", () => {
  const toolsJson = JSON.parse(fs.readFileSync(path.join(rootDir, "reports/tools.json"), "utf8"));
  const latestJson = JSON.parse(fs.readFileSync(path.join(rootDir, "reports/latest.json"), "utf8"));
  const entities = buildCatalogEntities({
    tools: toolsJson.items ?? [],
    items: latestJson.items ?? [],
    modelTrends: latestJson.trends?.model_trends?.models ?? [],
    openRouterTrends: latestJson.trends?.openrouter_trends ?? null,
  });

  const validTaskIds = new Set(TASK_DEFINITIONS.map((t) => t.id));
  for (const wf of CURATED_WORKFLOWS) {
    assert.ok(validTaskIds.has(wf.taskId), `Invalid taskId on workflow ${wf.slug}`);
    assert.ok(wf.steps.length >= 2, `Workflow ${wf.slug} must have >= 2 steps`);
    assert.equal(getWorkflowBySlug(wf.slug)?.slug, wf.slug);

    for (const step of wf.steps) {
      const entity = findCatalogEntityBySlug(entities, step.recommendedToolSlug);
      assert.ok(
        entity,
        `Workflow "${wf.slug}" step ${step.stepNumber} ("${step.recommendedToolTitle}") points to missing catalog slug "${step.recommendedToolSlug}". Update the curated workflow to a current catalog entry.`,
      );
      assert.ok(
        typeof entity.sourceHref === "string" && (entity.sourceHref.startsWith("https://") || entity.sourceHref.startsWith("http://")),
        `Workflow "${wf.slug}" step ${step.stepNumber} ("${step.recommendedToolTitle}") has no valid catalog source URL.`,
      );
    }
  }

  const hyperframesWorkflows = findWorkflowsReferencingEntity("heygen-com--hyperframes");
  assert.ok(hyperframesWorkflows.some((wf) => wf.slug === "faceless-educational-video"));
});

test("matchUserIntent maps natural-language goals with free-first preferences to workflows & tools", () => {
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
  assert.equal(videoResult.matchedWorkflows[0]?.workflow.slug, "faceless-educational-video");
  assert.ok(
    videoResult.matchedEntities.some((entry) => entry.entity.slug === "heygen-com--hyperframes"),
  );

  const localResult = matchUserIntent("run private open weights local LLM on my laptop", entities);
  assert.equal(localResult.preferFree, true);
  assert.equal(localResult.matchedWorkflows[0]?.workflow.slug, "private-local-llm-assistant");
  assert.ok(
    localResult.matchedEntities.some((entry) => entry.entity.slug === "unslothai--unsloth"),
  );
});

import assert from "node:assert/strict";
import test from "node:test";
import { CURATED_APPS } from "../data/curated-apps.mjs";
import { buildCatalogEntities } from "../lib/entities.ts";
import { isEasyToUse, plainKindLabel, sortExploreAppsFirst } from "../lib/explore-filters.ts";
import { getTaskGuide, recommendStep, recommendTask } from "../lib/task-recommender.ts";

function entity(overrides = {}) {
  return {
    slug: "tool",
    title: "Copy Writer App",
    description: "copywriting seo marketing copy for landing page campaigns",
    kinds: ["apps"],
    category: "Writing & marketing",
    costTier: "free_tier",
    costLabel: "Free tier available",
    licenseStatus: "unknown",
    tasks: ["marketing-content"],
    capabilities: [],
    tags: [],
    usability: "ready_web",
    ...overrides,
  };
}

test("curated seed: ~90 ready apps, verified pricing, phase-1 steps covered", () => {
  assert.ok(CURATED_APPS.length >= 90, `seed size ${CURATED_APPS.length}`);
  const domains = new Set();
  const stepCounts = new Map();
  let free = 0;
  for (const app of CURATED_APPS) {
    assert.ok(app.name && app.url.startsWith("https://"), app.name);
    assert.ok(app.pricingUrl.startsWith("https://"), app.name);
    assert.equal(app.pricingVerifiedAt, "2026-12-26", app.name);
    assert.ok(app.pricingNote.length > 3, app.name);
    assert.ok(app.description.length >= 30, app.name);
    assert.ok(["ready_web", "ready_app"].includes(app.usability), app.name);
    const domain = app.url.toLowerCase().replace(/\/+$/, "");
    assert.ok(!domains.has(domain), `duplicate domain ${domain}`);
    domains.add(domain);
    if (["free_tier", "freemium", "open_source_free"].includes(app.pricingTier)) free += 1;
    for (const step of app.steps) stepCounts.set(step, (stepCounts.get(step) ?? 0) + 1);
  }
  assert.ok(free >= 50, `verified free/trial ${free}`);
  for (const guideId of ["marketing", "small-business", "content-creation"]) {
    for (const step of getTaskGuide(guideId).steps) {
      const count = stepCounts.get(`${guideId}/${step.id}`) ?? 0;
      assert.ok(count >= 10, `${guideId}/${step.id} seed count ${count}`);
    }
  }
});

test("ranking gate: 100K-star repo cannot take marketing main pick, goes to Advanced", () => {
  const step = getTaskGuide("marketing").steps[0];
  const repo = entity({
    slug: "giant-repo", title: "prompts.chat copywriting",
    kinds: ["repos"], usability: "code_required", stars: 100000,
    costTier: "open_source_free", licenseStatus: "open_source",
  });
  const apps = [1, 2, 3].map((n) => entity({
    slug: `app-${n}`, title: `Copy App ${n}`,
    curatedSteps: ["marketing/copy"], pricingVerifiedAt: "2026-12-26",
    pricingNote: "Free plan", cardRequiredToTry: false,
  }));
  const result = recommendStep([repo, ...apps], step, "marketing");
  assert.equal(result.picks.length, 3);
  assert.ok(result.picks.every((pick) => pick.entity.kinds.includes("apps")));
  assert.ok(!result.picks.some((pick) => pick.entity.slug === "giant-repo"));
  assert.equal(result.advanced?.[0]?.entity.slug, "giant-repo");
  assert.deepEqual(result.picks.map((p) => p.label).sort(),
    ["Best free", "Best overall", "Easiest to start"].sort());
});

test("unknown cost is never Best free", () => {
  const step = getTaskGuide("marketing").steps[0];
  const unknown = entity({ slug: "unknown", title: "Mystery Copy App", costTier: "unknown", costLabel: "Cost unverified" });
  const result = recommendStep([unknown], step, "marketing");
  assert.ok(!result.picks.some((pick) => pick.label === "Best free"));
});

test("coding ranking unchanged: repos can still win, Open-source label kept", () => {
  const step = getTaskGuide("coding").steps[0];
  const repo = entity({
    slug: "coder", title: "Coding Assistant", description: "coding pair programming developer tool",
    kinds: ["repos"], usability: "code_required", stars: 5000,
    costTier: "open_source_free", licenseStatus: "open_source", tasks: ["app-dev"],
  });
  const result = recommendStep([repo], step, "coding");
  assert.equal(result.picks[0].entity.slug, "coder");
  assert.equal(result.advanced, undefined);
});

test("seed merges into catalog, domain dedupe enriches existing listing", () => {
  const entities = buildCatalogEntities({ includeCuratedApps: true });
  const curated = entities.filter((e) => e.curatedSteps?.length);
  assert.ok(curated.length >= 85);
  assert.ok(curated.every((e) => e.usability === "ready_web" || e.usability === "ready_app"));
  const marketing = recommendTask(entities, getTaskGuide("marketing"));
  for (const step of marketing) {
    assert.ok(step.readyMatchCount >= 10, `${step.step.id} ready ${step.readyMatchCount}`);
    assert.equal(step.picks.length, 3, step.step.id);
    assert.ok(step.picks.every((p) => p.entity.kinds.includes("apps")), step.step.id);
  }
});

test("explore: easy chip predicate, apps-first order, plain kind labels", () => {
  const repo = { kinds: ["repos"], usability: "code_required" };
  const model = { kinds: ["models"], usability: "needs_setup" };
  const app = { kinds: ["apps"], usability: "ready_web" };
  const seed = { kinds: ["apps"], usability: "ready_web", curatedSteps: ["marketing/copy"] };
  assert.equal(isEasyToUse(app), true);
  assert.equal(isEasyToUse(repo), false);
  assert.deepEqual(sortExploreAppsFirst([model, repo, app, seed]), [seed, app, repo, model]);
  assert.match(plainKindLabel(repo), /needs setup/);
  assert.match(plainKindLabel(model), /for developers/);
  assert.match(plainKindLabel(app), /easy to use/);
});

test("plain homepage labels and renamed small-business steps", () => {
  assert.equal(getTaskGuide("marketing").plainLabel, "I sell products");
  assert.equal(getTaskGuide("content-creation").plainLabel, "I make videos");
  assert.equal(getTaskGuide("small-business").plainLabel, "I run a small business");
  assert.equal(getTaskGuide("research").plainLabel, "I study");
  const labels = getTaskGuide("small-business").steps.map((s) => s.label);
  assert.ok(labels.includes("Customer chat & support"));
  assert.ok(labels.includes("Documents, invoices & bookings"));
});

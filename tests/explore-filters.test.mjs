import assert from "node:assert/strict";
import test from "node:test";
import {
  EXPLORE_COST_FILTERS,
  isExploreCostFilter,
  matchesExploreCostFilter,
} from "../lib/explore-filters.ts";

test("Explore cost filter labels cover all docs and paid entries", () => {
  assert.deepEqual(
    EXPLORE_COST_FILTERS.map((option) => option.id),
    ["all", "free_open", "free_tier", "paid"],
  );
  assert.equal(EXPLORE_COST_FILTERS.find((option) => option.id === "free_open")?.label, "Open-source or free");
  assert.equal(EXPLORE_COST_FILTERS.find((option) => option.id === "paid")?.label, "Paid");
  assert.equal(isExploreCostFilter("free_open"), true);
  assert.equal(isExploreCostFilter("freemium"), false);
  assert.equal(isExploreCostFilter(null), false);
});

test("Explore cost filters apply explicit open/free, free tier, and paid semantics", () => {
  const openSource = { costTier: "open_source_free", pricing: null };
  const freeTier = { costTier: "free_tier", pricing: null };
  const freemium = { costTier: "freemium", pricing: null };
  const freePricedModel = {
    costTier: "free_tier",
    pricing: { prompt_per_million: 0, completion_per_million: 0 },
  };
  const paid = {
    costTier: "paid",
    pricing: { prompt_per_million: 0.1, completion_per_million: 0.4 },
  };

  assert.equal(matchesExploreCostFilter(openSource, "free_open"), true);
  assert.equal(matchesExploreCostFilter(freePricedModel, "free_open"), true);
  assert.equal(matchesExploreCostFilter(freeTier, "free_open"), false);
  assert.equal(matchesExploreCostFilter(freemium, "free_open"), false);
  assert.equal(matchesExploreCostFilter(paid, "free_open"), false);

  assert.equal(matchesExploreCostFilter(freeTier, "free_tier"), true);
  assert.equal(matchesExploreCostFilter(freemium, "free_tier"), true);
  assert.equal(matchesExploreCostFilter(openSource, "free_tier"), false);
  assert.equal(matchesExploreCostFilter(freePricedModel, "free_tier"), true);

  assert.equal(matchesExploreCostFilter(paid, "paid"), true);
  assert.equal(matchesExploreCostFilter(openSource, "paid"), false);
  assert.equal(matchesExploreCostFilter(freeTier, "all"), true);
});

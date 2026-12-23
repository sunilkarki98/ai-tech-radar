import assert from "node:assert/strict";
import test from "node:test";
import {
  effectiveTrendingDelta,
  growthAnomalyFactor,
  rankTrendingEntries,
} from "../lib/trending-rank.ts";
import { isAccountResaleListing } from "../lib/trust-filter.ts";
import { inferCost } from "../lib/cost-inference.ts";

function repoEntry(overrides = {}) {
  return {
    title: "owner/repo",
    description: "An AI repo.",
    externalUrl: "https://github.com/owner/repo",
    metric: "stars",
    change: { start: 1000, end: 3000, delta: 2000, elapsedDays: 7 },
    ...overrides,
  };
}

// --- Fix 1: anomalous star growth dampening ---

test("bought-star pattern is dampened: huge jump, almost no forks", () => {
  const bought = repoEntry({ corroboration: { forksDelta: 2, forksEnd: 8 } });
  assert.equal(growthAnomalyFactor(bought), 0.2);
  assert.equal(effectiveTrendingDelta(bought), 400);
});

test("moderate anomaly is half-dampened", () => {
  const entry = repoEntry({
    change: { start: 1000, end: 1600, delta: 600, elapsedDays: 7 },
    corroboration: { forksDelta: 3, forksEnd: 20 },
  });
  assert.equal(growthAnomalyFactor(entry), 0.5);
});

test("legit viral repo with fork corroboration is not dampened", () => {
  // Real-data shape: fork gains run 2-15% of star gains when viral.
  const viral = repoEntry({ corroboration: { forksDelta: 220, forksEnd: 480 } });
  assert.equal(growthAnomalyFactor(viral), 1);
  assert.equal(effectiveTrendingDelta(viral), 2000);
});

test("established repo with low fork-delta ratio but slow growth is not dampened", () => {
  const established = repoEntry({
    change: { start: 100000, end: 102000, delta: 2000, elapsedDays: 7 },
    corroboration: { forksDelta: 4, forksEnd: 9000 },
  });
  assert.equal(growthAnomalyFactor(established), 1);
});

test("missing fork data never dampens, and small gains are untouched", () => {
  assert.equal(growthAnomalyFactor(repoEntry()), 1);
  const small = repoEntry({
    change: { start: 10, end: 60, delta: 50, elapsedDays: 1 },
    corroboration: { forksDelta: 0, forksEnd: 0 },
  });
  assert.equal(growthAnomalyFactor(small), 1);
  const likes = repoEntry({ metric: "likes", corroboration: { forksDelta: 0, forksEnd: 0 } });
  assert.equal(growthAnomalyFactor(likes), 1);
});

test("dampened entry ranks below a smaller corroborated gain", () => {
  const bought = repoEntry({
    title: "bought/repo",
    externalUrl: "https://github.com/bought/repo",
    corroboration: { forksDelta: 2, forksEnd: 8 },
  });
  const legit = repoEntry({
    title: "legit/repo",
    externalUrl: "https://github.com/legit/repo",
    change: { start: 5000, end: 6000, delta: 1000, elapsedDays: 7 },
    corroboration: { forksDelta: 90, forksEnd: 700 },
  });
  const ranked = rankTrendingEntries([bought, legit]);
  assert.equal(ranked[0].title, "legit/repo");
});

// --- Fix 2: combination spam patterns ---

test("named plan + price + seller contact is excluded without classic phrases", () => {
  const cases = [
    {
      title: "gpt-plus-access",
      description: "ChatGPT Plus access, only $8/month. Message me on Telegram @gptdeals99",
    },
    {
      title: "claude-pro-deals",
      description: "Claude Pro membership 15 USD. Contact via WhatsApp +977-98XXXXXXXX",
    },
    {
      title: "premium-ai",
      description: "Premium account available, price: $5. DM on Discord @seller",
    },
    {
      title: "gemini-advanced",
      description: "Gemini Advanced plan $10/mo, order via t.me/geminishop",
      url: "https://example.com/gemini",
    },
  ];
  for (const candidate of cases) {
    assert.equal(isAccountResaleListing(candidate), true, candidate.title);
  }
});

test("shop-like URL selling a named plan is excluded", () => {
  assert.equal(
    isAccountResaleListing({
      title: "PlusHub",
      description: "ChatGPT Plus and Claude Pro, instant delivery, $9",
      url: "https://ai-account-shop.example.com/plus",
    }),
    true,
  );
});

test("legitimate near-misses still pass the combination patterns", () => {
  const cases = [
    {
      title: "claude-telegram-bot",
      description: "Telegram bot that chats with Claude using your own API key. Free and open source.",
      url: "https://github.com/example/claude-telegram-bot",
    },
    {
      title: "pricing-compare",
      description: "Compare official ChatGPT Plus ($20/month) and Claude Pro ($20/month) pricing.",
      url: "https://pricing-compare.example.com",
    },
    {
      title: "support-desk",
      description: "AI support desk for shops. Contact us on WhatsApp for a demo. Plans from $29/month.",
      url: "https://supportdesk.example.com",
    },
    {
      title: "cursor-shopify-app",
      description: "Shopify app that writes product descriptions with AI. $19/month after trial.",
      url: "https://apps.shopify.com/ai-descriptions",
    },
    {
      title: "subscription-tracker",
      description: "Track your own ChatGPT Plus subscription renewal. Telegram reminders included.",
      url: "https://github.com/example/subscription-tracker",
    },
  ];
  for (const candidate of cases) {
    assert.equal(isAccountResaleListing(candidate), false, candidate.title);
  }
});

// --- Fix 3: evidence-based cost labels ---

test("FOSS license gives Free · open source; HF model license gives open weights", () => {
  assert.deepEqual(
    inferCost({ license: "MIT", sourceHref: "https://github.com/a/b" }).label,
    "Free · open source",
  );
  const model = inferCost({
    modelSource: "huggingface",
    license: "apache-2.0",
    sourceHref: "https://huggingface.co/org/model",
  });
  assert.equal(model.tier, "open_source_free");
  assert.equal(model.label, "Free · open weights");
});

test("HF Space is Free to try, not claimed open source", () => {
  const space = inferCost({ sourceHref: "https://huggingface.co/spaces/org/app" });
  assert.equal(space.tier, "free_tier");
  assert.equal(space.label, "Free to try");
});

test("HF model without permissive license is free download with license caveat", () => {
  assert.equal(
    inferCost({ modelSource: "huggingface", tags: ["license:other"] }).label,
    "Free download · check license",
  );
  assert.equal(
    inferCost({ modelSource: "huggingface", tags: [] }).label,
    "Free download · license unknown",
  );
});

test("public repo without license stays unknown tier with honest label", () => {
  const repo = inferCost({ sourceHref: "https://github.com/a/b" });
  assert.equal(repo.tier, "unknown");
  assert.equal(repo.label, "Public code · license unknown");
  const appWithRepo = inferCost({
    sourceHref: "https://product.example.com",
    repoSourceHref: "https://github.com/a/b",
  });
  assert.equal(appWithRepo.tier, "unknown");
});

test("OpenRouter :free variant and pricing; no evidence stays Cost unverified", () => {
  assert.equal(
    inferCost({ modelSource: "openrouter", modelId: "org/model:free" }).tier,
    "free_tier",
  );
  assert.equal(
    inferCost({
      modelSource: "openrouter",
      modelId: "org/model",
      pricing: { prompt_per_million: 1, completion_per_million: 2 },
    }).tier,
    "paid",
  );
  const unknown = inferCost({ sourceHref: "https://producthunt.com/products/x" });
  assert.equal(unknown.tier, "unknown");
  assert.equal(unknown.label, "Cost unverified");
});

test("verified enrichment wins over inference", () => {
  const enriched = inferCost({
    enrichmentTier: "freemium",
    license: "MIT",
    sourceHref: "https://github.com/a/b",
  });
  assert.equal(enriched.tier, "freemium");
});

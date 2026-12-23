import assert from "node:assert/strict";
import test from "node:test";
import {
  buildProfileJsonLd,
  buildProfileMetaDescription,
  buildProfileTitle,
  passesProfileQualityGate,
  selectIndexableProfiles,
} from "../lib/profile-seo.ts";

const LONG_DESCRIPTION =
  "Workflow automation platform with a visual editor, hundreds of integrations, " +
  "self-hosting support and an active open-source community behind it.";

function entity(overrides = {}) {
  return {
    id: "repo:https://github.com/example/tool",
    slug: "example-tool",
    title: "Example Tool",
    description: LONG_DESCRIPTION,
    kinds: ["repos"],
    category: "Agent tools & integrations",
    sourceHref: "https://github.com/example/tool",
    updatedAt: "2026-12-20T00:00:00.000Z",
    stars: 5_000,
    licenseStatus: "open_source",
    hostingModes: ["self_hosted"],
    costTier: "open_source_free",
    costLabel: "Open-source / Free",
    tasks: ["automation"],
    capabilities: [],
    ...overrides,
  };
}

test("verified enriched profiles always pass, even with a short description", () => {
  const enriched = entity({
    description: "Short.",
    stars: 0,
    enrichment: { useCase: "Verified use case summary.", pricingTier: "free_tier" },
  });
  assert.equal(passesProfileQualityGate(enriched), true);
  assert.ok(selectIndexableProfiles([enriched]).has(enriched.slug));
});

test("strong-signal unenriched profiles pass both substance tiers", () => {
  // Tier a: long description + moderate signal.
  assert.equal(passesProfileQualityGate(entity({ stars: 150 })), true);
  // Tier b: terse tagline + strong signal (famous repo, short description).
  assert.equal(
    passesProfileQualityGate(
      entity({ description: "The AI that really does things. Any OS. Any platform.", stars: 390_000 }),
    ),
    true,
  );
  // Models qualify on downloads / likes, OpenRouter models on token volume.
  assert.equal(
    passesProfileQualityGate(
      entity({ kinds: ["models"], stars: undefined, downloads: 2_000_000, likes: 300 }),
    ),
    true,
  );
  assert.equal(
    passesProfileQualityGate(
      entity({ kinds: ["models"], stars: undefined, tokens: "123456789" }),
    ),
    true,
  );
});

test("thin profiles stay noindex: short blurb, no signal, or generic fallback", () => {
  // Short launch blurb with a small audience.
  assert.equal(
    passesProfileQualityGate(entity({ description: "AI tool for teams.", stars: 12 })),
    false,
  );
  // Long description but nobody uses it yet.
  assert.equal(passesProfileQualityGate(entity({ stars: 3, likes: 1 })), false);
  // Moderate signal but description too short for either tier.
  assert.equal(
    passesProfileQualityGate(entity({ description: "Cool AI thing for stuff.", stars: 500 })),
    false,
  );
  // Generic fallbacks carry no unique substance, however strong the signal.
  for (const description of [
    "Open the original source for details.",
    "API model by acme routed on OpenRouter.",
    "text generation model on Hugging Face · 5M downloads in the last 30 days.",
  ]) {
    assert.equal(
      passesProfileQualityGate(entity({ description, stars: 100_000 })),
      false,
      description,
    );
  }
});

test("account-resale listings can never become indexable", () => {
  const resale = entity({
    slug: "xuliang2024--lowb",
    title: "xuliang2024/lowb",
    description:
      "Buy cheap ChatGPT Plus and Claude Pro accounts at a discount, instant delivery, " +
      "aggregating subscription card shops with the lowest prices and price history.",
    sourceHref: "https://github.com/xuliang2024/lowb",
    stars: 50_000,
  });
  assert.equal(passesProfileQualityGate(resale), false);
  assert.equal(selectIndexableProfiles([resale]).has(resale.slug), false);
});

test("duplicate descriptions keep only the strongest profile indexable", () => {
  const shared = "Repackaged model files for ComfyUI with the full set of diffusion weights included.";
  const weak = entity({ slug: "variant-a", title: "Variant A", description: shared, stars: undefined, downloads: 2_000_000, likes: 100 });
  const strong = entity({ slug: "variant-b", title: "Variant B", description: shared, stars: undefined, downloads: 40_000_000, likes: 2_000 });
  const unique = entity({ slug: "unique-tool", title: "Unique Tool" });

  const indexable = selectIndexableProfiles([weak, strong, unique]);
  assert.deepEqual([...indexable].sort(), ["unique-tool", "variant-b"]);
});

test("sitemap set is exactly the indexable set the gate selects", () => {
  const catalog = [
    entity({ slug: "strong-repo" }),
    entity({ slug: "thin-app", title: "Thin App", description: "AI app.", stars: 2 }),
    entity({
      slug: "verified",
      title: "Verified",
      description: "Short.",
      stars: 0,
      enrichment: { useCase: "Verified use case summary.", pricingTier: "paid" },
    }),
  ];
  // app/sitemap.ts and the profile page both filter by this set.
  assert.deepEqual([...selectIndexableProfiles(catalog)].sort(), ["strong-repo", "verified"]);
});

test("meta description truncates long text at a word boundary", () => {
  const long = entity({ description: `${"word ".repeat(60)}end` });
  const meta = buildProfileMetaDescription(long);
  assert.ok(meta.length <= 156);
  assert.ok(meta.endsWith("…"));
  assert.equal(buildProfileMetaDescription(entity()), LONG_DESCRIPTION);
});

test("title uses known cost tier, else category, never 'Cost unverified'", () => {
  assert.equal(buildProfileTitle(entity()), "Example Tool — Open-source / Free");
  assert.equal(
    buildProfileTitle(entity({ costTier: "unknown", costLabel: "Cost unverified" })),
    "Example Tool — Agent tools & integrations",
  );
  assert.equal(
    buildProfileTitle(
      entity({ costTier: "unknown", costLabel: "Cost unverified", category: "Open model", kinds: ["models"], modelSource: "huggingface" }),
    ),
    "Example Tool — Hugging Face model",
  );
});

test("JSON-LD carries only observed facts", () => {
  const jsonLd = buildProfileJsonLd(entity(), "https://www.aitechradar.dev/");
  assert.equal(jsonLd["@type"], "SoftwareApplication");
  assert.equal(jsonLd.url, "https://www.aitechradar.dev/tools/example-tool");
  assert.deepEqual(jsonLd.offers, { "@type": "Offer", price: "0", priceCurrency: "USD" });
  assert.deepEqual(jsonLd.sameAs, ["https://github.com/example/tool"]);
  assert.equal(jsonLd.aggregateRating, undefined);

  const paid = buildProfileJsonLd(
    entity({ costTier: "paid", costLabel: "Paid", updatedAt: "not-a-date" }),
    "https://www.aitechradar.dev",
  );
  assert.equal(paid.offers, undefined);
  assert.equal(paid.dateModified, undefined);
});

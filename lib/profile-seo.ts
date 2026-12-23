import type { CatalogEntity } from "./entities.ts";
import { isAccountResaleListing } from "./trust-filter.ts";

/**
 * Quality gate deciding which catalog profiles search engines may index.
 *
 * Until now only hand-verified (enriched) profiles were indexable — 11 of
 * 454 catalog entities on 2026-12-23 data — so almost the whole catalog
 * was invisible to Google. Indexing everything would be just as wrong:
 * many app listings are one short launch blurb with no observed signal,
 * and model variants often share a byte-identical description, which is
 * exactly the thin/duplicate pattern that earns a site-wide quality
 * penalty. This gate is the middle path, tuned on the real catalog:
 *
 * - Verified enrichment always passes (a human checked it).
 * - Account-resale listings never pass (defense in depth; the catalog
 *   builder already drops them, so their slugs 404).
 * - Jailbreak/uncensored-titled profiles never pass (SEO audit
 *   2026-12-23): they stay reachable for visitors who look for them,
 *   but noindex + out of the sitemap, so jailbreak-themed pages do
 *   not become the site's search footprint. Title-only match, so
 *   legitimate security research that merely discusses jailbreaks in
 *   its description still passes.
 * - Generic fallback descriptions ("Open the original source…",
 *   auto-generated model one-liners) never pass — there is no unique
 *   substance to index.
 * - Otherwise a profile needs real description substance AND an observed
 *   audience signal, in one of two tiers:
 *     a. description >= 80 chars with a moderate signal, or
 *     b. description >= 40 chars with a strong signal
 *        (a famous repo with a terse tagline is still a real page).
 * - Duplicate-description guard: when several passing profiles share the
 *   exact same description (quantized model variants, repackaged files),
 *   only the strongest-signal one is indexable; the rest stay reachable
 *   but noindex, so Google sees one canonical page per text.
 *
 * On 2026-12-23 collected data this yields 318 indexable profiles
 * (197 models, 102 repos, 16 apps, 3 app+repo) out of 454, up from 11.
 * The excluded 136 are mostly short-blurb apps and duplicate variants.
 *
 * This module is the single source of truth: the profile page (robots
 * meta + generateStaticParams) and the sitemap must both consult
 * `selectIndexableProfiles` so they can never disagree.
 */

const NOINDEX_TITLE_PATTERN = /\b(jailbreaks?|uncensored)\b/i;

export function isNoindexTitle(title: string): boolean {
  return NOINDEX_TITLE_PATTERN.test(title.replace(/[_-]+/g, " "));
}

const GENERIC_DESCRIPTION_PATTERNS: RegExp[] = [
  /^open the original source for details\.?$/i,
  /routed on openrouter\.?$/i,
  /model on hugging face ·/i,
];

function descriptionText(entity: CatalogEntity): string {
  return (entity.enrichment?.useCase ?? entity.description ?? "").trim();
}

function hasModerateSignal(entity: CatalogEntity): boolean {
  return (
    (entity.stars ?? 0) >= 100 ||
    (entity.likes ?? 0) >= 20 ||
    (entity.points ?? 0) >= 20 ||
    (entity.downloads ?? 0) >= 1_000 ||
    (entity.downloadsAllTime ?? 0) >= 10_000 ||
    Boolean(entity.tokens)
  );
}

function hasStrongSignal(entity: CatalogEntity): boolean {
  return (
    (entity.stars ?? 0) >= 1_000 ||
    (entity.likes ?? 0) >= 100 ||
    (entity.points ?? 0) >= 50 ||
    (entity.downloads ?? 0) >= 100_000 ||
    (entity.downloadsAllTime ?? 0) >= 1_000_000 ||
    Boolean(entity.tokens)
  );
}

/** Log-scale audience size, used only to pick a duplicate group's winner. */
function signalScore(entity: CatalogEntity): number {
  const parts = [
    entity.stars,
    entity.likes,
    entity.points,
    entity.downloads,
    entity.downloadsAllTime,
  ];
  return parts.reduce<number>(
    (sum, value) => sum + Math.log10(1 + Math.max(0, value ?? 0)),
    0,
  );
}

function isResale(entity: CatalogEntity): boolean {
  return isAccountResaleListing({
    title: entity.title,
    description: [
      entity.description,
      entity.tool?.name,
      entity.tool?.description,
      entity.radarItem?.title,
      entity.radarItem?.description,
    ]
      .filter(Boolean)
      .join("\n"),
    url: entity.sourceHref,
    homepage: entity.radarItem?.homepage ?? entity.repoSourceHref,
    topics: entity.radarItem?.topics,
    tags: entity.tags,
  });
}

/**
 * Per-entity substance check, before the duplicate-description guard.
 * Exported for tests; production callers should use
 * `selectIndexableProfiles`, which also applies the guard.
 */
export function passesProfileQualityGate(entity: CatalogEntity): boolean {
  if (isResale(entity)) return false;
  if (isNoindexTitle(entity.title)) return false;
  if (entity.enrichment) return true;

  const description = descriptionText(entity);
  if (GENERIC_DESCRIPTION_PATTERNS.some((pattern) => pattern.test(description))) {
    return false;
  }
  if (description.length >= 80 && hasModerateSignal(entity)) return true;
  if (description.length >= 40 && hasStrongSignal(entity)) return true;
  return false;
}

/**
 * The set of slugs search engines may index, after the quality gate and
 * the duplicate-description guard. Enriched profiles are exempt from the
 * guard (verified text is unique by construction).
 */
export function selectIndexableProfiles(
  entities: readonly CatalogEntity[],
): Set<string> {
  const passing = entities.filter(passesProfileQualityGate);

  const byDescription = new Map<string, CatalogEntity[]>();
  for (const entity of passing) {
    const key = descriptionText(entity).toLowerCase();
    const group = byDescription.get(key) ?? [];
    group.push(entity);
    byDescription.set(key, group);
  }

  const indexable = new Set<string>();
  for (const group of byDescription.values()) {
    if (group.length === 1) {
      indexable.add(group[0].slug);
      continue;
    }
    const enriched = group.filter((entity) => entity.enrichment);
    if (enriched.length > 0) {
      for (const entity of enriched) indexable.add(entity.slug);
      continue;
    }
    const winner = [...group].sort((a, b) => signalScore(b) - signalScore(a))[0];
    indexable.add(winner.slug);
  }
  return indexable;
}

/**
 * Meta description from the entity's real description, truncated cleanly
 * at a word boundary. Search engines rewrite anything much past ~155
 * characters, and several catalog descriptions run to 500.
 */
export function buildProfileMetaDescription(entity: CatalogEntity): string {
  const text = descriptionText(entity).replace(/\s+/g, " ");
  const limit = 155;
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

function kindDescriptor(entity: CatalogEntity): string {
  if (entity.kinds.includes("models")) {
    return entity.modelSource === "openrouter" ? "OpenRouter model" : "Hugging Face model";
  }
  if (entity.kinds.includes("apps") && entity.kinds.includes("repos")) {
    return "AI app & open-source repo";
  }
  if (entity.kinds.includes("apps")) return "AI app";
  return "Open-source AI repo";
}

/**
 * Page title (the layout template appends "| AI Tech Radar"). A known
 * cost tier is genuinely informative ("n8n — Open-source / Free"); the
 * old "— Cost unverified" suffix was not, so unverified profiles fall
 * back to their category, then to a kind descriptor.
 */
export function buildProfileTitle(entity: CatalogEntity): string {
  if (entity.costTier !== "unknown") {
    return `${entity.title} — ${entity.costLabel}`;
  }
  const category = entity.category?.trim();
  const genericCategories = new Set(["AI app", "Open model", "OpenRouter model"]);
  const descriptor =
    category && !genericCategories.has(category) ? category : kindDescriptor(entity);
  return `${entity.title} — ${descriptor}`;
}

/**
 * SoftwareApplication structured data for one profile. Only facts the
 * catalog actually observed: no aggregateRating (there are no reviews),
 * and an Offer only when the cost tier is known to be free.
 */
export function buildProfileJsonLd(
  entity: CatalogEntity,
  siteUrl: string,
): Record<string, unknown> {
  const origin = siteUrl.replace(/\/+$/, "");
  const isFree =
    entity.costTier === "open_source_free" || entity.costTier === "free_tier";
  const updated = Date.parse(entity.updatedAt);
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: entity.title,
    description: buildProfileMetaDescription(entity),
    url: `${origin}/tools/${entity.slug}`,
    applicationCategory: entity.category,
    operatingSystem:
      entity.hostingModes.includes("api") && entity.hostingModes.length === 1
        ? "Web API"
        : "Web",
    ...(isFree
      ? { offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }
      : {}),
    ...(Number.isFinite(updated)
      ? { dateModified: new Date(updated).toISOString() }
      : {}),
    sameAs: [entity.sourceHref, entity.repoSourceHref].filter(
      (href, index, all): href is string =>
        Boolean(href) && all.indexOf(href) === index,
    ),
  };
}

/**
 * Sitemap lastModified for a profile. Entity updatedAt can be an old
 * source date (e.g. a repo last pushed in 2024) even though the
 * profile page itself is rebuilt from daily-collected signals — an
 * ancient lastmod tells crawlers not to bother recrawling. Dates
 * missing, in the future, or older than 90 days before the catalog
 * collection fall back to the catalog date; recent honest dates keep.
 */
export function profileSitemapLastModified(
  entityUpdatedAt: string | null | undefined,
  catalogModified: Date | undefined,
): Date | undefined {
  const entityMs = entityUpdatedAt ? Date.parse(entityUpdatedAt) : NaN;
  if (!Number.isFinite(entityMs)) return catalogModified;
  if (!catalogModified) return new Date(entityMs);
  const catalogMs = catalogModified.getTime();
  const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
  if (entityMs > catalogMs || catalogMs - entityMs > ninetyDaysMs) {
    return catalogModified;
  }
  return new Date(entityMs);
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ToolIntelligenceProfile } from "@/components/tools/tool-intelligence-profile";
import { resolveBadgeModel } from "@/lib/badge";
import { jsonLdScriptAttributes } from "@/lib/breadcrumb-schema";
import { buildCatalogEntities, findCatalogEntityBySlug } from "@/lib/entities";
import {
  buildProfileJsonLd,
  buildProfileMetaDescription,
  buildProfileTitle,
  selectIndexableProfiles,
} from "@/lib/profile-seo";
import { getRadarReport } from "@/lib/radar";
import { buildShareMetadata } from "@/lib/sharing";
import { siteUrl } from "@/lib/site-url";
import { matchingTaskGuides } from "@/lib/task-recommender";
import { getToolsReport } from "@/lib/tool-discovery";

export const revalidate = 3600;

type ToolPageProps = {
  params: Promise<{ slug: string }>;
};

async function loadCatalog() {
  const [radarReport, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);
  const entities = buildCatalogEntities({
    tools: toolsReport?.items ?? [],
    items: radarReport?.items ?? [],
    modelTrends: radarReport?.trends?.model_trends?.models ?? [],
    openRouterTrends: radarReport?.trends?.openrouter_trends,
    includeCuratedApps: true,
  });
  return { entities, radarReport };
}

async function loadAllEntities() {
  const { entities } = await loadCatalog();
  return entities;
}

export async function generateStaticParams() {
  const entities = await loadAllEntities();
  // Pre-render every indexable profile (quality gate in lib/profile-seo)
  // so Google's first crawl gets static HTML; thin profiles that stay
  // noindex still render on demand via ISR.
  const indexable = selectIndexableProfiles(entities);
  return entities
    .filter((entity) => indexable.has(entity.slug))
    .map((entity) => ({ slug: entity.slug }));
}

export async function generateMetadata({ params }: ToolPageProps): Promise<Metadata> {
  const { slug } = await params;
  const entities = await loadAllEntities();
  const entity = findCatalogEntityBySlug(entities, slug);
  if (!entity) return { title: "Tool not found" };

  const canonical = `/tools/${entity.slug}`;
  const description = buildProfileMetaDescription(entity);
  const indexable = selectIndexableProfiles(entities).has(entity.slug);

  return {
    title: buildProfileTitle(entity),
    description,
    alternates: { canonical },
    robots: indexable ? undefined : { index: false, follow: true },
    ...buildShareMetadata({
      title: `${entity.title} — AI Tech Radar`,
      description,
      type: "article",
      url: canonical,
    }),
  };
}

export default async function ToolProfilePage({ params }: ToolPageProps) {
  const { slug } = await params;
  const { entities, radarReport } = await loadCatalog();
  const entity = findCatalogEntityBySlug(entities, slug);
  if (!entity) notFound();

  const entityCategories = new Set(entity.categories);
  const alternatives = entities
    .filter((candidate) => candidate.id !== entity.id)
    .map((candidate) => {
      const sharedCategories = candidate.categories.filter((c) => entityCategories.has(c)).length;
      const sameCategory = sharedCategories * 2;
      const freeBonus =
        candidate.costTier === "open_source_free" ? 2 : candidate.costTier === "free_tier" ? 1 : 0;
      return { candidate, score: sameCategory + freeBonus };
    })
    .filter((entry) => entry.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((entry) => entry.candidate);

  // Only surface the badge embed when the badge endpoint will actually
  // resolve this slug; untracked catalog entries would embed a 404 image.
  const badgeSlug = resolveBadgeModel(entity.slug, radarReport, radarReport?.trends ?? null).found
    ? entity.slug
    : null;

  return (
    <>
      <script {...jsonLdScriptAttributes(buildProfileJsonLd(entity, siteUrl))} />
      <ToolIntelligenceProfile
        entity={entity}
        alternatives={alternatives}
        badgeSlug={badgeSlug}
        matchingTasks={matchingTaskGuides(entity).map((guide) => ({
          id: guide.id,
          label: guide.label,
        }))}
      />
    </>
  );
}

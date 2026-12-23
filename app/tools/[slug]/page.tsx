import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ToolIntelligenceProfile } from "@/components/tools/tool-intelligence-profile";
import { resolveBadgeModel } from "@/lib/badge";
import { buildCatalogEntities, findCatalogEntityBySlug } from "@/lib/entities";
import { getRadarReport } from "@/lib/radar";
import { buildShareMetadata } from "@/lib/sharing";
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
  });
  return { entities, radarReport };
}

async function loadAllEntities() {
  const { entities } = await loadCatalog();
  return entities;
}

export async function generateStaticParams() {
  const entities = await loadAllEntities();
  // Pre-render curated enriched profiles plus top 60 catalog entries cleanly at build time;
  // other catalog slugs render on demand via ISR.
  const enriched = entities.filter((entity) => Boolean(entity.enrichment));
  const rest = entities.filter((entity) => !entity.enrichment).slice(0, 60);
  return [...enriched, ...rest].map((entity) => ({ slug: entity.slug }));
}

export async function generateMetadata({ params }: ToolPageProps): Promise<Metadata> {
  const { slug } = await params;
  const entities = await loadAllEntities();
  const entity = findCatalogEntityBySlug(entities, slug);
  if (!entity) return { title: "Tool not found" };

  const canonical = `/tools/${entity.slug}`;
  const description = entity.enrichment?.useCase ?? entity.description;

  return {
    title: `${entity.title} — ${entity.costLabel}`,
    description,
    alternates: { canonical },
    robots: entity.enrichment ? undefined : { index: false, follow: true },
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

  const entityTasks = new Set(entity.tasks);
  const alternatives = entities
    .filter((candidate) => candidate.id !== entity.id)
    .map((candidate) => {
      const sharedTasks = candidate.tasks.filter((task) => entityTasks.has(task)).length;
      const sameCategory = candidate.category === entity.category ? 2 : 0;
      const freeBonus =
        candidate.costTier === "open_source_free" ? 2 : candidate.costTier === "free_tier" ? 1 : 0;
      return { candidate, score: sharedTasks * 3 + sameCategory + freeBonus };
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
    <ToolIntelligenceProfile
      entity={entity}
      alternatives={alternatives}
      badgeSlug={badgeSlug}
    />
  );
}

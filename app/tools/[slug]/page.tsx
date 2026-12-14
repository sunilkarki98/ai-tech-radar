import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ToolIntelligenceProfile } from "@/components/tools/tool-intelligence-profile";
import { findWorkflowsReferencingEntity, CURATED_WORKFLOWS } from "@/data/workflows";
import { buildCatalogEntities, findCatalogEntityBySlug } from "@/lib/entities";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";

export const revalidate = 3600;

type ToolPageProps = {
  params: Promise<{ slug: string }>;
};

async function loadAllEntities() {
  const [radarReport, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);
  return buildCatalogEntities({
    tools: toolsReport?.items ?? [],
    items: radarReport?.items ?? [],
    modelTrends: radarReport?.trends?.model_trends?.models ?? [],
    openRouterTrends: radarReport?.trends?.openrouter_trends,
  });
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
  const displayTitle = entity.displayTitle ?? entity.title;
  const description = entity.enrichment?.useCase ?? entity.description;

  return {
    title: `${displayTitle} — ${entity.costLabel}`,
    description,
    alternates: { canonical },
    robots: entity.enrichment ? undefined : { index: false, follow: true },
    openGraph: {
      title: `${displayTitle} — AI Tech Radar`,
      description,
      type: "article",
      url: canonical,
    },
  };
}

export default async function ToolProfilePage({ params }: ToolPageProps) {
  const { slug } = await params;
  const entities = await loadAllEntities();
  const entity = findCatalogEntityBySlug(entities, slug);
  if (!entity) notFound();

  const directWorkflows = findWorkflowsReferencingEntity(entity.slug);
  const relatedWorkflows =
    directWorkflows.length > 0
      ? directWorkflows
      : CURATED_WORKFLOWS.filter((wf) => entity.tasks.includes(wf.taskId)).slice(0, 2);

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

  return (
    <ToolIntelligenceProfile
      entity={entity}
      alternatives={alternatives}
      workflows={relatedWorkflows}
      workflowsAreDirectMatches={directWorkflows.length > 0}
    />
  );
}

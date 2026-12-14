import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WorkflowDetailView } from "@/components/workflows/workflow-detail-view";
import { CURATED_WORKFLOWS, getWorkflowBySlug } from "@/data/workflows";
import { buildCatalogEntities, findCatalogEntityBySlug, type CatalogEntity } from "@/lib/entities";
import { getRadarReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";

export const revalidate = 3600;

export async function generateStaticParams() {
  return CURATED_WORKFLOWS.map((workflow) => ({ slug: workflow.slug }));
}

type WorkflowPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: WorkflowPageProps): Promise<Metadata> {
  const { slug } = await params;
  const workflow = getWorkflowBySlug(slug);
  if (!workflow) return { title: "Workflow not found" };

  const canonical = `/workflows/${workflow.slug}`;
  return {
    title: `${workflow.title} — Workflow Guide`,
    description: workflow.summary,
    alternates: { canonical },
    openGraph: {
      title: `${workflow.title} — AI Tech Radar`,
      description: workflow.summary,
      type: "article",
      url: canonical,
    },
  };
}

export default async function WorkflowDetailPage({ params }: WorkflowPageProps) {
  const { slug } = await params;
  const workflow = getWorkflowBySlug(slug);
  if (!workflow) notFound();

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

  const entitiesBySlug: Record<string, CatalogEntity> = {};
  for (const step of workflow.steps) {
    const match = findCatalogEntityBySlug(entities, step.recommendedToolSlug);
    if (match) entitiesBySlug[step.recommendedToolSlug] = match;
  }

  return <WorkflowDetailView workflow={workflow} entitiesBySlug={entitiesBySlug} />;
}

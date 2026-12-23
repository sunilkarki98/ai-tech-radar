import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { TaskGuide, type TaskStepView } from "@/components/tasks/task-guide";
import { buildCatalogEntities, catalogEntityToSavedModel } from "@/lib/entities";
import { getRadarReport } from "@/lib/radar";
import { buildShareMetadata } from "@/lib/sharing";
import { siteUrl } from "@/lib/site-url";
import { TASK_GUIDES, getTaskGuide, recommendTask } from "@/lib/task-recommender";
import { getToolsReport } from "@/lib/tool-discovery";

export const revalidate = 3600;

type TaskPageProps = { params: Promise<{ task: string }> };

export function generateStaticParams() {
  return TASK_GUIDES.map((guide) => ({ task: guide.id }));
}

export async function generateMetadata({ params }: TaskPageProps): Promise<Metadata> {
  const { task } = await params;
  const guide = getTaskGuide(task);
  if (!guide) return {};
  const title = `${guide.headline} — AI Tech Radar`;
  return {
    title,
    description: guide.description,
    alternates: { canonical: `${siteUrl}/tasks/${guide.id}` },
    ...buildShareMetadata({ title, description: guide.description, url: `${siteUrl}/tasks/${guide.id}` }),
  };
}

export default async function TaskPage({ params }: TaskPageProps) {
  const { task } = await params;
  const guide = getTaskGuide(task);
  if (!guide) notFound();

  const [radarReport, toolsReport] = await Promise.all([getRadarReport(), getToolsReport()]);
  const entities = buildCatalogEntities({
    tools: toolsReport?.items ?? [],
    items: radarReport?.items ?? [],
    modelTrends: radarReport?.trends?.model_trends?.models ?? [],
    openRouterTrends: radarReport?.trends?.openrouter_trends,
  });

  const steps: TaskStepView[] = recommendTask(entities, guide).map(({ step, picks, matchCount }) => ({
    id: step.id,
    label: step.label,
    hint: step.hint,
    matchCount,
    picks: picks.map(({ label, entity, why }) => ({
      label,
      slug: entity.slug,
      title: entity.title,
      description: entity.description,
      costLabel: entity.costLabel,
      why,
      ...(entity.tool ? { tool: entity.tool } : {}),
      ...(!entity.tool && entity.radarItem ? { item: entity.radarItem } : {}),
      ...(!entity.tool && !entity.radarItem
        ? { model: catalogEntityToSavedModel(entity) ?? undefined }
        : {}),
    })),
  }));

  return (
    <main className="marketing-shell" id="main-content">
      <SiteHeader variant="marketing" />
      <TaskGuide
        guideId={guide.id}
        headline={`${guide.emoji} ${guide.headline}`}
        description={guide.description}
        steps={steps}
      />
    </main>
  );
}

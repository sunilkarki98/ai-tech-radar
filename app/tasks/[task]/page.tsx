import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { buildItemList, jsonLdScriptAttributes } from "@/lib/breadcrumb-schema";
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
  // Layout title template appends "| AI Tech Radar".
  const title = `${guide.headline} — free & open-source picks`;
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
    includeCuratedApps: true,
    trends: radarReport?.trends,
  });

  const steps: TaskStepView[] = recommendTask(entities, guide).map(({ step, picks, matchCount, allTimePopular, advanced }) => ({
    id: step.id,
    label: step.label,
    hint: step.hint,
    matchCount,
    ...(allTimePopular
      ? { allTimePopular: { slug: allTimePopular.entity.slug, title: allTimePopular.entity.title, why: allTimePopular.why } }
      : {}),
    ...(advanced?.length
      ? { advanced: advanced.map(({ entity, why }) => ({ slug: entity.slug, title: entity.title, why })) }
      : {}),
    picks: picks.map(({ label, entity, why, risingLabel }) => ({
      label,
      slug: entity.slug,
      title: entity.title,
      description: entity.description,
      costLabel: entity.costLabel,
      sourceHref: entity.sourceHref,
      why,
      ...(risingLabel ? { risingLabel } : {}),
      ...(entity.tool ? { tool: entity.tool } : {}),
      ...(!entity.tool && entity.radarItem ? { item: entity.radarItem } : {}),
      ...(!entity.tool && !entity.radarItem
        ? { model: catalogEntityToSavedModel(entity) ?? undefined }
        : {}),
    })),
  }));

  const itemList = buildItemList(
    guide.headline,
    `/tasks/${guide.id}`,
    steps.flatMap((step) =>
      step.picks.map((pick) => ({
        name: pick.title,
        href: `/tools/${pick.slug}`,
        description: `${step.label}: ${pick.label}. ${pick.risingLabel ? `${pick.risingLabel}. ` : ""}${pick.why}. ${pick.costLabel}.`,
      })),
    ),
    siteUrl,
    guide.description,
  );

  return (
    <main className="marketing-shell" id="main-content" tabIndex={-1}>
      {itemList && <script {...jsonLdScriptAttributes(itemList)} />}
      <SiteHeader variant="marketing" />
      <TaskGuide
        guideId={guide.id}
        emoji={guide.emoji}
        headline={guide.headline}
        description={guide.description}
        steps={steps}
      />
      <SiteFooter variant="marketing" />
    </main>
  );
}

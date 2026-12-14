import type { Metadata } from "next";
import { WorkflowsIndexView } from "@/components/workflows/workflows-index-view";
import { getRouteSearchParam, type RouteSearchParams } from "@/lib/route-search-params";
import { TASK_DEFINITIONS, type TaskCategoryId } from "@/lib/taxonomy";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Workflow Library — Step-by-Step AI Processes",
  description:
    "Discover practical end-to-end AI workflows using free, open-source, and vetted tools with required inputs, step instructions, and example prompts.",
  alternates: { canonical: "/workflows" },
  openGraph: {
    title: "Workflow Library — AI Tech Radar",
    description:
      "Discover practical end-to-end AI workflows using free, open-source, and vetted tools.",
    type: "website",
    url: "/workflows",
  },
};

export default async function WorkflowsPage({
  searchParams,
}: {
  searchParams?: Promise<RouteSearchParams>;
}) {
  const resolved = searchParams ? await searchParams : {};
  const rawTask = getRouteSearchParam(resolved, "task");
  const initialTask: TaskCategoryId | "all" = TASK_DEFINITIONS.some((t) => t.id === rawTask)
    ? (rawTask as TaskCategoryId)
    : "all";

  return <WorkflowsIndexView initialTask={initialTask} />;
}

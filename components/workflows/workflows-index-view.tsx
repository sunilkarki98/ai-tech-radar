"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Workflow } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import { CURATED_WORKFLOWS } from "@/data/workflows";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { TASK_DEFINITIONS, type TaskCategoryId } from "@/lib/taxonomy";
import styles from "./workflows.module.css";

const TASK_BY_ID = new Map(TASK_DEFINITIONS.map((task) => [task.id, task]));

export function WorkflowsIndexView({
  initialTask = "all",
}: {
  initialTask?: TaskCategoryId | "all";
}) {
  const [selectedTask, setSelectedTask] = useState<TaskCategoryId | "all">(initialTask);
  const { profile, isReady, toggleSavedWorkflow } = usePersonalRadar();

  const availableTasks = useMemo(
    () =>
      TASK_DEFINITIONS.filter((task) =>
        CURATED_WORKFLOWS.some((wf) => wf.taskId === task.id),
      ),
    [],
  );

  const visibleWorkflows = useMemo(
    () =>
      selectedTask === "all"
        ? CURATED_WORKFLOWS
        : CURATED_WORKFLOWS.filter((wf) => wf.taskId === selectedTask),
    [selectedTask],
  );

  return (
    <div className={`dashboard-shell ${styles.shell}`}>
      <SiteHeader variant="dashboard" activePage="workflows" />

      <main className={styles.main} id="main-content">
        <header className={styles.header}>
          <span className={styles.kicker}>
            <Workflow size={14} aria-hidden="true" />
            Workflow Library
          </span>
          <h1>Practical step-by-step AI workflows</h1>
          <p>
            Connect verified tools and open-source projects into complete repeatable processes — with inputs, free-first options, example prompts, and known limitations.
          </p>
        </header>

        <div className={styles.filterRow} role="group" aria-label="Filter workflows by task">
          <button
            type="button"
            className={`${styles.filterChip} ${selectedTask === "all" ? styles.activeChip : ""}`}
            aria-pressed={selectedTask === "all"}
            onClick={() => setSelectedTask("all")}
          >
            All workflows ({CURATED_WORKFLOWS.length})
          </button>
          {availableTasks.map((task) => (
            <button
              key={task.id}
              type="button"
              className={`${styles.filterChip} ${selectedTask === task.id ? styles.activeChip : ""}`}
              aria-pressed={selectedTask === task.id}
              onClick={() => setSelectedTask(task.id)}
            >
              {task.shortLabel}
            </button>
          ))}
        </div>

        <section className={styles.grid} aria-label="Curated workflows">
          {visibleWorkflows.map((workflow) => {
            const task = TASK_BY_ID.get(workflow.taskId);
            const isSaved = profile.savedWorkflows.some((entry) => entry.slug === workflow.slug);

            return (
              <article key={workflow.slug} className={styles.card}>
                <div className={styles.cardTop}>
                  <div className={styles.badgeRow}>
                    <span className={styles.costBadge}>{workflow.costProfile}</span>
                    {task && <span className={styles.taskBadge}>{task.shortLabel}</span>}
                    <span className={styles.taskBadge}>{workflow.steps.length} steps</span>
                  </div>

                  <h2>
                    <Link href={`/workflows/${workflow.slug}`}>{workflow.title}</Link>
                  </h2>
                  <p>{workflow.summary}</p>
                </div>

                <div>
                  <div className={styles.stepChain}>
                    <strong>Tools:</strong>{" "}
                    <span>
                      {workflow.steps.map((step) => step.recommendedToolTitle).join(" -> ")}
                    </span>
                  </div>

                  <div className={styles.cardFooter} style={{ marginTop: 14 }}>
                    <Link href={`/workflows/${workflow.slug}`} className={styles.openGuideBtn}>
                      Open workflow <ArrowRight size={14} aria-hidden="true" />
                    </Link>

                    <WatchlistBookmarkButton
                      itemName={workflow.title}
                      itemType="workflow"
                      visibleLabel={isSaved ? "Saved" : "Save workflow"}
                      isSaved={isSaved}
                      isReady={isReady}
                      onToggle={() => toggleSavedWorkflow(workflow.slug)}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
}

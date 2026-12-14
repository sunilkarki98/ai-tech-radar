"use client";

import Link from "next/link";
import { ArrowUpRight, Workflow } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import type { CuratedWorkflow } from "@/data/workflows";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import type { CatalogEntity } from "@/lib/entities";
import { TASK_DEFINITIONS } from "@/lib/taxonomy";
import styles from "./workflows.module.css";

const TASK_BY_ID = new Map(TASK_DEFINITIONS.map((task) => [task.id, task]));

export function WorkflowDetailView({
  workflow,
  entitiesBySlug,
}: {
  workflow: CuratedWorkflow;
  entitiesBySlug: Record<string, CatalogEntity>;
}) {
  const { profile, isReady, toggleSavedWorkflow } = usePersonalRadar();
  const isSaved = profile.savedWorkflows.some((entry) => entry.slug === workflow.slug);
  const task = TASK_BY_ID.get(workflow.taskId);

  return (
    <div className={`dashboard-shell ${styles.shell}`}>
      <SiteHeader variant="dashboard" activePage="workflows" />

      <main className={styles.main} id="main-content">
        <Breadcrumbs
          items={[
            { label: "Workflows", href: "/workflows" },
            ...(task ? [{ label: task.shortLabel, href: `/workflows?task=${task.id}` }] : []),
            { label: workflow.title },
          ]}
        />

        <section className={styles.detailHero}>
          <div className={styles.detailIntro}>
            <div className={styles.badgeRow}>
              <span className={styles.costBadge}>{workflow.costProfile}</span>
              <span className={styles.taskBadge}>{workflow.steps.length} steps</span>
              <span className={styles.taskBadge}>{workflow.estimatedTime}</span>
            </div>
            <h1>{workflow.title}</h1>
            <p>{workflow.summary}</p>
            <p>
              <strong>Outcome:</strong> {workflow.intendedOutcome} ·{" "}
              <strong>Cost note:</strong> {workflow.estimatedCostNote}
            </p>
          </div>

          <WatchlistBookmarkButton
            itemName={workflow.title}
            itemType="workflow"
            visibleLabel={isSaved ? "Saved in Watchlist" : "Save workflow"}
            isSaved={isSaved}
            isReady={isReady}
            onToggle={() => toggleSavedWorkflow(workflow.slug)}
          />
        </section>

        <div className={styles.ioGrid}>
          <section className={styles.infoBox} aria-label="Inputs and prerequisites">
            <h2>Required inputs & dependencies</h2>
            <ul>
              {workflow.inputs.map((item) => (
                <li key={item}>{item}</li>
              ))}
              {workflow.dependencies.map((dep) => (
                <li key={dep}>{dep}</li>
              ))}
            </ul>
          </section>

          <section className={styles.infoBox} aria-label="Outputs and limitations">
            <h2>Expected outputs & known limitations</h2>
            <ul>
              {workflow.expectedOutputs.map((output) => (
                <li key={output}>{output}</li>
              ))}
              {workflow.limitations.map((limit) => (
                <li key={limit}>{limit}</li>
              ))}
            </ul>
          </section>
        </div>

        <section className={styles.stepsSection} aria-label="Workflow steps">
          <h2>
            <Workflow size={18} style={{ display: "inline", verticalAlign: "-3px", marginRight: 8 }} aria-hidden="true" />
            Step-by-step execution
          </h2>
          <ol className={styles.stepList}>
            {workflow.steps.map((step) => {
              const linkedEntity = entitiesBySlug[step.recommendedToolSlug];
              return (
                <li key={step.stepNumber} className={styles.stepCard}>
                  <div className={styles.stepHeader}>
                    <span className={styles.stepNumber}>Step {step.stepNumber}</span>
                    <div className={styles.badgeRow}>
                      {linkedEntity ? (
                        <Link
                          href={`/tools/${step.recommendedToolSlug}`}
                          className={styles.toolChipLink}
                        >
                          {step.recommendedToolTitle}
                        </Link>
                      ) : (
                        <span className={styles.toolChipLink} aria-disabled="true">
                          {step.recommendedToolTitle} · listing unavailable
                        </span>
                      )}
                      {linkedEntity && (
                        <a
                          href={linkedEntity.sourceHref}
                          target="_blank"
                          rel="noreferrer"
                          className={styles.toolChipLink}
                        >
                          Open source <ArrowUpRight size={13} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>

                  <h3>{step.title}</h3>
                  <p>{step.action}</p>

                  {step.examplePrompt && (
                    <div className={styles.promptBlock}>
                      <strong>Example prompt</strong>
                      <span>{step.examplePrompt}</span>
                    </div>
                  )}

                  {(step.freeAlternativeNote || step.paidAlternativeNote) && (
                    <div className={styles.altNotes}>
                      {step.freeAlternativeNote && (
                        <div>
                          <strong>Free / Open option:</strong> {step.freeAlternativeNote}
                        </div>
                      )}
                      {step.paidAlternativeNote && (
                        <div>
                          <strong>Hosted / Paid option:</strong> {step.paidAlternativeNote}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      </main>
    </div>
  );
}

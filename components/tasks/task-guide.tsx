"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowUpRight, Bookmark, BookmarkCheck } from "lucide-react";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { trackEvent } from "@/lib/analytics";
import { ShareButton } from "@/components/ui/share-actions";
import { dedupePicksBySlug } from "@/lib/task-recommender";
import type { DiscoveredTool, RadarItem, SavedModel } from "@/types/radar";
import styles from "./task-guide.module.css";

export interface TaskPickView {
  label: string;
  slug: string;
  title: string;
  description: string;
  costLabel: string;
  sourceHref?: string;
  why: string;
  risingLabel?: string;
  tool?: DiscoveredTool;
  item?: RadarItem;
  model?: SavedModel;
}

export interface TaskStepView {
  id: string;
  label: string;
  hint: string;
  matchCount: number;
  picks: TaskPickView[];
  allTimePopular?: { slug: string; title: string; why: string };
  advanced?: Array<{ slug: string; title: string; why: string }>;
}

export function TaskGuide({
  guideId,
  emoji,
  headline,
  description,
  steps,
}: {
  guideId: string;
  /** Decorative only; hidden from screen readers in the H1. */
  emoji?: string;
  headline: string;
  description: string;
  steps: TaskStepView[];
}) {
  const { profile, isReady, toggleSaved, toggleSavedTool, toggleSavedModel } =
    usePersonalRadar([]);

  useEffect(() => {
    trackEvent("task_view", { task: guideId });
  }, [guideId]);

  function isSaved(pick: TaskPickView): boolean {
    if (pick.tool) return profile.savedTools.some((saved) => saved.url === pick.tool?.url);
    if (pick.item) return profile.savedItems.some((saved) => saved.url === pick.item?.url);
    if (pick.model) return profile.savedModels.some((saved) => saved.id === pick.model?.id);
    return false;
  }

  function toggle(pick: TaskPickView) {
    if (pick.tool) toggleSavedTool(pick.tool);
    else if (pick.item) toggleSaved(pick.item);
    else if (pick.model) toggleSavedModel(pick.model);
  }

  // The same tool can win two steps; dedupe by slug so "Save all" toggles
  // each pick once (toggling twice would unsave it) and counts it once.
  // Picks with no saveable target (e.g. a model that cannot be saved)
  // are excluded so the count only promises saves that can happen.
  const allPicks = dedupePicksBySlug(steps.flatMap((step) => step.picks));
  const unsaved = allPicks.filter(
    (pick) => (pick.tool || pick.item || pick.model) && !isSaved(pick),
  );

  function saveAll() {
    for (const pick of unsaved) toggle(pick);
    trackEvent("task_pick_click", { task: guideId, action: "save_all", count: unsaved.length });
  }

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <h1>{emoji ? <span aria-hidden="true">{emoji} </span> : null}{headline}</h1>
        <p>{description}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.saveAll} onClick={saveAll} disabled={!isReady || unsaved.length === 0}>
            {unsaved.length === 0 ? "All saved to Toolkit ✓" : `Save all ${unsaved.length} to Toolkit`}
          </button>
          <ShareButton title={headline} text={description} />
        </div>
      </header>

      {steps.map((step, index) => (
        <section key={step.id} className={styles.step} aria-labelledby={`step-${step.id}`}>
          <h2 id={`step-${step.id}`}>
            {index + 1}. {step.label}
          </h2>
          <p className={styles.hint}>{step.hint}</p>
          {step.picks.length === 0 ? (
            <p className={styles.watching}>
              Still watching — no strong match in today&apos;s catalog yet. We would rather show
              nothing than recommend the wrong tool.
            </p>
          ) : (
            <ul className={styles.picks}>
              {step.picks.map((pick) => (
                <li key={`${step.id}-${pick.slug}`} className={styles.pick}>
                  <div className={styles.pickMain}>
                    <span className={styles.label}>{pick.label}</span>
                    <Link
                      href={`/tools/${pick.slug}`}
                      className={styles.title}
                      onClick={() =>
                        trackEvent("task_pick_click", {
                          task: guideId,
                          step: step.id,
                          slug: pick.slug,
                          label: pick.label,
                        })
                      }
                    >
                      {pick.title} <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                    <p className={styles.desc}>{pick.description}</p>
                    {pick.risingLabel ? (
                      <p className={styles.rising}>{pick.risingLabel}</p>
                    ) : null}
                    <p className={styles.why}>
                      {pick.why} · {pick.costLabel}
                      {pick.sourceHref ? (
                        <> · <a href={pick.sourceHref} target="_blank" rel="noreferrer">Try it ↗</a></>
                      ) : null}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={styles.save}
                    onClick={() => toggle(pick)}
                    disabled={!isReady}
                    aria-pressed={isSaved(pick)}
                    aria-label={`${isSaved(pick) ? "Remove" : "Save"} ${pick.title} ${isSaved(pick) ? "from" : "to"} Toolkit`}
                  >
                    {isSaved(pick) ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
                    {isSaved(pick) ? "Saved" : "Save"}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {step.advanced?.length ? (
            <p className={styles.allTime}>
              Advanced / open-source:{" "}
              {step.advanced.map((entry, i) => (
                <span key={entry.slug}>
                  {i > 0 ? " · " : ""}
                  <Link href={`/tools/${entry.slug}`}>{entry.title}</Link> — {entry.why}
                </span>
              ))}
            </p>
          ) : null}
          {step.allTimePopular ? (
            <p className={styles.allTime}>
              All-time popular:{" "}
              <Link href={`/tools/${step.allTimePopular.slug}`}>{step.allTimePopular.title}</Link>
              {" · "}{step.allTimePopular.why}
            </p>
          ) : null}
          {step.picks.length > 0 && step.matchCount <= 2 ? (
            <p className={styles.watching}>Few matches in today&apos;s catalog — still watching this step.</p>
          ) : null}
        </section>
      ))}

      <p className={styles.note}>
        Main picks are ready-to-use apps on non-coding tasks; repos and models that need setup sit in the Advanced line. Paid never buys position. Prices are checked on the official site; unknown cost stays unknown and is never labelled Best free.
      </p>
    </div>
  );
}

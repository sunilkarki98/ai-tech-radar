"use client";

import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { useVisitSnapshot } from "@/hooks/use-visit-snapshot";
import { formatCompactCount } from "@/lib/format";
import { normalizeWatchlistUrl } from "@/lib/personal-radar-updates";
import type { SavedSignalCandidate } from "@/lib/since-candidates";
import {
  VISIT_MEMORY_KEY,
  computeSignalDelta,
  markReviewed,
  markSeen,
  parseVisitMemory,
  recordVisit,
  selectSinceLastVisit,
  serializeVisitMemory,
  type SinceCandidate,
  type SinceItem,
} from "@/lib/visit-memory";
import styles from "./toolkit-workspace.module.css";

export interface SavedChange {
  slug: string;
  url: string;
  title: string;
  label: string;
}

interface PanelSnapshot {
  isReturning: boolean;
  sinceMs: number | null;
  newItems: SinceItem[];
  savedChanges: SavedChange[];
}

function deltaLabel(delta: number, metricLabel: string): string {
  const sign = delta > 0 ? "+" : "−";
  const value = formatCompactCount(Math.abs(delta)) ?? String(Math.abs(delta));
  return `${sign}${value} ${metricLabel}`;
}

/**
 * Toolkit-top details for the homepage one-liner: new tools since the
 * last visit + saved tools that changed. Snapshot is computed once on
 * mount and the diff is then marked reviewed, so reading the details
 * does not erase them mid-view and the homepage line clears afterwards.
 */
export function SinceLastVisitPanel({
  candidates,
  savedSignals,
  savedEntries,
  isReady,
  onSavedChanges,
}: {
  candidates: SinceCandidate[];
  savedSignals: SavedSignalCandidate[];
  /** Saved toolkit entries: profile slug + source URL + title. */
  savedEntries: Array<{ slug: string; url: string; title: string }>;
  isReady: boolean;
  /** Lets the saved list render the same change badges. */
  onSavedChanges?: (changes: SavedChange[]) => void;
}) {
  const viewedRef = useRef(false);

  const savedKey = useMemo(
    () => savedEntries.map((entry) => entry.slug).sort().join(","),
    [savedEntries],
  );
  const candidateKey = candidates.map((c) => `${c.slug}:${c.firstObserved}`).join(",");

  const snapshot = useVisitSnapshot<PanelSnapshot>(
    isReady ? `toolkit:${candidateKey}|${savedKey}` : "toolkit:waiting",
    () => {
      if (!isReady) {
        return { isReturning: false, sinceMs: null, newItems: [], savedChanges: [] };
      }
      try {
        const memory = parseVisitMemory(window.localStorage.getItem(VISIT_MEMORY_KEY));
        const recorded = recordVisit(memory, Date.now());
        const newItems = recorded.isReturning
          ? selectSinceLastVisit(candidates, recorded.sinceMs, recorded.memory.seenSlugs, 12)
          : [];

        const signalBySlug = new Map(savedSignals.map((signal) => [signal.slug, signal]));
        const signalByUrl = new Map(
          savedSignals.map((signal) => [normalizeWatchlistUrl(signal.url), signal]),
        );
        const savedChanges: SavedChange[] = [];
        if (recorded.isReturning) {
          for (const entry of savedEntries) {
            const signal =
              signalBySlug.get(entry.slug) ??
              signalByUrl.get(normalizeWatchlistUrl(entry.url));
            if (!signal) continue;
            const delta = computeSignalDelta(signal.observations, recorded.sinceMs);
            if (!delta || delta.delta <= 0) continue;
            savedChanges.push({
              slug: entry.slug,
              url: entry.url,
              title: entry.title,
              label: deltaLabel(delta.delta, signal.metricLabel),
            });
          }
        }

        // Details are on screen now: mark this diff reviewed so the
        // homepage line clears, without hiding the snapshot above.
        const reviewed = markReviewed(recorded.memory, recorded.sinceMs);
        window.localStorage.setItem(VISIT_MEMORY_KEY, serializeVisitMemory(reviewed));

        return {
          isReturning: recorded.isReturning,
          sinceMs: recorded.sinceMs,
          newItems,
          savedChanges,
        };
      } catch {
        return { isReturning: false, sinceMs: null, newItems: [], savedChanges: [] };
      }
    },
  );

  const savedChanges = snapshot?.savedChanges;
  useEffect(() => {
    if (savedChanges) onSavedChanges?.(savedChanges);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedChanges]);

  const hasNews =
    snapshot !== null && (snapshot.newItems.length > 0 || snapshot.savedChanges.length > 0);

  useEffect(() => {
    if (!snapshot?.isReturning || viewedRef.current) return;
    viewedRef.current = true;
    trackEvent("since_last_visit_view", {
      surface: "toolkit",
      new_count: snapshot.newItems.length,
      saved_changed_count: snapshot.savedChanges.length,
    });
  }, [snapshot]);

  if (!snapshot || !snapshot.isReturning) return null;

  const markItemSeen = (slug: string) => {
    try {
      const memory = parseVisitMemory(window.localStorage.getItem(VISIT_MEMORY_KEY));
      window.localStorage.setItem(
        VISIT_MEMORY_KEY,
        serializeVisitMemory(markSeen(memory, [slug])),
      );
    } catch {
      // Storage unavailable: the visit simply is not remembered.
    }
  };

  return (
    <section className={styles.updatesPanel} aria-label="New since your last visit">
      <div className={styles.updatesHeader}>
        <h2>Since your last visit</h2>
      </div>

      {!hasNews ? (
        <p className={styles.metaCaption}>
          <Check size={14} aria-hidden="true" /> You&apos;re caught up — nothing new since
          your last visit.
        </p>
      ) : (
        <>
          {snapshot.savedChanges.length > 0 && (
            <>
              <p className={styles.metaCaption}>Your saved tools changed</p>
              <ul className={styles.updateList}>
                {snapshot.savedChanges.map((change) => (
                  <li key={change.slug} className={styles.updateRow}>
                    <div>
                      <strong>{change.title}</strong>{" "}
                      <span>— {change.label} since your last visit</span>
                    </div>
                    <Link
                      href={`/tools/${change.slug}`}
                      onClick={() =>
                        trackEvent("toolkit_change_click", { slug: change.slug })
                      }
                    >
                      View <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}

          {snapshot.newItems.length > 0 && (
            <>
              <p className={styles.metaCaption}>New since your last visit</p>
              <ul className={styles.updateList}>
                {snapshot.newItems.map((item) => (
                  <li
                    key={item.slug}
                    className={styles.updateRow}
                    style={item.seen ? { opacity: 0.55 } : undefined}
                  >
                    <div>
                      <strong>{item.title}</strong>{" "}
                      <span>
                        — {item.category}
                        {item.seen ? " · seen" : " · new"}
                      </span>
                    </div>
                    <Link
                      href={`/tools/${item.slug}`}
                      onClick={() => {
                        markItemSeen(item.slug);
                        trackEvent("since_last_visit_click", {
                          surface: "toolkit",
                          slug: item.slug,
                        });
                      }}
                    >
                      View <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
              <p className={styles.metaCaption}>
                <Check size={14} aria-hidden="true" /> You&apos;re caught up.
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}

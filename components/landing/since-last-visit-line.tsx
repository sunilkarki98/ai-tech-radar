"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { useVisitSnapshot } from "@/hooks/use-visit-snapshot";
import { trackEvent } from "@/lib/analytics";
import { normalizeWatchlistUrl } from "@/lib/personal-radar-updates";
import {
  VISIT_MEMORY_KEY,
  countSinceLastVisit,
  isReviewed,
  parseVisitMemory,
  recordVisit,
  serializeVisitMemory,
} from "@/lib/visit-memory";
import styles from "./home-briefing.module.css";

/**
 * One clean line for returning visitors — no box, no list on the homepage.
 * Details live on the Toolkit page. First visit / nothing new / already
 * reviewed: renders nothing, homepage stays clean.
 */
export function SinceLastVisitLine({ candidates }: { candidates: Array<{ slug: string; firstObserved: string }> }) {
  const { profile, isReady } = usePersonalRadar();
  const viewedRef = useRef(false);

  const candidateKey = candidates.map((c) => `${c.slug}:${c.firstObserved}`).join(",");
  const newCount = useVisitSnapshot<number>(`home:${candidateKey}`, () => {
    try {
      const memory = parseVisitMemory(window.localStorage.getItem(VISIT_MEMORY_KEY));
      const recorded = recordVisit(memory, Date.now());
      window.localStorage.setItem(VISIT_MEMORY_KEY, serializeVisitMemory(recorded.memory));
      if (!recorded.isReturning || isReviewed(recorded.memory, recorded.sinceMs)) return 0;
      return countSinceLastVisit(candidates, recorded.sinceMs);
    } catch {
      return 0;
    }
  });

  const savedChangedCount = isReady
    ? new Set(
        profile.savedProjectUpdates.map((update) => normalizeWatchlistUrl(update.item.url)),
      ).size
    : 0;

  const show = newCount !== null && (newCount > 0 || savedChangedCount > 0);

  useEffect(() => {
    if (!show || viewedRef.current) return;
    viewedRef.current = true;
    trackEvent("since_last_visit_view", {
      surface: "home",
      new_count: newCount ?? 0,
      saved_changed_count: savedChangedCount,
    });
  }, [show, newCount, savedChangedCount]);

  if (!show) return null;

  const parts: string[] = [];
  if (newCount && newCount > 0) {
    parts.push(`${newCount} new ${newCount === 1 ? "tool" : "tools"} since your last visit`);
  }
  if (savedChangedCount > 0) {
    parts.push(
      `${savedChangedCount} saved ${savedChangedCount === 1 ? "tool" : "tools"} changed`,
    );
  }

  return (
    <p className={styles.sinceLine}>
      <span aria-hidden="true">👋</span> {parts.join(" · ")}{" "}
      <Link
        href="/watchlist"
        className={styles.sinceLineButton}
        onClick={() =>
          trackEvent("since_last_visit_click", {
            surface: "home",
            new_count: newCount ?? 0,
            saved_changed_count: savedChangedCount,
          })
        }
      >
        See details <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </p>
  );
}

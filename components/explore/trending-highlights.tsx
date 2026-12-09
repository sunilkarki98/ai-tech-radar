import Link from "next/link";
import { ArrowUpRight, TrendingUp } from "lucide-react";
import { getExploreTrendingProjects } from "@/lib/explore-trends";
import { formatCompactCount, formatShortDate } from "@/lib/format";
import type { RadarReport } from "@/types/radar";
import styles from "./trending-highlights.module.css";

export function TrendingHighlights({ radarReport }: { radarReport: RadarReport | null }) {
  const projects = getExploreTrendingProjects(radarReport, 3);

  return (
    <section className={styles.section} aria-labelledby="explore-trending-title" id="trending">
      <div className={styles.heading}>
        <div>
          <span className={styles.eyebrow}><TrendingUp size={14} aria-hidden="true" /> Momentum</span>
          <h2 id="explore-trending-title">Trending now</h2>
          <p>Open-source projects gaining GitHub stars across at least seven days, ranked by average daily gain.</p>
        </div>
        <Link href="/trending" className={styles.moreLink}>
          More trend data <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>

      {projects.length > 0 ? (
        <ol className={styles.items}>
          {projects.map((project, index) => (
            <li key={project.url} className={styles.item}>
              <span className={styles.rank}>{String(index + 1).padStart(2, "0")}</span>
              <div className={styles.copy}>
                <a href={project.url} target="_blank" rel="noreferrer">{project.title}</a>
                <span>{project.category} · {formatShortDate(project.fromDate)}–{formatShortDate(project.toDate)}</span>
              </div>
              <strong>+{formatCompactCount(project.delta)} <small>stars · {project.starsPerDay.toFixed(1)}/day</small></strong>
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.empty}>
          The seven-day baseline is still building. Trend highlights appear when enough comparable history is available.
        </p>
      )}
      <p className={styles.note}>Ranked by average daily gain; a momentum signal, not a quality score or endorsement.</p>
    </section>
  );
}

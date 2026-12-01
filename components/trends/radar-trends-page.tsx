import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, GitBranch, GitFork, Star } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { getProjectSlug } from "@/lib/project-slug";
import type { RadarProjectTrend, RadarTrendsReport } from "@/types/radar";
import styles from "./radar-trends.module.css";

type TrendsPageProps = {
  trends: RadarTrendsReport | null;
};

function formatCount(value: number | null | undefined) {
  return typeof value === "number" ? new Intl.NumberFormat("en").format(value) : "—";
}

function formatDate(value: string | null | undefined) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" });
}

function latestObservation(project: RadarProjectTrend) {
  return project.observations[project.observations.length - 1];
}

function changeLabel(change: number | undefined) {
  if (typeof change !== "number") return "Building history";
  if (change > 0) return `+${formatCount(change)}`;
  return formatCount(change);
}

function ChangeValue({ value }: { value: number | undefined }) {
  if (typeof value !== "number") return <span className={styles.pending}>Building history</span>;
  const className = value > 0 ? styles.positive : value < 0 ? styles.negative : styles.neutral;
  return (
    <span className={className}>
      {value > 0 ? <ArrowUpRight size={14} /> : value < 0 ? <ArrowDownRight size={14} /> : null}
      {changeLabel(value)}
    </span>
  );
}

export function RadarTrendsPage({ trends }: TrendsPageProps) {
  const projects = trends?.projects ?? [];
  const ready7d = projects.filter((project) => project.change_7d !== null);
  const ready30d = projects.filter((project) => project.change_30d !== null);
  const rising = projects
    .filter((project) => (project.change_7d?.stars?.delta ?? 0) > 0)
    .sort((a, b) => (b.change_7d?.stars?.delta ?? 0) - (a.change_7d?.stars?.delta ?? 0))
    .slice(0, 12);

  return (
    <main className="dashboard-shell">
      <SiteHeader variant="dashboard" />
      <div className={styles.page}>
        <header className={styles.intro}>
          <div className={styles.breadcrumb}>
            <span>AI TECH RADAR</span><span>/</span><strong>HISTORICAL TRENDS</strong>
          </div>
          <div className={styles.eyebrow}><BarChart3 size={15} /> PROJECT INTELLIGENCE</div>
          <h1>See what is changing, not just what is popular.</h1>
          <p>
            Follow real GitHub star and fork observations over time. Compare a project with its own earlier snapshots,
            instead of treating today’s popularity as momentum.
          </p>
        </header>

        <section className={styles.coverage} aria-label="Historical data coverage">
          <div className={styles.coverageHeading}>
            <div>
              <span className={styles.kicker}>HISTORY COVERAGE</span>
              <h2>{trends && trends.coverage.snapshot_days > 0 ? "The baseline is being built" : "Waiting for the first snapshot"}</h2>
              <p>
                {trends?.coverage.start_date
                  ? `Observations currently cover ${formatDate(trends.coverage.start_date)} to ${formatDate(trends.coverage.end_date)}.`
                  : "The daily collector has not published a historical trend file yet."}
              </p>
            </div>
            <span className={styles.coverageStatus}>{trends?.coverage.snapshot_days ?? 0} snapshot days</span>
          </div>
          <div className={styles.stats}>
            <div className={styles.stat}>
              <CalendarDays size={17} />
              <strong>{trends?.coverage.snapshot_days ?? 0}</strong>
              <span>Daily snapshots</span>
            </div>
            <div className={styles.stat}>
              <GitBranch size={17} />
              <strong>{trends?.coverage.repositories_tracked ?? 0}</strong>
              <span>GitHub repositories tracked</span>
            </div>
            <div className={styles.stat}>
              <Star size={17} />
              <strong>{ready7d.length}</strong>
              <span>Projects with 7-day comparisons</span>
            </div>
            <div className={styles.stat}>
              <GitFork size={17} />
              <strong>{ready30d.length}</strong>
              <span>Projects with 30-day comparisons</span>
            </div>
          </div>
          <p className={styles.coverageNote}>
            A 7-day change appears only when a project has an earlier observation at least 7 days before its latest one.
            A 30-day change needs the same 30-day span. Missing days are not filled in or estimated.
          </p>
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHeading}>
            <div>
              <span className={styles.kicker}>RISING PROJECTS</span>
              <h2>Gaining GitHub stars</h2>
              <p>Ranked by observed star change over a real 7-day-or-longer comparison window.</p>
            </div>
            <span className={styles.period}>7D+</span>
          </div>

          {rising.length > 0 ? (
            <div className={styles.risingList}>
              {rising.map((project, index) => {
                const latest = latestObservation(project);
                const change = project.change_7d?.stars;
                return (
                  <article className={styles.risingRow} key={project.url}>
                    <span className={styles.rank}>{String(index + 1).padStart(2, "0")}</span>
                    <div className={styles.project}>
                      <Link href={`/tools/${getProjectSlug(project.title)}`}>{project.title}</Link>
                      <span>{formatCount(latest?.stars)} stars · compared with {formatDate(project.change_7d?.from_date)}</span>
                    </div>
                    <strong className={styles.growth}>+{formatCount(change?.delta)}</strong>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className={styles.empty}>
              <BarChart3 size={20} />
              <div>
                <strong>Not enough history to rank momentum yet.</strong>
                <p>
                  {trends?.coverage.snapshot_days
                    ? "The first baseline has been recorded. As later daily snapshots arrive, projects with a full comparison window will appear here."
                    : "The trend report will appear after the first successful daily collection and history build."}
                </p>
              </div>
            </div>
          )}
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHeading}>
            <div>
              <span className={styles.kicker}>PROJECT HISTORY</span>
              <h2>Tracked repositories</h2>
              <p>Only GitHub repositories with recorded star or fork counts are included. Other source metrics are kept separate.</p>
            </div>
            <span className={styles.period}>{projects.length} tracked</span>
          </div>

          {projects.length > 0 ? (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Latest stars</th>
                    <th>7-day star change</th>
                    <th>30-day star change</th>
                    <th>Last observed</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((project) => {
                    const latest = latestObservation(project);
                    return (
                      <tr key={project.url}>
                        <td><Link href={`/tools/${getProjectSlug(project.title)}`}>{project.title}</Link></td>
                        <td>{formatCount(latest?.stars)}</td>
                        <td><ChangeValue value={project.change_7d?.stars?.delta} /></td>
                        <td><ChangeValue value={project.change_30d?.stars?.delta} /></td>
                        <td>{formatDate(project.latest_observed)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={styles.empty}>
              <GitBranch size={20} />
              <div>
                <strong>No repository observations available.</strong>
                <p>The history builder will include GitHub repositories as soon as daily snapshots contain their star or fork counts.</p>
              </div>
            </div>
          )}
        </section>

        <p className={styles.integrityNote}>
          <strong>How to read this:</strong> stars and forks measure public GitHub attention and participation, not software quality,
          security, reliability, usefulness, adoption by paying customers, or product-market fit. Negative changes are preserved too.
          History is limited to the most recent {trends?.coverage.retention_days ?? 90} days of collected snapshots.
        </p>
      </div>
    </main>
  );
}

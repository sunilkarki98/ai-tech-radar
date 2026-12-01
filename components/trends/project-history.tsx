import type { RadarProjectTrend, RadarTrendsReport, RadarTrendMetricChange, RadarTrendWindow } from "@/types/radar";
import styles from "./project-history.module.css";

type ProjectHistoryProps = {
  url: string;
  trends: RadarTrendsReport | null;
};

function canonicalUrl(value: string) {
  try {
    const parsed = new URL(value);
    if (parsed.hostname.toLowerCase() !== "github.com") return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length !== 2) return null;
    return `https://github.com/${parts[0].toLowerCase()}/${parts[1].replace(/\\.git$/i, "").toLowerCase()}`;
  } catch {
    return null;
  }
}

function formatCount(value: number | null | undefined) {
  return typeof value === "number" ? new Intl.NumberFormat("en").format(value) : "—";
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" });
}

function changeText(metric: RadarTrendMetricChange | null) {
  if (!metric) return "No comparison yet";
  const amount = metric.delta > 0 ? `+${formatCount(metric.delta)}` : formatCount(metric.delta);
  return amount;
}

function ChangeCard({
  label,
  metric,
  window,
}: {
  label: string;
  metric: RadarTrendMetricChange | null | undefined;
  window: RadarTrendWindow | null;
}) {
  const delta = metric?.delta;
  const tone = typeof delta !== "number" ? "pending" : delta > 0 ? "positive" : delta < 0 ? "negative" : "neutral";
  return (
    <div className={styles.changeCard}>
      <span className={styles.changeLabel}>{label}</span>
      <strong className={styles[tone]}>{changeText(metric ?? null)}</strong>
      <small>{window ? `From ${formatDate(window.from_date)} · ${window.elapsed_days} days` : "Waiting for enough elapsed history"}</small>
    </div>
  );
}

function StarHistoryChart({ observations }: { observations: RadarProjectTrend["observations"] }) {
  const points = observations.filter((observation) => observation.stars !== null);
  if (points.length < 2) return null;

  const values = points.map((point) => point.stars as number);
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const range = Math.max(maximum - minimum, 1);
  const coordinates = values.map((value, index) => {
    const x = 18 + (index / (values.length - 1)) * 604;
    const y = 145 - ((value - minimum) / range) * 112;
    return { x, y, value, date: points[index].date };
  });
  const line = coordinates.map((point) => `${point.x},${point.y}`).join(" ");

  return (
    <div className={styles.chartWrap}>
      <svg className={styles.chart} viewBox="0 0 640 178" role="img" aria-label="GitHub star count across recorded daily snapshots">
        <line x1="18" y1="33" x2="622" y2="33" />
        <line x1="18" y1="89" x2="622" y2="89" />
        <line x1="18" y1="145" x2="622" y2="145" />
        <polyline points={line} />
        {coordinates.map((point) => (
          <circle key={point.date} cx={point.x} cy={point.y} r="3.5">
            <title>{`${formatDate(point.date)}: ${formatCount(point.value)} stars`}</title>
          </circle>
        ))}
      </svg>
      <div className={styles.chartAxis}>
        <span>{formatDate(points[0].date)}</span>
        <span>{formatDate(points[points.length - 1].date)}</span>
      </div>
    </div>
  );
}

export function ProjectHistory({ url, trends }: ProjectHistoryProps) {
  const key = canonicalUrl(url);
  if (!key) return null;

  const project = trends?.projects.find((entry) => canonicalUrl(entry.url) === key) ?? null;
  const observations = project?.observations ?? [];
  const latest = observations[observations.length - 1];

  return (
    <section className={styles.panel} aria-label="Historical project activity">
      <div className={styles.heading}>
        <div>
          <span className={styles.kicker}>HISTORICAL INTELLIGENCE</span>
          <h2>How this project is changing</h2>
          <p>Daily GitHub observations, compared with earlier recorded values.</p>
        </div>
        <span className={styles.badge}>GitHub history</span>
      </div>

      {project && latest ? (
        <>
          <div className={styles.currentStats}>
            <div><StarMark /><strong>{formatCount(latest.stars)}</strong><span>Latest stars</span></div>
            <div><ForkMark /><strong>{formatCount(latest.forks)}</strong><span>Latest forks</span></div>
            <div><CalendarMark /><strong>{observations.length}</strong><span>Recorded observations</span></div>
          </div>
          <StarHistoryChart observations={observations} />
          <div className={styles.changes}>
            <ChangeCard label="7-day star change" metric={project.change_7d?.stars} window={project.change_7d} />
            <ChangeCard label="7-day fork change" metric={project.change_7d?.forks} window={project.change_7d} />
            <ChangeCard label="30-day star change" metric={project.change_30d?.stars} window={project.change_30d} />
            <ChangeCard label="30-day fork change" metric={project.change_30d?.forks} window={project.change_30d} />
          </div>
          <p className={styles.note}>
            First observed {formatDate(project.first_observed)}. Comparisons use the latest available observation on or before the requested window cutoff; missing days are not estimated.
          </p>
        </>
      ) : (
        <div className={styles.empty}>
          <CalendarMark />
          <div>
            <strong>{trends ? "Waiting for this repository’s first saved observation." : "Historical data is being prepared."}</strong>
            <p>
              This section will show star and fork changes after daily snapshots record this repository. A single snapshot establishes a baseline; it cannot show growth.
            </p>
          </div>
        </div>
      )}
      <p className={styles.disclaimer}>Stars and forks indicate public GitHub attention and participation. They do not measure quality, safety, reliability or product usefulness.</p>
    </section>
  );
}

function StarMark() {
  return <span className={styles.symbol} aria-hidden="true">★</span>;
}

function ForkMark() {
  return <span className={styles.symbol} aria-hidden="true">⑂</span>;
}

function CalendarMark() {
  return <span className={styles.symbol} aria-hidden="true">◷</span>;
}

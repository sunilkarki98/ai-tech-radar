import { CalendarDays, GitFork, Star } from "lucide-react";
import type {
  RadarProjectTrend,
  RadarTrendMetricChange,
  RadarTrendsReport,
  RadarTrendWindow,
} from "@/types/radar";
import { formatCompactCount, formatCount, formatDisplayDate, formatShortDate } from "@/lib/format";
import { canonicalGithubUrl, findProjectTrend } from "@/lib/trends";
import styles from "./project-history.module.css";

type ProjectHistoryProps = {
  url: string;
  trends: RadarTrendsReport | null;
};

function changeText(metric: RadarTrendMetricChange | null) {
  if (!metric) return "No comparison yet";
  const formatted = formatCount(Math.abs(metric.delta)) ?? String(Math.abs(metric.delta));
  if (metric.delta > 0) return `+${formatted}`;
  if (metric.delta < 0) return `-${formatted}`;
  return "0";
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
  const tone =
    typeof delta !== "number"
      ? "pending"
      : delta > 0
        ? "positive"
        : delta < 0
          ? "negative"
          : "neutral";
  return (
    <div className={styles.changeCard}>
      <span className={styles.changeLabel}>{label}</span>
      <strong className={styles[tone]}>{changeText(metric ?? null)}</strong>
      <small>
        {window
          ? `From ${formatDisplayDate(window.from_date) ?? window.from_date} · ${window.elapsed_days} days`
          : "Needs more daily history"}
      </small>
    </div>
  );
}

function formatAxisTick(value: number, useExact: boolean): string {
  const rounded = Math.round(value);
  if (!useExact && rounded >= 10_000) {
    return formatCompactCount(rounded) ?? String(rounded);
  }
  return formatCount(rounded) ?? String(rounded);
}

function StarHistoryChart({ observations }: { observations: RadarProjectTrend["observations"] }) {
  const points = observations.filter(
    (observation): observation is typeof observation & { stars: number } =>
      typeof observation.stars === "number",
  );
  if (points.length < 2) return null;

  const values = points.map((point) => point.stars);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const rawSpan = rawMax - rawMin;
  const padding = rawSpan === 0 ? Math.max(10, Math.round(rawMax * 0.02)) : Math.max(1, Math.ceil(rawSpan * 0.18));
  const axisMin = Math.max(0, rawMin - padding);
  const axisMax = rawMax + padding;
  const axisMid = (axisMin + axisMax) / 2;
  const range = Math.max(axisMax - axisMin, 1);

  const plotLeft = 74;
  const plotRight = 616;
  const plotTop = 28;
  const plotBottom = 164;
  const plotWidth = plotRight - plotLeft;
  const plotHeight = plotBottom - plotTop;

  const coordinates = points.map((point, index) => {
    const x = plotLeft + (index / (points.length - 1)) * plotWidth;
    const y = plotBottom - ((point.stars - axisMin) / range) * plotHeight;
    return { x, y, value: point.stars, date: point.date };
  });

  const linePoints = coordinates.map((point) => `${point.x},${point.y}`).join(" ");
  const areaPoints = `${plotLeft},${plotBottom} ${linePoints} ${plotRight},${plotBottom}`;
  const showPointLabels = points.length <= 5;
  const compactDistinct =
    formatAxisTick(axisMin, false) !== formatAxisTick(axisMid, false) &&
    formatAxisTick(axisMid, false) !== formatAxisTick(axisMax, false);
  const useExactTicks = !compactDistinct;
  const axisTicks = [
    { y: plotTop, label: formatAxisTick(axisMax, useExactTicks) },
    { y: (plotTop + plotBottom) / 2, label: formatAxisTick(axisMid, useExactTicks) },
    { y: plotBottom, label: formatAxisTick(axisMin, useExactTicks) },
  ];

  return (
    <div className={styles.chartWrap}>
      <svg
        className={styles.chart}
        viewBox="0 0 640 202"
        role="img"
        aria-label="GitHub star count across recorded daily snapshots"
      >
        {axisTicks.map((tick) => (
          <g key={`${tick.y}-${tick.label}`}>
            <line className={styles.gridLine} x1={plotLeft} y1={tick.y} x2={plotRight} y2={tick.y} />
            <text className={styles.axisTick} x={plotLeft - 10} y={tick.y + 4} textAnchor="end">
              {tick.label}
            </text>
          </g>
        ))}

        <polygon className={styles.chartArea} points={areaPoints} />
        <polyline className={styles.chartLine} points={linePoints} />

        {coordinates.map((point) => (
          <g key={point.date}>
            <line
              className={styles.dropLine}
              x1={point.x}
              y1={point.y}
              x2={point.x}
              y2={plotBottom}
            />
            <circle className={styles.chartPoint} cx={point.x} cy={point.y} r="4.5">
              <title>{`${formatDisplayDate(point.date) ?? point.date}: ${formatCount(point.value)} stars`}</title>
            </circle>
            {showPointLabels && (
              <text
                className={styles.pointValue}
                x={point.x}
                y={Math.max(15, point.y - 10)}
                textAnchor={point.x <= plotLeft + 10 ? "start" : point.x >= plotRight - 10 ? "end" : "middle"}
              >
                {formatCount(point.value)}
              </text>
            )}
          </g>
        ))}

        {points.length <= 6 ? (
          coordinates.map((point) => (
            <text
              key={`label-${point.date}`}
              className={styles.xTick}
              x={point.x}
              y={189}
              textAnchor={point.x <= plotLeft + 10 ? "start" : point.x >= plotRight - 10 ? "end" : "middle"}
            >
              {formatShortDate(point.date) ?? point.date}
            </text>
          ))
        ) : (
          <>
            <text className={styles.xTick} x={plotLeft} y={189} textAnchor="start">
              {formatDisplayDate(points[0].date) ?? points[0].date}
            </text>
            <text className={styles.xTick} x={plotRight} y={189} textAnchor="end">
              {formatDisplayDate(points[points.length - 1].date) ?? points[points.length - 1].date}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}

export function ProjectHistory({ url, trends }: ProjectHistoryProps) {
  const key = canonicalGithubUrl(url);
  if (!key) return null;

  const project = findProjectTrend(trends, url);
  const observations = project?.observations ?? [];
  const latest = observations[observations.length - 1];

  return (
    <section className={styles.panel} aria-label="Historical project activity">
      <div className={styles.heading}>
        <div>
          <span className={styles.kicker}>History over time</span>
          <h2>How this project is changing</h2>
          <p>Daily GitHub observations compared with earlier recorded snapshots.</p>
        </div>
        <span className={styles.badge}>GitHub history</span>
      </div>

      {project && latest ? (
        <>
          <div className={styles.currentStats}>
            <div>
              <Star className={styles.symbol} size={18} fill="currentColor" aria-hidden="true" />
              <strong>{formatCount(latest.stars ?? undefined) ?? "—"}</strong>
              <span>Latest stars</span>
            </div>
            <div>
              <GitFork className={styles.symbol} size={18} aria-hidden="true" />
              <strong>{formatCount(latest.forks ?? undefined) ?? "—"}</strong>
              <span>Latest forks</span>
            </div>
            <div>
              <CalendarDays className={styles.symbol} size={18} aria-hidden="true" />
              <strong>{observations.length}</strong>
              <span>Recorded snapshots</span>
            </div>
          </div>
          <StarHistoryChart observations={observations} />
          <div className={styles.changes}>
            <ChangeCard label="7-day star change" metric={project.change_7d?.stars} window={project.change_7d} />
            <ChangeCard label="7-day fork change" metric={project.change_7d?.forks} window={project.change_7d} />
            <ChangeCard label="30-day star change" metric={project.change_30d?.stars} window={project.change_30d} />
            <ChangeCard label="30-day fork change" metric={project.change_30d?.forks} window={project.change_30d} />
          </div>
          <p className={styles.note}>
            First observed {formatDisplayDate(project.first_observed) ?? project.first_observed}. Comparisons use actual snapshots on or before each window cutoff; missing days are never estimated.
          </p>
        </>
      ) : (
        <div className={styles.empty}>
          <CalendarDays className={styles.symbol} size={19} aria-hidden="true" />
          <div>
            <strong>
              {trends
                ? "Waiting for this repository’s first saved observation."
                : "Historical data is being prepared."}
            </strong>
            <p>
              This chart will show star and fork changes once daily snapshots record this repository. A single snapshot sets a baseline; it cannot show growth.
            </p>
          </div>
        </div>
      )}
      <p className={styles.disclaimer}>
        Stars and forks measure public GitHub attention and participation, not quality, safety, or product usefulness.
      </p>
    </section>
  );
}

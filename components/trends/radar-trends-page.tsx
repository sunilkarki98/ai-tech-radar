"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowDownUp,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  GitBranch,
  GitFork,
  Heart,
  Search,
  Sparkles,
  Star,
  TrendingUp,
  X,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { TechIcon } from "@/components/ui/tech-icon";
import { formatCount, formatDisplayDate } from "@/lib/format";
import { getProjectSlug } from "@/lib/project-slug";
import {
  canonicalGithubUrl,
  filterAndSortTrends,
  getObservedGrowthPercent,
  getObservedLikeChange,
  getObservedStarChange,
  getRisingTrendEntries,
  latestLikeCount,
  latestStarCount,
  type ObservedStarChange,
  type TrendDirection,
  type TrendLinkTarget,
  type TrendSort,
} from "@/lib/trends";
import type {
  DemoTrendRecord,
  DiscoveredTool,
  RadarProjectTrend,
  RadarTrendsReport,
} from "@/types/radar";
import styles from "./radar-trends.module.css";

const PAGE_SIZE = 25;
const TOP_RISING_LIMIT = 8;

export interface TrendRepoMeta {
  description?: string;
  language?: string;
  category?: string;
}

export interface LiveProductRef {
  name: string;
  url: string;
  slug: string;
  category: string;
}

type TrendScope = "all" | "repos" | "apps";

type TrendsPageProps = {
  trends: RadarTrendsReport | null;
  tools?: DiscoveredTool[];
  linkTargets?: Record<string, TrendLinkTarget>;
  repoMeta?: Record<string, TrendRepoMeta>;
  liveProductByGithub?: Record<string, LiveProductRef>;
};

const scopeOptions: { id: TrendScope; label: string }[] = [
  { id: "all", label: "All momentum" },
  { id: "repos", label: "Open-Source Repos" },
  { id: "apps", label: "Live Apps & Demos" },
];

const directionOptions: { id: TrendDirection; label: string }[] = [
  { id: "all", label: "All" },
  { id: "gaining", label: "Gaining" },
  { id: "declining", label: "Declining" },
];

function getProjectLink(
  project: RadarProjectTrend,
  linkTargets?: Record<string, TrendLinkTarget>,
): TrendLinkTarget {
  const key = canonicalGithubUrl(project.url) ?? project.url;
  return linkTargets?.[key] ?? { href: project.url, external: true };
}

function ProjectTitleLink({
  project,
  linkTargets,
  repoMeta,
}: {
  project: RadarProjectTrend;
  linkTargets?: Record<string, TrendLinkTarget>;
  repoMeta?: Record<string, TrendRepoMeta>;
}) {
  const key = canonicalGithubUrl(project.url) ?? project.url;
  const target = getProjectLink(project, linkTargets);
  const meta = repoMeta?.[key];
  const icon = (
    <TechIcon
      size={15}
      category={meta?.category}
      language={meta?.language}
    />
  );

  if (target.external) {
    return (
      <a className={`${styles.externalProjectLink} title-with-tech-icon`} href={target.href} target="_blank" rel="noreferrer">
        {icon}
        <span>{project.title}</span>
        <ArrowUpRight size={13} aria-hidden="true" />
      </a>
    );
  }
  return (
    <Link href={target.href} className="title-with-tech-icon">
      {icon}
      <span>{project.title}</span>
    </Link>
  );
}

function formatSignedNumber(value: number): string {
  const formatted = formatCount(Math.abs(value)) ?? String(Math.abs(value));
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `-${formatted}`;
  return "0";
}

function ObservedDeltaCell({ change }: { change: ObservedStarChange | null }) {
  if (!change) {
    return <span className={styles.pending}>1 snapshot</span>;
  }

  const toneClass =
    change.delta > 0 ? styles.positive : change.delta < 0 ? styles.negative : styles.neutral;
  const span = change.elapsedDays === 1 ? "1d" : `${change.elapsedDays}d`;

  return (
    <span
      className={toneClass}
      title={`Compared ${formatDisplayDate(change.fromDate) ?? change.fromDate} to ${formatDisplayDate(change.toDate) ?? change.toDate}`}
    >
      {change.delta > 0 ? (
        <ArrowUpRight size={13} aria-hidden="true" />
      ) : change.delta < 0 ? (
        <ArrowDownRight size={13} aria-hidden="true" />
      ) : null}
      {formatSignedNumber(change.delta)}
      <small className={styles.spanTag}>({span})</small>
    </span>
  );
}

function WindowDeltaCell({ project }: { project: RadarProjectTrend }) {
  const delta7 = project.change_7d?.stars?.delta;
  const delta30 = project.change_30d?.stars?.delta;

  if (typeof delta7 !== "number" && typeof delta30 !== "number") {
    return <span className={styles.pending}>Building</span>;
  }

  return (
    <span className={styles.windowPair}>
      <span className={typeof delta7 === "number" ? (delta7 > 0 ? styles.positive : delta7 < 0 ? styles.negative : styles.neutral) : styles.pending}>
        {typeof delta7 === "number" ? formatSignedNumber(delta7) : "—"}
      </span>
      <span className={styles.windowDivider} aria-hidden="true">/</span>
      <span className={typeof delta30 === "number" ? (delta30 > 0 ? styles.positive : delta30 < 0 ? styles.negative : styles.neutral) : styles.pending}>
        {typeof delta30 === "number" ? formatSignedNumber(delta30) : "—"}
      </span>
    </span>
  );
}

export function RadarTrendsPage({
  trends,
  tools = [],
  linkTargets,
  repoMeta,
  liveProductByGithub,
}: TrendsPageProps) {
  const [scope, setScope] = useState<TrendScope>("all");
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState<TrendDirection>("all");
  const [sort, setSort] = useState<TrendSort>("observed");
  const [languageFilter, setLanguageFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const projects = useMemo(() => trends?.projects ?? [], [trends]);
  const ready7d = useMemo(
    () => projects.filter((project) => project.change_7d !== null),
    [projects],
  );

  const availableLanguages = useMemo(() => {
    const set = new Set<string>();
    for (const meta of Object.values(repoMeta ?? {})) {
      if (meta.language) set.add(meta.language);
    }
    return [...set].sort();
  }, [repoMeta]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    for (const meta of Object.values(repoMeta ?? {})) {
      if (meta.category) set.add(meta.category);
    }
    return [...set].sort();
  }, [repoMeta]);

  const leaderboard = useMemo(
    () => getRisingTrendEntries(projects, TOP_RISING_LIMIT),
    [projects],
  );

  const filteredProjects = useMemo(
    () =>
      filterAndSortTrends(projects, {
        query,
        direction,
        sort,
        language: languageFilter,
        category: categoryFilter,
        metaByUrl: repoMeta,
      }),
    [categoryFilter, direction, languageFilter, projects, query, repoMeta, sort],
  );

  const visibleProjects = useMemo(
    () => filteredProjects.slice(0, visibleLimit),
    [filteredProjects, visibleLimit],
  );

  const remainingCount = Math.max(0, filteredProjects.length - visibleProjects.length);
  const hasFilters =
    Boolean(query.trim()) ||
    direction !== "all" ||
    sort !== "observed" ||
    languageFilter !== "all" ||
    categoryFilter !== "all";

  function clearFilters() {
    setQuery("");
    setDirection("all");
    setSort("observed");
    setLanguageFilter("all");
    setCategoryFilter("all");
    setVisibleLimit(PAGE_SIZE);
  }

  const repoBackedLiveApps = useMemo(() => {
    const list: Array<{
      project: RadarProjectTrend;
      liveProduct: LiveProductRef;
      change: ObservedStarChange | null;
      growthPct: number | null;
      stars: number | null;
    }> = [];
    for (const project of projects) {
      const key = canonicalGithubUrl(project.url);
      if (!key) continue;
      const liveProduct = liveProductByGithub?.[key];
      if (!liveProduct) continue;
      list.push({
        project,
        liveProduct,
        change: getObservedStarChange(project),
        growthPct: getObservedGrowthPercent(project),
        stars: latestStarCount(project),
      });
    }
    return list.sort((a, b) => {
      const deltaDiff = (b.change?.delta ?? Number.NEGATIVE_INFINITY) - (a.change?.delta ?? Number.NEGATIVE_INFINITY);
      if (deltaDiff !== 0) return deltaDiff;
      return (b.stars ?? -1) - (a.stars ?? -1);
    });
  }, [liveProductByGithub, projects]);

  const demoTrendEntries = useMemo<DemoTrendRecord[]>(() => {
    if (trends?.demo_trends?.demos && trends.demo_trends.demos.length > 0) {
      return [...trends.demo_trends.demos].sort((a, b) => {
        const deltaDiff =
          (getObservedLikeChange(b)?.delta ?? Number.NEGATIVE_INFINITY) -
          (getObservedLikeChange(a)?.delta ?? Number.NEGATIVE_INFINITY);
        if (deltaDiff !== 0) return deltaDiff;
        return (latestLikeCount(b) ?? -1) - (latestLikeCount(a) ?? -1);
      });
    }
    return tools
      .filter((tool) => tool.url.includes("huggingface.co/spaces/"))
      .map((tool) => ({
        name: tool.name,
        url: tool.url,
        category: tool.categories[0] ?? "Interactive AI demo",
        first_observed: trends?.coverage.end_date ?? "",
        latest_observed: trends?.coverage.end_date ?? "",
        observations:
          typeof tool.signals?.likes === "number"
            ? [{ date: trends?.coverage.end_date ?? "latest", likes: tool.signals.likes }]
            : [],
        change_7d: null,
        change_30d: null,
      }))
      .sort((a, b) => (latestLikeCount(b) ?? -1) - (latestLikeCount(a) ?? -1));
  }, [tools, trends]);

  const recentHnLaunches = useMemo(() => {
    return tools
      .filter((tool) => tool.discovery_sources.some((src) => src.type === "hacker_news"))
      .sort((a, b) => {
        const dateDiff = String(b.published_at ?? "").localeCompare(String(a.published_at ?? ""));
        if (dateDiff !== 0) return dateDiff;
        return (b.signals?.points ?? 0) - (a.signals?.points ?? 0);
      })
      .slice(0, 6);
  }, [tools]);

  const showRepos = scope === "all" || scope === "repos";
  const showApps = scope === "all" || scope === "apps";

  const startDate = formatDisplayDate(trends?.coverage.start_date);
  const endDate = formatDisplayDate(trends?.coverage.end_date);

  return (
    <main className="dashboard-shell" id="main-content">
      <SiteHeader variant="dashboard" />
      <div className={styles.page}>
        <header className={styles.intro}>
          <div className={styles.eyebrow}>
            <span className={styles.liveDot} aria-hidden="true" />
            <TrendingUp size={20} className={styles.eyebrowIcon} aria-hidden="true" />
            <span>Radar momentum</span>
          </div>
          <h1>See what is rising, not just what is popular.</h1>
          <p>
            Track open-source GitHub star and fork velocity alongside verified live apps and interactive Hugging Face Spaces across daily snapshots.
          </p>
        </header>

        <section className={styles.coverage} aria-label="Historical data coverage">
          <div className={styles.coverageHeading}>
            <div>
              <span className={styles.kicker}>History coverage</span>
              <h2>
                {trends && trends.coverage.snapshot_days >= 2
                  ? "Tracking live snapshot changes"
                  : trends && trends.coverage.snapshot_days === 1
                    ? "Baseline recorded"
                    : "Waiting for the first snapshot"}
              </h2>
            </div>

            <div className={styles.stats} aria-label="Snapshot coverage metrics">
              <span className={styles.stat}>
                <CalendarDays size={16} aria-hidden="true" />
                <strong>{trends?.coverage.snapshot_days ?? 0}</strong>{" "}
                <span>{trends?.coverage.snapshot_days === 1 ? "snapshot day" : "snapshot days"}</span>
              </span>
              <span className={styles.statDivider} aria-hidden="true" />
              <span className={styles.stat}>
                <GitBranch size={16} aria-hidden="true" />
                <strong>{formatCount(trends?.coverage.repositories_tracked ?? 0) ?? "0"}</strong>{" "}
                <span>tracked repos</span>
              </span>
              <span className={styles.statDivider} aria-hidden="true" />
              <span className={styles.stat}>
                <Sparkles size={16} aria-hidden="true" />
                <strong>{formatCount(tools.length) ?? "0"}</strong>{" "}
                <span>live apps &amp; demos</span>
              </span>
              <span className={styles.statDivider} aria-hidden="true" />
              <span className={styles.stat}>
                <Star size={16} fill="currentColor" aria-hidden="true" />
                <strong>{formatCount(ready7d.length) ?? "0"}</strong> <span>7d baselines</span>
              </span>
            </div>
          </div>

          <p className={styles.coverageNote}>
            <strong>
              {startDate && endDate
                ? `Observations cover ${startDate} to ${endDate}.`
                : "No historical trend file published yet."}
            </strong>{" "}
            7-day and 30-day changes appear only once a repository or Hugging Face Space reaches that elapsed age; Show HN product launches show launch-day points without fabricating daily curves.
          </p>

          <div className={styles.scopeBar}>
            <div className={styles.directionGroup} role="group" aria-label="Momentum surface filter">
              {scopeOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`${styles.directionButton} ${scope === option.id ? styles.isActive : ""}`}
                  aria-pressed={scope === option.id}
                  onClick={() => setScope(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {showApps && (
          <section className={styles.panel} aria-labelledby="live-apps-momentum-heading">
            <div className={styles.panelHeading}>
              <div>
                <span className={styles.kicker}>Live Apps &amp; Demos</span>
                <h2 id="live-apps-momentum-heading">Live product &amp; demo signals</h2>
                <p>
                  Browser-runnable products backed by tracked GitHub velocity, interactive Hugging Face Spaces (+likes), and recent verified Show HN launches.
                </p>
              </div>
              <Link href="/tools" className={styles.period}>
                Browse all {tools.length} →
              </Link>
            </div>

            {repoBackedLiveApps.length > 0 && (
              <div className={styles.subSection}>
                <div className={styles.subSectionTitle}>
                  <h3>Open-source live apps with GitHub velocity</h3>
                  <span>Verified live sites from /tools backed by daily repo snapshots</span>
                </div>
                <div className={styles.appsGrid}>
                  {repoBackedLiveApps.map(({ project, liveProduct, change, growthPct, stars }) => (
                    <article className={styles.appTrendCard} key={project.url}>
                      <div>
                        <div className={styles.appTrendHead}>
                          <h4 className={styles.appTrendTitle}>
                            <Link href={`/tools/discovered/${liveProduct.slug}`} className="title-with-tech-icon">
                              <TechIcon size={15} category={liveProduct.category} />
                              <span>{liveProduct.name}</span>
                            </Link>
                          </h4>
                          {change && (
                            <span className={styles.growthBadge}>
                              {change.delta >= 0 ? "+" : ""}
                              {formatCount(change.delta) ?? change.delta}
                              {growthPct !== null ? ` (${growthPct > 0 ? `+${growthPct}` : growthPct}%)` : ""}
                            </span>
                          )}
                        </div>
                        {repoMeta?.[canonicalGithubUrl(project.url) ?? project.url]?.description && (
                          <p className={styles.appTrendDesc}>
                            {repoMeta[canonicalGithubUrl(project.url) ?? project.url].description}
                          </p>
                        )}
                      </div>
                      <div className={styles.appTrendFooter}>
                        <span>{formatCount(stars ?? undefined) ?? "—"} stars · {liveProduct.category}</span>
                        <span className={styles.appTrendLinks}>
                          <a href={liveProduct.url} target="_blank" rel="noreferrer">
                            Live app <ArrowUpRight size={12} aria-hidden="true" />
                          </a>
                          <a href={project.url} target="_blank" rel="noreferrer">
                            Repo <ArrowUpRight size={12} aria-hidden="true" />
                          </a>
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {demoTrendEntries.length > 0 && (
              <div className={styles.subSection}>
                <div className={styles.subSectionTitle}>
                  <h3>Interactive Hugging Face Spaces</h3>
                  <span>
                    {trends?.demo_trends && trends.demo_trends.snapshot_days >= 2
                      ? `Tracking +likes across ${trends.demo_trends.snapshot_days} tool snapshots`
                      : "Likes baseline recorded — next daily run measures +likes"}
                  </span>
                </div>
                <div className={styles.appsGrid}>
                  {demoTrendEntries.slice(0, 6).map((demo) => {
                    const likeChange = getObservedLikeChange(demo);
                    const likes = latestLikeCount(demo);
                    return (
                      <article className={styles.appTrendCard} key={demo.url}>
                        <div>
                          <div className={styles.appTrendHead}>
                            <h4 className={styles.appTrendTitle}>
                              <Link href={`/tools/discovered/${getProjectSlug(demo.name)}`} className="title-with-tech-icon">
                                <TechIcon size={15} toolCategory={demo.category} sourceTypes={["huggingface"]} />
                                <span>{demo.name}</span>
                              </Link>
                            </h4>
                            {likeChange ? (
                              <span className={styles.growthBadge}>
                                <Heart size={12} aria-hidden="true" />
                                {likeChange.delta >= 0 ? `+${likeChange.delta}` : likeChange.delta} ({likeChange.elapsedDays}d)
                              </span>
                            ) : (
                              <span className={styles.metaChip}>
                                <Heart size={12} aria-hidden="true" /> {formatCount(likes ?? undefined) ?? 0} likes
                              </span>
                            )}
                          </div>
                        </div>
                        <div className={styles.appTrendFooter}>
                          <span>{demo.category}</span>
                          <span className={styles.appTrendLinks}>
                            <a href={demo.url} target="_blank" rel="noreferrer">
                              Open Space <ArrowUpRight size={12} aria-hidden="true" />
                            </a>
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {recentHnLaunches.length > 0 && (
              <div className={styles.subSection}>
                <div className={styles.subSectionTitle}>
                  <h3>Recent Show HN app launches</h3>
                  <span>Launch-day Hacker News points (static post-launch; not interpolated into 7d curves)</span>
                </div>
                <div className={styles.appsGrid}>
                  {recentHnLaunches.map((tool) => (
                    <article className={styles.appTrendCard} key={tool.url}>
                      <div>
                        <div className={styles.appTrendHead}>
                          <h4 className={styles.appTrendTitle}>
                            <Link href={`/tools/discovered/${getProjectSlug(tool.name)}`} className="title-with-tech-icon">
                              <TechIcon
                                size={15}
                                toolCategory={tool.categories[0]}
                                sourceTypes={tool.discovery_sources.map((s) => s.type)}
                              />
                              <span>{tool.name}</span>
                            </Link>
                          </h4>
                          <span className={styles.metaChip}>
                            ▲ {formatCount(tool.signals?.points) ?? 0} pts
                          </span>
                        </div>
                        <p className={styles.appTrendDesc}>{tool.description}</p>
                      </div>
                      <div className={styles.appTrendFooter}>
                        <span>
                          {tool.published_at ? formatDisplayDate(tool.published_at.slice(0, 10)) : "Recent launch"} ·{" "}
                          {tool.categories[0] ?? "AI app"}
                        </span>
                        <span className={styles.appTrendLinks}>
                          <a href={tool.url} target="_blank" rel="noreferrer">
                            Visit site <ArrowUpRight size={12} aria-hidden="true" />
                          </a>
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {showRepos && (
          <>
            <section className={styles.panel} aria-labelledby="rising-projects-heading">
          <div className={styles.panelHeading}>
            <div>
              <span className={styles.kicker}>Rising projects</span>
              <h2 id="rising-projects-heading">Gaining GitHub stars</h2>
              <p>
                {leaderboard.windowMode === "7d"
                  ? "Top movers ranked strictly across repositories with a 7-day-or-longer comparison window."
                  : "Top movers ranked by observed star gain across recorded snapshots while 7-day baselines build."}
              </p>
            </div>
            <span className={styles.period}>
              {leaderboard.windowMode === "7d" ? "7D+ window" : "Latest observed"}
            </span>
          </div>

          {leaderboard.entries.length > 0 ? (
            <div className={styles.risingGrid}>
              {leaderboard.entries.map(({ project, change }, index) => {
                const latest = project.observations[project.observations.length - 1];
                const stars = latestStarCount(project);
                const forks = latest?.forks;
                const key = canonicalGithubUrl(project.url) ?? project.url;
                const meta = repoMeta?.[key];
                const fromLabel = formatDisplayDate(change.fromDate) ?? change.fromDate;
                const spanLabel = change.elapsedDays === 1 ? "1d" : `${change.elapsedDays}d`;
                const growthPct = getObservedGrowthPercent(project);
                const liveProduct = liveProductByGithub?.[key];
                const target = getProjectLink(project, linkTargets);

                return (
                  <article className={styles.risingCard} key={project.url}>
                    <div className={styles.risingCardRank} aria-label={`Rank ${index + 1}`}>
                      #{String(index + 1).padStart(2, "0")}
                    </div>

                    <div className={styles.risingCardBody}>
                      <div className={styles.risingCardHeader}>
                        <h3 className={styles.risingCardTitle}>
                          <ProjectTitleLink project={project} linkTargets={linkTargets} repoMeta={repoMeta} />
                        </h3>
                        {meta?.language && <span className={styles.metaChip}>{meta.language}</span>}
                        {!meta?.language && meta?.category && (
                          <span className={styles.metaChip}>{meta.category}</span>
                        )}
                        {growthPct !== null && (
                          <span className={styles.growthRateChip}>
                            {growthPct > 0 ? `+${growthPct}%` : `${growthPct}%`}
                          </span>
                        )}
                        {liveProduct && (
                          <Link
                            href={`/tools/discovered/${liveProduct.slug}`}
                            className={styles.liveAppBadge}
                          >
                            Live app <ArrowUpRight size={11} aria-hidden="true" />
                          </Link>
                        )}
                      </div>

                      <p className={styles.risingCardSummary}>
                        {meta?.description ??
                          "Tracked open-source GitHub repository recorded across daily snapshots."}
                      </p>

                      <div className={styles.risingCardMeta}>
                        <span>
                          <Star size={15} fill="currentColor" aria-hidden="true" />
                          <strong>{formatCount(stars ?? undefined) ?? "—"}</strong> stars
                        </span>
                        {typeof forks === "number" && (
                          <span>
                            <GitFork size={15} aria-hidden="true" />
                            <strong>{formatCount(forks) ?? "—"}</strong> forks
                          </span>
                        )}
                        <span>
                          <CalendarDays size={15} aria-hidden="true" />
                          Since <strong>{fromLabel}</strong>
                        </span>
                      </div>
                    </div>

                    <div className={styles.risingCardAside}>
                      <span
                        className={styles.growthBadge}
                        title={`Compared with ${fromLabel} (${spanLabel})`}
                      >
                        <ArrowUpRight size={15} aria-hidden="true" />
                        {formatSignedNumber(change.delta)} ({spanLabel})
                      </span>

                      <div className={styles.risingCardFooter}>
                        {target.external ? (
                          <a href={target.href} target="_blank" rel="noreferrer">
                            Open GitHub <ArrowUpRight size={14} aria-hidden="true" />
                          </a>
                        ) : (
                          <Link href={target.href}>View details →</Link>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className={styles.empty}>
              <BarChart3 size={20} aria-hidden="true" />
              <div>
                <strong>Not enough history to rank momentum yet.</strong>
                <p>
                  {trends?.coverage.snapshot_days
                    ? "The initial baseline has been saved. Once a second daily snapshot records star changes, rising projects will appear here."
                    : "The trend report will appear after the first successful daily collection and history build."}
                </p>
              </div>
            </div>
          )}
        </section>

        <section className={styles.panel} aria-labelledby="tracked-repos-heading">
          <div className={styles.panelHeading}>
            <div>
              <span className={styles.kicker}>Project history</span>
              <h2 id="tracked-repos-heading">Tracked repositories</h2>
              <p>GitHub repositories with recorded daily star or fork counts.</p>
            </div>
            <span className={styles.period}>{projects.length} tracked</span>
          </div>

          {projects.length > 0 ? (
            <>
              <div className={styles.explorerControls}>
                <label className={styles.searchField}>
                  <Search size={15} aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setVisibleLimit(PAGE_SIZE);
                    }}
                    placeholder="Search repositories…"
                    aria-label="Search tracked repositories"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setVisibleLimit(PAGE_SIZE);
                      }}
                      aria-label="Clear search"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </label>

                <div className={styles.directionGroup} role="group" aria-label="Filter by trend direction">
                  {directionOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className={`${styles.directionButton} ${direction === option.id ? styles.isActive : ""}`}
                      aria-pressed={direction === option.id}
                      onClick={() => {
                        setDirection(option.id);
                        setVisibleLimit(PAGE_SIZE);
                      }}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                <label className={styles.sortField}>
                  <ArrowDownUp size={14} aria-hidden="true" />
                  <select
                    aria-label="Sort tracked repositories"
                    value={sort}
                    onChange={(event) => {
                      setSort(event.target.value as TrendSort);
                      setVisibleLimit(PAGE_SIZE);
                    }}
                  >
                    <option value="observed">Sort: Observed change</option>
                    <option value="growth">Sort: Growth % (min 20★)</option>
                    <option value="stars">Sort: Latest stars</option>
                    <option value="name">Sort: Name A–Z</option>
                  </select>
                </label>
              </div>

              {(availableCategories.length > 0 || availableLanguages.length > 0) && (
                <div className={styles.filterRow}>
                  {availableCategories.length > 0 && (
                    <label className={styles.sortField}>
                      <select
                        aria-label="Filter by category"
                        value={categoryFilter}
                        onChange={(event) => {
                          setCategoryFilter(event.target.value);
                          setVisibleLimit(PAGE_SIZE);
                        }}
                      >
                        <option value="all">Category: All</option>
                        {availableCategories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {availableLanguages.length > 0 && (
                    <label className={styles.sortField}>
                      <select
                        aria-label="Filter by language"
                        value={languageFilter}
                        onChange={(event) => {
                          setLanguageFilter(event.target.value);
                          setVisibleLimit(PAGE_SIZE);
                        }}
                      >
                        <option value="all">Language: All</option>
                        {availableLanguages.map((lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}

              <div className={styles.resultsBar}>
                <span>
                  Showing <strong>{visibleProjects.length}</strong> of{" "}
                  <strong>{filteredProjects.length}</strong>{" "}
                  {filteredProjects.length === 1 ? "repository" : "repositories"}
                </span>
                {hasFilters && (
                  <button type="button" className={styles.resetButton} onClick={clearFilters}>
                    Clear filters <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>

              {visibleProjects.length > 0 ? (
                <>
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th scope="col">Repository</th>
                          <th scope="col">Latest stars</th>
                          <th scope="col">Observed change</th>
                          <th scope="col">Growth %</th>
                          <th scope="col">7d / 30d</th>
                          <th scope="col">Last observed</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleProjects.map((project) => {
                          const stars = latestStarCount(project);
                          const change = getObservedStarChange(project);
                          const growthPct = getObservedGrowthPercent(project);
                          return (
                            <tr key={project.url}>
                              <td>
                                <ProjectTitleLink project={project} linkTargets={linkTargets} repoMeta={repoMeta} />
                              </td>
                              <td>{formatCount(stars ?? undefined) ?? "—"}</td>
                              <td>
                                <ObservedDeltaCell change={change} />
                              </td>
                              <td>
                                {growthPct !== null ? (
                                  <span className={growthPct > 0 ? styles.positive : growthPct < 0 ? styles.negative : styles.neutral}>
                                    {growthPct > 0 ? `+${growthPct}%` : `${growthPct}%`}
                                  </span>
                                ) : (
                                  <span className={styles.pending}>—</span>
                                )}
                              </td>
                              <td>
                                <WindowDeltaCell project={project} />
                              </td>
                              <td>{formatDisplayDate(project.latest_observed) ?? project.latest_observed}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {remainingCount > 0 && (
                    <div className={styles.paginationBar}>
                      <span>
                        Showing {visibleProjects.length} of {filteredProjects.length} repositories
                      </span>
                      <div className={styles.paginationActions}>
                        <button
                          type="button"
                          className="button-secondary"
                          onClick={() => setVisibleLimit((current) => current + PAGE_SIZE)}
                        >
                          Show {Math.min(PAGE_SIZE, remainingCount)} more
                        </button>
                        <button
                          type="button"
                          className={styles.showAllButton}
                          onClick={() => setVisibleLimit(filteredProjects.length)}
                        >
                          Show all ({filteredProjects.length})
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className={styles.empty}>
                  <Search size={18} aria-hidden="true" />
                  <div>
                    <strong>No repositories match these filters.</strong>
                    <p>Try a different search term or reset the direction filter.</p>
                    <button type="button" className={styles.emptyResetButton} onClick={clearFilters}>
                      Reset filters
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className={styles.empty}>
              <GitBranch size={20} aria-hidden="true" />
              <div>
                <strong>No repository observations available.</strong>
                <p>The history builder will include GitHub repositories once daily snapshots contain their star or fork counts.</p>
              </div>
            </div>
          )}
        </section>
          </>
        )}

        <p className={styles.integrityNote}>
          <strong>How to read this:</strong> stars and forks measure public GitHub attention and participation, not software quality, security, reliability, usefulness, or product-market fit. Negative changes are preserved too. History is limited to the most recent {trends?.coverage.retention_days ?? 90} days of collected snapshots.
        </p>
      </div>
    </main>
  );
}

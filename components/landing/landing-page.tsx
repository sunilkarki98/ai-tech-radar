import Link from "next/link";
import {
  ArrowUpRight,
  Mail,
  Newspaper,
  Radio,
  Search,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { GithubIcon } from "@/components/ui/github-icon";
import { HomeMoversList, type HomeSpotlight } from "@/components/landing/home-movers-list";
import { BurningFlameIcon } from "@/components/ui/burning-flame-icon";
import { formatCompactCount, formatDisplayDate, formatShortDate } from "@/lib/format";
import { TASK_DEFINITIONS } from "@/lib/taxonomy";
import type { NewsArticle } from "@/types/radar";
import styles from "./home-briefing.module.css";

export type { HomeSpotlight };

export interface HomeStats {
  updatedDate: string | null;
  totalApps: number;
  totalRepos: number;
  totalModels: number;
}

export function LandingPage({
  stats,
  spotlights,
  headlines,
}: {
  stats: HomeStats;
  spotlights: HomeSpotlight[];
  headlines: NewsArticle[];
}) {
  const updatedLabel = formatDisplayDate(stats.updatedDate);

  return (
    <main className="marketing-shell" id="main-content">
      <SiteHeader variant="marketing" />

      <section className="landing-hero">
        <header className="hero-masthead">
          <div className="hero-masthead-topline">
            <span>
              {updatedLabel ? `Daily Radar · ${updatedLabel}` : "Daily Radar"} · Public Observatory
            </span>
            <span>
              {stats.totalApps} apps · {stats.totalRepos} repos · {stats.totalModels} models · Zero sign-up
            </span>
          </div>
          <div className="hero-masthead-headline-row">
            <h1>Discover AI tools, open-source repos, and models.</h1>
            <p className="hero-masthead-sub">
              Explore tools by task and audience, then save useful discoveries to your personal toolkit.
            </p>
          </div>
        </header>

        <div className={styles.heroGateway}>
          <form action="/explore" method="GET" className={styles.searchForm} role="search" aria-label="Search AI Tech Radar directory">
            <label className={styles.searchField}>
              <Search size={18} aria-hidden="true" />
              <span className="sr-only">Search apps, repos, and models</span>
              <input
                type="search"
                name="q"
                placeholder="Search apps, repos, and models…"
              />
            </label>
            <button type="submit" className={styles.searchSubmit}>
              Search <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </form>

          <section className={styles.taskDiscovery} aria-labelledby="task-discovery-heading">
            <div className={styles.taskDiscoveryHeader}>
              <div>
                <h2 id="task-discovery-heading">What are you working on?</h2>
                <p>Choose a task to find relevant apps, models and open-source projects.</p>
              </div>
              <Link href="/explore" className={styles.taskDiscoveryAll}>
                Browse all <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <nav className={styles.taskShortcuts} aria-label="Explore by task">
              {TASK_DEFINITIONS.map((task) => (
                <Link
                  key={task.id}
                  href={`/explore?task=${task.id}`}
                  className={styles.taskShortcut}
                  title={task.description}
                >
                  <span>{task.shortLabel}</span>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </Link>
              ))}
            </nav>
          </section>
        </div>

        <div className={styles.columns}>
          <section className={styles.panel} aria-labelledby="home-movers-heading">
            <div className={styles.panelHeader}>
              <h2 id="home-movers-heading">
                <BurningFlameIcon size={20} /> Moving now
              </h2>
              <Link href="/trending">
                Full rankings <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>

            {spotlights.length > 0 ? (
              <HomeMoversList spotlights={spotlights} />
            ) : (
              <p className={styles.emptyNote}>
                Momentum is still being measured. <Link href="/trending">Open Trending</Link>.
              </p>
            )}
          </section>

          <section className={styles.panel} aria-labelledby="home-briefing-heading">
            <div className={styles.panelHeader}>
              <h2 id="home-briefing-heading">
                <Newspaper size={16} aria-hidden="true" /> The Briefing
              </h2>
              <Link href="/news">
                All news &amp; papers <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>

            {headlines.length > 0 ? (
              <div className={styles.briefingScroll} role="region" aria-label="Scrollable latest briefing list">
                <ul className={styles.headlineList}>
                  {headlines.map((article) => {
                    const dateLabel = formatShortDate(article.published_at) || article.published_at.slice(0, 10);
                    const countText = typeof article.points === "number"
                      ? `${formatCompactCount(article.points)} ${article.category === "Research Papers" ? "upvotes" : "pts"}`
                      : null;
                    return (
                      <li className={styles.headlineItem} key={article.id}>
                        <div className={styles.headlineMeta}>
                          <span className={styles.headlineSource}>{article.sourceName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{article.category}</span>
                          <span aria-hidden="true">·</span>
                          <time dateTime={article.published_at}>{dateLabel}</time>
                          {countText ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{countText}</span>
                            </>
                          ) : null}
                        </div>
                        <a href={article.url} target="_blank" rel="noreferrer">
                          {article.title}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className={styles.emptyNote}>
                No headlines loaded yet. <Link href="/news">Browse the briefing</Link>.
              </p>
            )}
          </section>
        </div>
      </section>

      <footer className="marketing-footer">
        <Link className="footer-brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            <Radio size={15} />
          </span>
          AI Tech Radar
        </Link>
        <span>An open observatory for AI tools, repos, and models — every signal linked to its source.</span>
        <div className="marketing-footer-links">
          <Link href="/methodology">Methodology</Link>
          <a href="/rss.xml">RSS Feed</a>
          <a href="mailto:cosmicsoul1998@gmail.com">
            <Mail size={14} aria-hidden="true" /> cosmicsoul1998@gmail.com
          </a>
          <a href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">
            Open-source repository <GithubIcon size={14} />
          </a>
        </div>
      </footer>
    </main>
  );
}

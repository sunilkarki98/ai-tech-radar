import Link from "next/link";
import {
  ArrowUpRight,
  Newspaper,
  Search,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { HomeMoversList, type HomeSpotlight } from "@/components/landing/home-movers-list";
import { SinceLastVisitLine } from "@/components/landing/since-last-visit-line";
import { TASK_GUIDES } from "@/lib/task-recommender";

import { BurningFlameIcon } from "@/components/ui/burning-flame-icon";
import { formatCompactCount, formatDisplayDate, formatShortDate } from "@/lib/format";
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
  sinceCandidates = [],
  risingToday,
}: {
  stats: HomeStats;
  spotlights: HomeSpotlight[];
  headlines: NewsArticle[];
  sinceCandidates?: Array<{ slug: string; firstObserved: string }>;
  risingToday?: { title: string; slug: string; label: string };
}) {
  const updatedLabel = formatDisplayDate(stats.updatedDate);

  return (
    <main className="marketing-shell" id="main-content" tabIndex={-1}>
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
            <h1>Find AI tools worth using — updated every day.</h1>
            <p className="hero-masthead-sub">
              Free discovery of AI apps, open-source repos, and models, ranked by real signals
              like stars and downloads. No sign-up — search, compare, and save what you like.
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
          <SinceLastVisitLine candidates={sinceCandidates} />
          {risingToday ? (
            <p className={styles.risingLine}>
              🔥 Rising today:{" "}
              <Link href={`/tools/${risingToday.slug}`}>{risingToday.title}</Link>
              {" — "}{risingToday.label.replace(/^🔥 Rising /, "")}
            </p>
          ) : null}
          <nav className={styles.taskNav} aria-label="Recommend tools by task">
            <span className={styles.taskNavLabel}>What do you want to do?</span>
            {TASK_GUIDES.map((guide) => (
              <Link key={guide.id} href={`/tasks/${guide.id}`} className={styles.taskButton}>
                <span aria-hidden="true">{guide.emoji}</span> {guide.label}
              </Link>
            ))}
          </nav>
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

      <SiteFooter variant="marketing" />
    </main>
  );
}

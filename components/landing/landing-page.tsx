import Link from "next/link";
import {
  ArrowUpRight,
  ExternalLink,
  Mail,
  Newspaper,
  Radio,
  Search,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { HomeMoversList, type HomeSpotlight } from "@/components/landing/home-movers-list";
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
              {updatedLabel ? `Daily Edition · ${updatedLabel}` : "Daily Field Edition"} · Public Observatory
            </span>
            <span>
              {stats.totalApps} apps · {stats.totalRepos} repos · {stats.totalModels} models · Zero sign-up
            </span>
          </div>
          <div className="hero-masthead-headline-row">
            <h1>Discover AI tools, open-source repos, and models.</h1>
            <p className="hero-masthead-sub">
              Browse the live directory, save tools to your Watchlist by purpose, and get recommendations tailored to your goals.
            </p>
          </div>
        </header>

        <div className={styles.heroGateway}>
          <form action="/explore" method="GET" className={styles.searchForm} role="search" aria-label="Search AI Tech Radar directory">
            <label className={styles.searchField}>
              <Search size={18} aria-hidden="true" />
              <span className="sr-only">Search tools, open-source repos, models, or goals</span>
              <input
                type="search"
                name="q"
                placeholder="Search tools, open-source repos, models, or goals…"
              />
            </label>
            <button type="submit" className={styles.searchSubmit}>
              Search <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className={styles.columns}>
          <section className={styles.panel} aria-labelledby="home-movers-heading">
            <div className={styles.panelHeader}>
              <h2 id="home-movers-heading">
                <BurningFlameIcon size={22} /> Top movers
              </h2>
              <Link href="/explore?view=trending">
                Full rankings <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>

            {spotlights.length > 0 ? (
              <HomeMoversList spotlights={spotlights} />
            ) : (
              <p className={styles.emptyNote}>
                Momentum rankings are updating. <Link href="/explore?view=trending">Open Trending</Link>.
              </p>
            )}
          </section>

          <section className={styles.panel} aria-labelledby="home-briefing-heading">
            <div className={styles.panelHeader}>
              <h2 id="home-briefing-heading">
                <Newspaper size={17} aria-hidden="true" /> Latest briefing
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
        <span>Public technology discovery with verifiable source context.</span>
        <div className="marketing-footer-links">
          <Link href="/methodology">Methodology</Link>
          <a href="/rss.xml">RSS Feed</a>
          <a href="mailto:cosmicsoul1998@gmail.com">
            <Mail size={14} aria-hidden="true" /> cosmicsoul1998@gmail.com
          </a>
          <a href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">
            Open-source repository <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>
      </footer>
    </main>
  );
}

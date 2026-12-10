import Link from "next/link";
import {
  Activity,
  ArrowBigUp,
  ArrowDownToLine,
  ArrowUpRight,
  ExternalLink,
  Heart,
  Mail,
  Newspaper,
  Radio,
  Search,
  Star,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { BurningFlameIcon } from "@/components/ui/burning-flame-icon";
import { CatalogRow, catalogRowStyles, type CatalogRowTag } from "@/components/ui/catalog-row";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { formatCompactCount, formatDisplayDate, formatShortDate } from "@/lib/format";
import type { NewsArticle } from "@/types/radar";
import styles from "./home-briefing.module.css";

export interface HomeSpotlight {
  kind: "app" | "repository" | "generic";
  title: string;
  description: string;
  url: string;
  iconUrl?: string;
  category?: string;
  language?: string;
  sourceTypes?: string[];
  tags: CatalogRowTag[];
  metric?: {
    kind: "stars" | "likes" | "points" | "tokens" | "downloads";
    value: string;
    title: string;
  };
}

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
            <h1>Find AI tools, repos, and models worth a closer look.</h1>
            <p className="hero-masthead-sub">
              A free, source-linked observatory for developers and builders. Search the catalog, inspect momentum, or read today’s engineering and paper briefing.
            </p>
          </div>
        </header>

        <div className={styles.heroGateway}>
          <form action="/explore" method="GET" className={styles.searchForm} role="search" aria-label="Search AI Tech Radar catalog">
            <label className={styles.searchField}>
              <Search size={18} aria-hidden="true" />
              <span className="sr-only">Search apps, repositories, and AI models</span>
              <input
                type="search"
                name="q"
                placeholder="Search apps, open-source repos, MCP tools, or AI models…"
              />
            </label>
            <button type="submit" className={styles.searchSubmit}>
              Search Explore <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className={styles.columns}>
          <section className={styles.panel} aria-labelledby="home-movers-heading">
            <div className={styles.panelHeader}>
              <h2 id="home-movers-heading">
                <BurningFlameIcon size={22} /> Top movers
              </h2>
              <Link href="/trending">
                Full rankings <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>

            {spotlights.length > 0 ? (
              <ul className={catalogRowStyles.list}>
                {spotlights.map((item) => {
                  const metricIcon = item.metric?.kind === "stars"
                    ? <Star size={14} fill="currentColor" aria-hidden="true" />
                    : item.metric?.kind === "likes"
                      ? <Heart size={14} fill="currentColor" aria-hidden="true" />
                      : item.metric?.kind === "points"
                        ? <ArrowBigUp size={14} fill="currentColor" aria-hidden="true" />
                        : item.metric?.kind === "downloads"
                          ? <ArrowDownToLine size={14} aria-hidden="true" />
                          : <Activity size={14} aria-hidden="true" />;
                  return (
                    <CatalogRow
                      key={item.url}
                      headingLevel={3}
                      icon={(
                        <ProjectIdentityIcon
                          size={48}
                          name={item.title}
                          url={item.url}
                          iconUrl={item.iconUrl}
                          kind={item.kind}
                          category={item.category}
                          language={item.language}
                          sourceTypes={item.sourceTypes}
                        />
                      )}
                      title={item.title}
                      href={item.url}
                      external
                      description={item.description}
                      tags={item.tags}
                      tiles={item.metric ? [{
                        key: "metric",
                        icon: metricIcon,
                        label: item.metric.value,
                        title: item.metric.title,
                        tone: item.metric.kind === "tokens" ? "accent" : "neutral",
                      }] : [{
                        key: "open",
                        icon: <ArrowUpRight size={14} aria-hidden="true" />,
                        label: "Open",
                        href: item.url,
                        external: true,
                        ariaLabel: `Open ${item.title}`,
                      }]}
                    />
                  );
                })}
              </ul>
            ) : (
              <p className={styles.emptyNote}>
                Momentum rankings are updating. <Link href="/trending">Open Trending</Link>.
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

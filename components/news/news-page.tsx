"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Mail,
  MessageSquare,
  Newspaper,
  Radio,
  Search,
  Sparkles,
  Tag,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { formatCompactCount, formatDisplayDate, formatShortDate, stripDecorativeEmoji } from "@/lib/format";
import type { NewsCategory, NewsReport, RadarDispatchItem } from "@/types/radar";

type CategoryFilter = "all" | NewsCategory;

const NEWS_CATEGORIES: { id: CategoryFilter; label: string }[] = [
  { id: "all", label: "All stories" },
  { id: "AI Labs", label: "AI Labs" },
  { id: "Engineering", label: "Engineering Blogs" },
  { id: "Industry News", label: "Industry News" },
  { id: "Community", label: "Community (HN)" },
];

export function NewsPageView({
  report,
  dispatch,
  radarDate,
}: {
  report: NewsReport | null;
  dispatch: RadarDispatchItem[];
  radarDate?: string | null;
}) {
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  const availableSources = useMemo(() => {
    const names = new Set<string>();
    for (const article of report?.items ?? []) {
      names.add(article.sourceName);
    }
    return [...names].sort();
  }, [report]);

  const filteredArticles = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (report?.items ?? []).filter((article) => {
      if (category !== "all" && article.category !== category) return false;
      if (sourceFilter !== "all" && article.sourceName !== sourceFilter) return false;
      if (term) {
        const text = `${article.title} ${article.summary} ${article.sourceName} ${article.author ?? ""}`.toLowerCase();
        if (!text.includes(term)) return false;
      }
      return true;
    });
  }, [category, query, report, sourceFilter]);

  const updatedLabel = formatDisplayDate(report?.generated_at ?? radarDate);
  const activeFeedCount =
    report?.sources.filter((src) => src.status === "available").length ?? availableSources.length;

  return (
    <main className="dashboard-shell news-shell" id="main-content">
      <SiteHeader variant="dashboard" />

      <div className="news-main">
        <header className="news-hero">
          <div className="news-hero-copy">
            <span className="tools-eyebrow">
              <Newspaper size={15} aria-hidden="true" /> Standalone AI News &amp; Blog Desk
            </span>
            <h1>AI news, engineering blogs, and daily release dispatches.</h1>
            <p>
              Follow announcements from AI research labs, developer write-ups, tech press, and top Hacker News discussions alongside today&apos;s open-source breakout releases.
            </p>
          </div>
          <div className="news-hero-meta">
            <div className="tools-stat">
              <strong>{report?.total ?? 0}</strong>
              <span>articles collected</span>
            </div>
            <div className="tools-stat">
              <strong>{activeFeedCount}</strong>
              <span>live publications</span>
            </div>
            <div className="tools-stat">
              <strong>{updatedLabel ?? "—"}</strong>
              <span>latest edition</span>
            </div>
          </div>
        </header>

        {dispatch.length > 0 && (
          <section className="news-dispatch-section" aria-labelledby="radar-dispatch-heading">
            <div className="news-section-head">
              <div>
                <span className="news-section-kicker">
                  <Sparkles size={13} aria-hidden="true" /> Today&apos;s Radar Dispatch
                </span>
                <h2 id="radar-dispatch-heading">Breakout releases &amp; research papers</h2>
              </div>
              <Link className="text-link" href="/dashboard">
                Explore full radar <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <div className="news-dispatch-grid">
              {dispatch.map((item) => (
                <article className="news-dispatch-card" key={item.detailHref + item.externalUrl}>
                  <div className="news-dispatch-topline">
                    <span className="news-dispatch-badge">{item.categoryLabel}</span>
                    {item.releaseTag && (
                      <span className="news-dispatch-release">
                        <Tag size={12} aria-hidden="true" /> {item.releaseTag}
                      </span>
                    )}
                    {typeof item.stars === "number" && (
                      <span className="news-dispatch-metric">{formatCompactCount(item.stars)} stars</span>
                    )}
                    {typeof item.likes === "number" && (
                      <span className="news-dispatch-metric">{formatCompactCount(item.likes)} likes</span>
                    )}
                  </div>
                  <h3>
                    <Link href={item.detailHref}>
                      {stripDecorativeEmoji(item.title) || item.title}
                    </Link>
                  </h3>
                  <p>{stripDecorativeEmoji(item.summary) || item.summary}</p>
                  <div className="news-dispatch-links">
                    <Link href={item.detailHref} className="tool-details-link">
                      Read full description
                    </Link>
                    <a href={item.externalUrl} target="_blank" rel="noreferrer">
                      Original source <ArrowUpRight size={13} aria-hidden="true" />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="news-feed-section" aria-label="AI and tech blog articles">
          <div className="news-toolbar">
            <div className="news-category-pills" role="group" aria-label="Filter news by desk">
              {NEWS_CATEGORIES.map((entry) => {
                const count =
                  entry.id === "all"
                    ? (report?.items.length ?? 0)
                    : (report?.items.filter((item) => item.category === entry.id).length ?? 0);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className={`workspace-cat-pill ${category === entry.id ? "is-active" : ""}`}
                    aria-pressed={category === entry.id}
                    onClick={() => setCategory(entry.id)}
                  >
                    <span>{entry.label}</span>
                    <span className="workspace-cat-count">{count}</span>
                  </button>
                );
              })}
            </div>

            <div className="news-controls-row">
              <label className="tools-search">
                <Search size={16} aria-hidden="true" />
                <span className="sr-only">Search articles</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search articles, labs, models, or authors…"
                />
              </label>

              <label className="tools-sort">
                <span>Publication</span>
                <select
                  aria-label="Filter by publication"
                  value={sourceFilter}
                  onChange={(event) => setSourceFilter(event.target.value)}
                >
                  <option value="all">All publications</option>
                  {availableSources.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
              </label>

              <a className="news-rss-link" href="/rss.xml" target="_blank" rel="noreferrer">
                <Radio size={14} aria-hidden="true" /> RSS Feed
              </a>
            </div>
          </div>

          {filteredArticles.length > 0 ? (
            <div className="news-article-grid">
              {filteredArticles.map((article) => {
                const dateLabel = formatShortDate(article.published_at) || article.published_at.slice(0, 10);
                return (
                  <article className="news-article-card" key={article.id}>
                    <div className="news-article-topline">
                      <span className="news-article-source">{article.sourceName}</span>
                      <span className="news-article-category">{article.category}</span>
                      <time dateTime={article.published_at}>
                        <CalendarDays size={12} aria-hidden="true" /> {dateLabel}
                      </time>
                    </div>
                    <h3>
                      <a href={article.url} target="_blank" rel="noreferrer">
                        {article.title}
                      </a>
                    </h3>
                    <p>{article.summary}</p>
                    <div className="news-article-footer">
                      <span className="news-article-meta">
                        {article.author ? `By ${article.author}` : "Published briefing"}
                        {typeof article.points === "number" ? ` · ${article.points} pts` : ""}
                      </span>
                      <div className="news-article-actions">
                        {article.discussionUrl && (
                          <a href={article.discussionUrl} target="_blank" rel="noreferrer">
                            <MessageSquare size={13} aria-hidden="true" />{" "}
                            {typeof article.comments === "number" ? `${article.comments} comments` : "Discuss"}
                          </a>
                        )}
                        <a className="news-read-cta" href={article.url} target="_blank" rel="noreferrer">
                          <BookOpen size={13} aria-hidden="true" /> Read article <ArrowUpRight size={13} aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="tools-empty-state">
              <h2>No news stories match these filters</h2>
              <p>Clear your search or switch publication categories to view all collected stories.</p>
              <button
                type="button"
                onClick={() => {
                  setCategory("all");
                  setSourceFilter("all");
                  setQuery("");
                }}
              >
                Show all stories
              </button>
            </div>
          )}
        </section>

        <footer className="dashboard-footer">
          <span>AI Tech Radar — AI News &amp; Engineering Desk</span>
          <div className="marketing-footer-links">
            <a href="mailto:cosmicsoul1998@gmail.com">
              <Mail size={13} aria-hidden="true" /> cosmicsoul1998@gmail.com
            </a>
            <Link href="/">
              About AI Tech Radar <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}

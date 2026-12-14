"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, CalendarDays, Mail, MessageSquare, Radio, Search } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { formatDisplayDate, formatShortDate } from "@/lib/format";
import type { NewsCategory, NewsReport } from "@/types/radar";

type CategoryFilter = "all" | NewsCategory;

const NEWS_CATEGORIES: { id: CategoryFilter; label: string }[] = [
  { id: "all", label: "All stories" },
  { id: "AI Labs", label: "AI Labs" },
  { id: "Research Papers", label: "Research Papers" },
  { id: "Engineering", label: "Engineering Blogs" },
  { id: "Industry News", label: "Industry News" },
  { id: "Community", label: "Community (HN)" },
];

const NEWS_PAGE_SIZE = 20;

export function NewsPageView({
  report,
  isStale = false,
}: {
  report: NewsReport | null;
  isStale?: boolean;
}) {
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(NEWS_PAGE_SIZE);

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

  const updatedLabel = formatDisplayDate(report?.generated_at);
  const activeFeedCount =
    report?.sources.filter((src) => src.status === "available").length ?? availableSources.length;
  const visibleArticles = filteredArticles.slice(0, visibleLimit);

  return (
    <main className="dashboard-shell news-shell" id="main-content">
      <SiteHeader variant="dashboard" activePage="news" />

      <div className="news-main">
        <header className="news-hero">
          <div className="news-hero-copy">
            <h1>News &amp; Events</h1>
            <p>
              A current briefing of AI and technology news, alongside upcoming events worth knowing about.
            </p>
          </div>
          <p className="news-edition-meta">
            <span><strong>{report?.total ?? 0}</strong> stories</span>
            <span><strong>{activeFeedCount}</strong> publications</span>
            <span>Updated <strong>{updatedLabel ?? "—"}</strong></span>
            {isStale && <span className="news-stale-note" role="status">Snapshot is over 24 hours old; feeds may be delayed.</span>}
          </p>
        </header>

        <div className="news-columns">
        <section className="news-feed-section" aria-labelledby="news-feed-heading">
          <div className="news-feed-heading">
            <div>
              <h2 id="news-feed-heading">Latest news</h2>
              <p aria-live="polite">
                Showing {Math.min(visibleArticles.length, filteredArticles.length)} of {filteredArticles.length} stories
              </p>
            </div>
          </div>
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
                    onClick={() => {
                      setCategory(entry.id);
                      setVisibleLimit(NEWS_PAGE_SIZE);
                    }}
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
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setVisibleLimit(NEWS_PAGE_SIZE);
                  }}
                  placeholder="Search articles, labs, models, or authors…"
                />
              </label>

              <label className="tools-sort">
                <span>Publication</span>
                <select
                  aria-label="Filter by publication"
                  value={sourceFilter}
                  onChange={(event) => {
                    setSourceFilter(event.target.value);
                    setVisibleLimit(NEWS_PAGE_SIZE);
                  }}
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

          {visibleArticles.length > 0 ? (
            <div className="news-article-list">
              {visibleArticles.map((article) => {
                const dateLabel = formatShortDate(article.published_at) || article.published_at.slice(0, 10);
                return (
                  <article className="news-story-row" key={article.id}>
                    <div className="news-article-topline">
                      <span className="news-article-source">{article.sourceName}</span>
                      <span className="news-article-category">{article.category}</span>
                      <time dateTime={article.published_at}>{dateLabel}</time>
                    </div>
                    <h3>
                      <a href={article.url} target="_blank" rel="noreferrer">
                        {article.title}
                      </a>
                    </h3>
                    <p>{article.summary}</p>
                    <div className="news-article-footer">
                      <span className="news-article-meta">
                        {article.author ? `By ${article.author}` : article.category === "Research Papers" ? "Hugging Face Daily Papers" : "Published briefing"}
                        {typeof article.points === "number" ? ` · ${article.points} ${article.category === "Research Papers" ? "upvotes" : "pts"}` : ""}
                      </span>
                      <div className="news-article-actions">
                        {article.discussionUrl && (
                          <a href={article.discussionUrl} target="_blank" rel="noreferrer">
                            <MessageSquare size={13} aria-hidden="true" />{" "}
                            {article.discussionUrl.includes("github.com")
                              ? "Code repo"
                              : typeof article.comments === "number"
                                ? `${article.comments} comments`
                                : "Discuss"}
                          </a>
                        )}
                        <a className="news-read-cta" href={article.url} target="_blank" rel="noreferrer">
                          <BookOpen size={13} aria-hidden="true" /> {article.category === "Research Papers" ? "Read paper" : "Read article"} <ArrowUpRight size={13} aria-hidden="true" />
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
                  setVisibleLimit(NEWS_PAGE_SIZE);
                }}
              >
                Show all stories
              </button>
            </div>
          )}
          {visibleArticles.length < filteredArticles.length && (
            <div className="news-load-more">
              <span>Showing {visibleArticles.length} of {filteredArticles.length} stories</span>
              <button
                type="button"
                onClick={() => setVisibleLimit((current) => current + NEWS_PAGE_SIZE)}
              >
                Show more stories
              </button>
            </div>
          )}
        </section>

          <aside className="events-column" aria-labelledby="events-heading">
            <div className="events-column-heading">
              <div>
                <h2 id="events-heading">Upcoming events</h2>
                <p>Conferences, launches, meetups, and community sessions.</p>
              </div>
            </div>
            <div className="events-empty-state">
              <CalendarDays size={22} aria-hidden="true" />
              <h3>Verified event listings are on the way</h3>
              <p>
                We are preparing a dedicated events feed. Only listings with a confirmed date,
                organizer, and original event page will appear here.
              </p>
            </div>
            <p className="events-source-note">
              No placeholder events. Every listing will link back to its organizer.
            </p>
          </aside>
        </div>

        <footer className="dashboard-footer">
          <span>AI Tech Radar — AI News &amp; Engineering Desk</span>
          <div className="marketing-footer-links">
            <a href="mailto:cosmicsoul1998@gmail.com">
              <Mail size={13} aria-hidden="true" /> cosmicsoul1998@gmail.com
            </a>
            <Link href="/methodology">
              How the radar works <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}

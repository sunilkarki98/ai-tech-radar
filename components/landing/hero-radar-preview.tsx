"use client";

import { useMemo } from "react";
import { formatHeroNewsTime, isHeroTimestampToday } from "@/lib/hero-time-filter";
import type { NewsArticle } from "@/types/radar";

export function HeroRadarPreview({ newsItems }: {
  newsItems: NewsArticle[];
}) {
  const articles = useMemo(
    () => newsItems
      .filter((article) => isHeroTimestampToday(Date.parse(article.published_at)))
      .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at)),
    [newsItems],
  );

  return (
    <div className="hero-preview-stack" data-ui>
      <div className="hero-preview-kicker-bar">
        <div className="hero-preview-kicker-copy">
          <div className="hero-preview-title-row">
            <h2 className="hero-preview-kicker">Today’s News</h2>
          </div>
          <p className="hero-preview-kicker-sub">Articles and announcements from public sources</p>
        </div>
      </div>
      <aside className="hero-preview-feed" aria-label="Today’s AI and technology news">
        <div className="hero-preview-items">
          {articles.length > 0 ? articles.map((article) => {
            const timestamp = Date.parse(article.published_at);
            return (
              <article key={article.id} className="hero-preview-card">
                <div className="hero-preview-card-meta">
                  <span className="hero-preview-type-badge is-news">News</span>
                  <span className="hero-preview-source">{article.sourceName}</span>
                  <time className="hero-preview-time" dateTime={article.published_at}>
                    {formatHeroNewsTime(timestamp)}
                  </time>
                </div>
                <a href={article.url} target="_blank" rel="noreferrer" className="hero-preview-card-title">{article.title}</a>
                <p className="hero-preview-card-desc">{article.summary}</p>
              </article>
            );
          }) : (
            <div className="hero-preview-empty">
              No news articles are available today.
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

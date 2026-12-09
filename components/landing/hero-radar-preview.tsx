"use client";

import { useMemo } from "react";
import Link from "next/link";
import { formatHeroNewsTime, isHeroTimestampToday } from "@/lib/hero-time-filter";
import { formatDisplayDate } from "@/lib/format";
import type { NewsArticle } from "@/types/radar";
import { trackRadarEvent } from "@/lib/analytics";

export function HeroRadarPreview({ newsItems, generatedAt }: {
  newsItems: NewsArticle[];
  generatedAt?: string | null;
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
            <Link className="hero-preview-all-link" href="/news">All stories <span aria-hidden="true">↗</span></Link>
          </div>
          <p className="hero-preview-kicker-sub">
            Articles and announcements from public sources
            {generatedAt ? ` · Feed checked ${formatDisplayDate(generatedAt) ?? generatedAt.slice(0, 10)}` : ""}
          </p>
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
                <a href={article.url} target="_blank" rel="noreferrer" className="hero-preview-card-title" onClick={() => trackRadarEvent("open_news_story", { source_id: article.sourceId, placement: "homepage" })}>{article.title}</a>
                <p className="hero-preview-card-desc">{article.summary}</p>
              </article>
            );
          }) : (
            <div className="hero-preview-empty">
              No stories were published today in the available feeds. <Link href="/news">Browse the latest briefing</Link>.
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

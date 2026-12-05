"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { matchesHeroRadarAudience, matchesHeroToolAudience, type HeroAudience } from "@/lib/radar-categories";
import { isHeroTimestampToday, type HeroTimeFilter } from "@/lib/hero-time-filter";
import type { HeroShippedFeed, HeroShippedEntry } from "@/lib/hero-launches";
import type { NewsArticle } from "@/types/radar";

type PreviewItem =
  | { type: "news"; article: NewsArticle; timestamp: number }
  | { type: "event"; entry: HeroShippedEntry; timestamp: number };

export function HeroRadarPreview({ feed, newsItems, activeAudience }: {
  feed?: HeroShippedFeed;
  newsItems: NewsArticle[];
  activeAudience: HeroAudience;
}) {
  const [timeFilter, setTimeFilter] = useState<HeroTimeFilter>("today");
  const events = useMemo<PreviewItem[]>(() => {
    const entries = (feed?.all ?? []).filter((entry) => {
      const audienceMatch = entry.radarItem
        ? matchesHeroRadarAudience(entry.radarItem, activeAudience)
        : entry.discoveredTool
          ? matchesHeroToolAudience(entry.discoveredTool, activeAudience)
          : false;
      return audienceMatch && isHeroTimestampToday(entry.sortTimestamp);
    }).map((entry) => ({ type: "event" as const, entry, timestamp: entry.sortTimestamp }));

    const articles = timeFilter === "today"
      ? newsItems.filter((article) => isHeroTimestampToday(Date.parse(article.published_at)))
        .map((article) => ({ type: "news" as const, article, timestamp: Date.parse(article.published_at) }))
      : [];

    return timeFilter === "today" ? [...entries, ...articles]
      .sort((a, b) => b.timestamp - a.timestamp) : [];
  }, [feed, newsItems, activeAudience, timeFilter]);

  return (
    <div className="hero-preview-stack" data-ui>
      <div className="hero-preview-kicker-bar">
        <div className="hero-preview-kicker-copy">
          <div className="hero-preview-title-row">
            <h2 className="hero-preview-kicker">News &amp; Events</h2>
            <div className="hero-panel-filters" role="group" aria-label="Filter events by time">
              <button type="button" className={timeFilter === "today" ? "is-active" : ""} aria-pressed={timeFilter === "today"} onClick={() => setTimeFilter("today")}>Today</button>
              <button type="button" className={timeFilter === "upcoming" ? "is-active" : ""} aria-pressed={timeFilter === "upcoming"} onClick={() => setTimeFilter("upcoming")}>Upcoming</button>
            </div>
          </div>
          <p className="hero-preview-kicker-sub">Today’s news and technology activity, plus confirmed upcoming events</p>
        </div>
      </div>
      <aside className="hero-preview-feed" aria-label="Recent AI and technology news and events">
        <div className="hero-preview-items" className="hero-preview-items">
          {events.length > 0 ? events.map((item) => item.type === "news" ? (
            <article key={item.article.id} className="hero-preview-card">
              <div className="hero-preview-card-meta">
                <span className="hero-preview-type-badge is-news">News</span>
                <span className="hero-preview-source">{item.article.sourceName}</span>
                <span className="hero-preview-time">{new Date(item.timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
              </div>
              <a href={item.article.url} target="_blank" rel="noreferrer" className="hero-preview-card-title">{item.article.title}</a>
              <p className="hero-preview-card-desc">{item.article.summary}</p>
            </article>
          ) : (
            <article key={item.entry.id} className="hero-preview-card">
              <div className="hero-preview-card-meta">
                <span className="hero-preview-type-badge is-news">{item.entry.kind === "release" ? "Release" : "Launch"}</span>
                <span className="hero-preview-source">{item.entry.badgeText}</span>
                <span className="hero-preview-time">{item.entry.freshnessLabel}</span>
              </div>
              <Link href={item.entry.detailHref} className="hero-preview-card-title">{item.entry.title}</Link>
              <p className="hero-preview-card-desc">{item.entry.description}</p>
            </article>
          )) : (
            <div className="hero-preview-empty">
              {timeFilter === "upcoming"
                ? "Upcoming events will appear here when a source provides a confirmed future date. The current feed has no confirmed event dates yet."
                : "No news or technology events found for today."}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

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
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 4) : [];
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
      <aside className="hero-preview" aria-label="Recent AI and technology news and events">
        <div className="hero-preview-items" style={{ display: "grid", gap: 10, paddingTop: 14 }}>
          {events.length > 0 ? events.map((item) => item.type === "news" ? (
            <article key={item.article.id} style={{ display: "grid", gap: 7, minWidth: 0, padding: "13px 14px", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", background: "var(--surface-subtle)" }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "5px 8px" }}>
                <span style={{ padding: "3px 7px", borderRadius: 4, background: "var(--accent-soft)", color: "var(--accent-dark)", fontSize: 11.5, fontWeight: 700 }}>News</span>
                <span style={{ color: "var(--ink-secondary)", fontSize: 12.5, fontWeight: 600 }}>{item.article.sourceName}</span>
                <span style={{ marginLeft: "auto", color: "var(--ink-muted)", fontSize: 12.5 }}>{new Date(item.timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
              </div>
              <a href={item.article.url} target="_blank" rel="noreferrer" style={{ color: "var(--ink)", fontSize: 16, fontWeight: 720, lineHeight: 1.3, textDecoration: "none" }}>{item.article.title}</a>
              <p style={{ display: "-webkit-box", margin: 0, overflow: "hidden", color: "var(--ink-secondary)", fontSize: 13.5, lineHeight: 1.45, WebkitBoxOrient: "vertical", WebkitLineClamp: 2 }}>{item.article.summary}</p>
            </article>
          ) : (
            <article key={item.entry.id} style={{ display: "grid", gap: 7, minWidth: 0, padding: "13px 14px", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", background: "var(--surface-subtle)" }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "5px 8px" }}>
                <span style={{ padding: "3px 7px", borderRadius: 4, background: "var(--accent-soft)", color: "var(--accent-dark)", fontSize: 11.5, fontWeight: 700 }}>{item.entry.kind === "release" ? "Release" : "Launch"}</span>
                <span style={{ color: "var(--ink-secondary)", fontSize: 12.5, fontWeight: 600 }}>{item.entry.badgeText}</span>
                <span style={{ marginLeft: "auto", color: "var(--ink-muted)", fontSize: 12.5 }}>{item.entry.freshnessLabel}</span>
              </div>
              <Link href={item.entry.detailHref} style={{ color: "var(--ink)", fontSize: 16, fontWeight: 720, lineHeight: 1.3, textDecoration: "none" }}>{item.entry.title}</Link>
              <p style={{ display: "-webkit-box", margin: 0, overflow: "hidden", color: "var(--ink-secondary)", fontSize: 13.5, lineHeight: 1.45, WebkitBoxOrient: "vertical", WebkitLineClamp: 2 }}>{item.entry.description}</p>
            </article>
          )) : (
            <div style={{ padding: "22px 14px", border: "1px dashed var(--line-strong)", borderRadius: "var(--radius-md)", color: "var(--ink-secondary)", fontSize: 14, lineHeight: 1.5 }}>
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

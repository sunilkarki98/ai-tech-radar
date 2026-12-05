"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bookmark, Check, Search, X } from "lucide-react";
import type { RadarItem } from "@/types/radar";
import { matchesHeroRadarAudience, matchesHeroToolAudience, type HeroAudience } from "@/lib/radar-categories";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import {
  filterHeroShippedEntries,
  type HeroShippedEntry,
  type HeroShippedFeed,
  type HeroShippedTab,
} from "@/lib/hero-launches";

interface HeroLaunchRadarProps {
  feed: HeroShippedFeed;
  radarItems: RadarItem[];
  activeAudience: HeroAudience;
}

export function HeroLaunchRadar({ feed, radarItems, activeAudience }: HeroLaunchRadarProps) {
  const [activeTab, setActiveTab] = useState<HeroShippedTab>("all");
  const [query, setQuery] = useState("");
  const { profile, isReady, toggleSaved, toggleSavedTool } = usePersonalRadar(radarItems);

  const savedItemUrls = useMemo(
    () => new Set(profile.savedItems.map((item) => item.url)),
    [profile.savedItems],
  );
  const savedToolUrls = useMemo(
    () => new Set(profile.savedTools.map((tool) => tool.url)),
    [profile.savedTools],
  );

  const savedCount = profile.savedItems.length + profile.savedTools.length;

  const audienceFeed = useMemo(() => {
    const matches = (entry: HeroShippedEntry) => {
      if (entry.radarItem) return matchesHeroRadarAudience(entry.radarItem, activeAudience);
      if (entry.discoveredTool) return matchesHeroToolAudience(entry.discoveredTool, activeAudience);
      return false;
    };
    return {
      all: feed.all.filter(matches),
      releases: feed.releases.filter(matches),
      launches: feed.launches.filter(matches),
      searchable: feed.searchable.filter(matches),
    };
  }, [feed, activeAudience]);

  const filtered = useMemo(
    () => filterHeroShippedEntries(audienceFeed, { tab: activeTab, query, limit: 5 }),
    [audienceFeed, activeTab, query],
  );

  function isEntrySaved(entry: HeroShippedEntry): boolean {
    if (!isReady) return false;
    if (entry.radarItem) return savedItemUrls.has(entry.radarItem.url);
    if (entry.discoveredTool) return savedToolUrls.has(entry.discoveredTool.url);
    return false;
  }

  function handleToggleTrack(entry: HeroShippedEntry) {
    if (entry.radarItem) {
      toggleSaved(entry.radarItem);
    } else if (entry.discoveredTool) {
      toggleSavedTool(entry.discoveredTool);
    }
  }

  return (
    <div className="hero-shipped-panel" data-ui>
      <div className="hero-shipped-kicker-bar">
        <div className="hero-shipped-kicker-copy">
          <h2 className="hero-shipped-kicker">Just shipped</h2>
          <p className="hero-shipped-kicker-sub">
            Fresh repo releases, new live apps &amp; stack lookup
          </p>
        </div>
        <Link className="hero-shipped-watchlist-link" href="/dashboard?view=saved">
          <span>{isReady && savedCount > 0 ? `Watchlist (${savedCount})` : "Open Watchlist"}</span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>

      <div className="hero-shipped-search">
        <Search size={16} className="hero-shipped-search-icon" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search or track a tool you use (e.g. mcp, claude, unity)..."
          aria-label="Search or track AI tools and repositories"
        />
        {query && (
          <button
            type="button"
            className="hero-shipped-clear"
            onClick={() => setQuery("")}
            aria-label="Clear search"
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      {filtered.isSearch ? (
        <div className="hero-shipped-search-status">
          <span>
            {filtered.totalMatched} match{filtered.totalMatched === 1 ? "" : "es"} across{" "}
            {audienceFeed.searchable.length} tracked repos &amp; apps
          </span>
          <button type="button" onClick={() => setQuery("")}>
            Reset filter
          </button>
        </div>
      ) : (
        <div className="hero-shipped-tabs" role="tablist" aria-label="Filter recent shipments">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "all"}
            className={activeTab === "all" ? "is-active" : undefined}
            onClick={() => setActiveTab("all")}
          >
            All ({audienceFeed.all.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "releases"}
            className={activeTab === "releases" ? "is-active" : undefined}
            onClick={() => setActiveTab("releases")}
          >
            Releases ({audienceFeed.releases.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "launches"}
            className={activeTab === "launches" ? "is-active" : undefined}
            onClick={() => setActiveTab("launches")}
          >
            Launches ({audienceFeed.launches.length})
          </button>
        </div>
      )}

      {filtered.items.length === 0 ? (
        <div className="hero-shipped-empty">
          <p>No tracked repo or live app matched &ldquo;{query.trim()}&rdquo;.</p>
          <div className="hero-shipped-empty-links">
            <Link href="/dashboard">Browse all repos -&gt;</Link>
            <Link href="/tools">Browse live apps -&gt;</Link>
          </div>
        </div>
      ) : (
        <ul className="hero-shipped-list" aria-label="Fresh releases and launched tools">
          {filtered.items.map((entry) => {
            const saved = isEntrySaved(entry);
            return (
              <li className="hero-shipped-row" key={entry.id}>
                <div className="hero-shipped-row-main">
                  <div className="hero-shipped-row-top">
                    <Link className="hero-shipped-title" href={entry.detailHref}>
                      {entry.title}
                    </Link>
                    <span
                      className={`hero-shipped-tag ${entry.kind === "release" ? "is-release" : "is-launch"}`}
                    >
                      {entry.badgeText}
                    </span>
                    <span className="hero-shipped-meta">
                      {entry.freshnessLabel}
                      {entry.metricText ? ` · ${entry.metricText}` : ""}
                    </span>
                  </div>
                  <p className="hero-shipped-desc">{entry.description}</p>
                </div>

                <button
                  type="button"
                  className={`hero-shipped-track-btn${saved ? " is-saved" : ""}`}
                  onClick={() => handleToggleTrack(entry)}
                  aria-pressed={saved}
                  aria-label={
                    saved
                      ? `Remove ${entry.title} from watchlist`
                      : `Track ${entry.title} in watchlist`
                  }
                >
                  {saved ? <Check size={13} aria-hidden="true" /> : <Bookmark size={13} aria-hidden="true" />}
                  <span>{saved ? "Tracked" : "Track"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="hero-shipped-footer">
        <span>
          Showing {filtered.items.length} of {filtered.totalMatched}
        </span>
        <div className="hero-shipped-footer-links">
          <Link href="/dashboard">
            All repos <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
          <Link href="/tools">
            All live apps <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}

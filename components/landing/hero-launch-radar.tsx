"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AppWindow, ArrowUpRight, Bookmark, Check, GitBranch } from "lucide-react";
import type { RadarItem } from "@/types/radar";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { matchesHeroRadarAudience, matchesHeroToolAudience, type HeroAudienceFilter } from "@/lib/radar-categories";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { filterHeroShippedEntries, type HeroShippedEntry, type HeroShippedFeed } from "@/lib/hero-launches";
import { trackRadarEvent } from "@/lib/analytics";

interface HeroLaunchRadarProps {
  feed: HeroShippedFeed;
  radarItems: RadarItem[];
  activeAudience: HeroAudienceFilter;
}

export function HeroLaunchRadar({ feed, radarItems, activeAudience }: HeroLaunchRadarProps) {
  const discoveredTools = useMemo(
    () => feed.searchable.flatMap((entry) => entry.discoveredTool ? [entry.discoveredTool] : []),
    [feed],
  );
  const { profile, isReady, toggleSaved, toggleSavedTool } = usePersonalRadar(radarItems, discoveredTools);
  const savedItemUrls = useMemo(() => new Set(profile.savedItems.map((item) => item.url)), [profile.savedItems]);
  const savedToolUrls = useMemo(() => new Set(profile.savedTools.map((tool) => tool.url)), [profile.savedTools]);
  const savedCount = profile.savedItems.length + profile.savedTools.length;
  const [contentType, setContentType] = useState<"apps" | "repos">("apps");

  const audienceFeed = useMemo(() => {
    const matches = (entry: HeroShippedEntry) => {
      const audienceMatch = entry.radarItem
        ? matchesHeroRadarAudience(entry.radarItem, activeAudience)
        : entry.discoveredTool
          ? matchesHeroToolAudience(entry.discoveredTool, activeAudience)
          : false;
      const contentMatch = contentType === "apps" ? entry.kind === "launch" : entry.kind === "release";
      return audienceMatch && contentMatch;
    };
    return {
      all: feed.all.filter(matches),
      releases: feed.releases.filter(matches),
      launches: feed.launches.filter(matches),
      searchable: feed.searchable.filter(matches),
    };
  }, [feed, activeAudience, contentType]);

  const filtered = useMemo(
    () => filterHeroShippedEntries(audienceFeed, { tab: "all", query: "", limit: Number.MAX_SAFE_INTEGER }),
    [audienceFeed],
  );

  function isEntrySaved(entry: HeroShippedEntry): boolean {
    if (!isReady) return false;
    if (entry.radarItem) return savedItemUrls.has(entry.radarItem.url);
    if (entry.discoveredTool) return savedToolUrls.has(entry.discoveredTool.url);
    return false;
  }

  function handleToggleTrack(entry: HeroShippedEntry) {
    trackRadarEvent(isEntrySaved(entry) ? "remove_watchlist_item" : "save_watchlist_item", {
      item_type: entry.discoveredTool ? "app" : "repository",
      placement: "homepage",
    });
    if (entry.radarItem) toggleSaved(entry.radarItem);
    else if (entry.discoveredTool) toggleSavedTool(entry.discoveredTool);
  }

  return (
    <div className="hero-shipped-panel" data-ui>
      <div className="hero-shipped-kicker-bar">
        <div className="hero-shipped-kicker-copy">
          <div className="hero-shipped-title-row">
            <h2 className="hero-shipped-kicker">Just shipped</h2>
            <div className="hero-panel-filters" role="group" aria-label="Filter shipped items">
              <button type="button" className={contentType === "apps" ? "is-active" : ""} aria-pressed={contentType === "apps"} onClick={() => { setContentType("apps"); trackRadarEvent("filter_content_type", { content_type: "apps", placement: "homepage" }); }}><AppWindow size={14} aria-hidden="true" /> Apps</button>
              <button type="button" className={contentType === "repos" ? "is-active" : ""} aria-pressed={contentType === "repos"} onClick={() => { setContentType("repos"); trackRadarEvent("filter_content_type", { content_type: "repos", placement: "homepage" }); }}><GitBranch size={14} aria-hidden="true" /> Repos</button>
            </div>
          </div>
          <p className="hero-shipped-kicker-sub">Fresh app launches and repository releases</p>
        </div>
        <Link className="hero-shipped-watchlist-link" href="/watchlist">
          <span>{isReady && savedCount > 0 ? "Watchlist (" + savedCount + ")" : "Open Watchlist"}</span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>

      {filtered.items.length === 0 ? (
        <div className="hero-shipped-empty">
          <p>{contentType === "apps" ? "No matching app launches for this audience yet." : "No matching repository releases for this audience yet."}</p>
          <div className="hero-shipped-empty-links">
            <Link href="/explore?type=repos">Browse all repos -&gt;</Link>
            <Link href="/explore?type=apps">Browse live apps -&gt;</Link>
          </div>
        </div>
      ) : (
        <ul className="hero-shipped-list" aria-label="Filtered apps and repositories">
          {filtered.items.map((entry) => {
            const saved = isEntrySaved(entry);
            return (
              <li className="hero-shipped-row" key={entry.id}>
                <ProjectIdentityIcon
                  name={entry.title}
                  url={entry.externalUrl}
                  iconUrl={entry.discoveredTool?.icon_url}
                  kind={entry.kind === "launch" ? "app" : "repository"}
                  size={36}
                />
                <div className="hero-shipped-row-main">
                  <div className="hero-shipped-row-top">
                    <a className="hero-shipped-title" href={entry.externalUrl} target="_blank" rel="noreferrer" onClick={() => trackRadarEvent("open_discovery", { item_type: entry.kind === "launch" ? "app" : "repository", placement: "homepage" })}>{entry.title}</a>
                    <span className={"hero-shipped-tag " + (entry.kind === "release" ? "is-release" : "is-launch")}>{entry.badgeText}</span>
                    <span className="hero-shipped-meta">{entry.freshnessLabel}{entry.metricText ? " · " + entry.metricText : ""}</span>
                  </div>
                  <p className="hero-shipped-desc">{entry.description}</p>
                </div>
                <button
                  type="button"
                  className={"hero-shipped-track-btn" + (saved ? " is-saved" : "")}
                  onClick={() => handleToggleTrack(entry)}
                  aria-pressed={saved}
                  aria-label={saved ? "Remove " + entry.title + " from watchlist" : "Track " + entry.title + " in watchlist"}
                  title={saved ? "Remove from watchlist" : "Track in watchlist"}
                >
                  {saved ? <Check size={13} aria-hidden="true" /> : <Bookmark size={13} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="hero-shipped-footer">
        <span>Showing {filtered.items.length} of {filtered.totalMatched}</span>
        <div className="hero-shipped-footer-links">
          <Link href="/explore?type=repos">All repos <ArrowUpRight size={14} aria-hidden="true" /></Link>
          <Link href="/explore?type=apps">All live apps <ArrowUpRight size={14} aria-hidden="true" /></Link>
        </div>
      </div>
    </div>
  );
}

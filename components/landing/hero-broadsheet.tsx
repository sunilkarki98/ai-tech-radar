"use client";

import { useState } from "react";
import { HeroRadarPreview } from "@/components/landing/hero-radar-preview";
import { HeroLaunchRadar } from "@/components/landing/hero-launch-radar";
import type { HeroShippedFeed } from "@/lib/hero-launches";
import type { NewsArticle, RadarItem } from "@/types/radar";
import type { HeroAudience } from "@/lib/radar-categories";
import type { HeroTimeFilter } from "@/lib/hero-time-filter";
import type { HeroContentType } from "@/lib/hero-content-filter";

const audienceTabs: { id: HeroAudience; label: string }[] = [
  { id: "developers", label: "Developers" },
  { id: "marketers", label: "Marketing" },
  { id: "founders", label: "Founders" },
  { id: "creators", label: "Creators" },
  { id: "researchers", label: "Researchers" },
  { id: "designers", label: "Designers" },
  { id: "hackers", label: "Hackers" },
];

const contentTabs: { id: HeroContentType; label: string }[] = [
  { id: "all", label: "All" },
  { id: "apps", label: "Apps" },
  { id: "repos", label: "Repos" },
  { id: "news", label: "News" },
];

const timeTabs: { id: HeroTimeFilter; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "launching-today", label: "Launching Today" },
  { id: "upcoming", label: "Upcoming" },
];

export function HeroBroadsheet({ shippedFeed, radarItems, newsItems, activeAudience, onAudienceChange }: { shippedFeed?: HeroShippedFeed; radarItems: RadarItem[]; newsItems: NewsArticle[]; activeAudience: HeroAudience; onAudienceChange: (audience: HeroAudience) => void }) {
  const [activeTimeFilter, setActiveTimeFilter] = useState<HeroTimeFilter>("today");
  const [activeContentType, setActiveContentType] = useState<HeroContentType>("all");

  return (
    <>
      <div className="hero-audience-tabs" role="tablist" aria-label="Filter both hero panels by audience" style={{ display: "flex", flexWrap: "nowrap", gap: 8, marginBottom: 10, width: "100%", overflowX: "auto", scrollbarWidth: "none" }}>
        {audienceTabs.map((tab) => {
          const active = activeAudience === tab.id;
          return (
            <button key={tab.id} type="button" role="tab" aria-selected={active} onClick={() => onAudienceChange(tab.id)} style={{
              minHeight: 36, padding: "7px 10px", flex: "0 0 auto", whiteSpace: "nowrap",
              border: "1px solid " + (active ? "var(--accent-border)" : "var(--line)"),
              borderRadius: "var(--radius-control)",
              background: active ? "var(--accent-soft)" : "var(--surface-subtle)",
              color: active ? "var(--accent-dark)" : "var(--ink)",
              font: "inherit", fontSize: 13, fontWeight: active ? 700 : 600, cursor: "pointer",
            }}>{tab.label}</button>
          );
        })}
      </div>
      <div className="hero-content-tabs" role="tablist" aria-label="Filter by content type" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
        {contentTabs.map((tab) => {
          const active = activeContentType === tab.id;
          return (
            <button key={tab.id} type="button" role="tab" aria-selected={active} onClick={() => setActiveContentType(tab.id)} style={{
              minHeight: 34, padding: "6px 11px",
              border: "1px solid " + (active ? "var(--accent-border)" : "var(--line)"),
              borderRadius: "var(--radius-control)",
              background: active ? "var(--accent-soft)" : "var(--surface-subtle)",
              color: active ? "var(--accent-dark)" : "var(--ink)",
              font: "inherit", fontSize: 12.5, fontWeight: active ? 700 : 600, cursor: "pointer",
            }}>{tab.label}</button>
          );
        })}
      </div>
      <div className="hero-time-tabs" role="tablist" aria-label="Filter both hero panels by time" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
        {timeTabs.map((tab) => {
          const active = activeTimeFilter === tab.id;
          return (
            <button key={tab.id} type="button" role="tab" aria-selected={active} onClick={() => setActiveTimeFilter(tab.id)} style={{
              minHeight: 34, padding: "6px 11px",
              border: "1px solid " + (active ? "var(--accent-border)" : "var(--line)"),
              borderRadius: "var(--radius-control)",
              background: active ? "var(--accent-soft)" : "var(--surface-subtle)",
              color: active ? "var(--accent-dark)" : "var(--ink)",
              font: "inherit", fontSize: 12.5, fontWeight: active ? 700 : 600, cursor: "pointer",
            }}>{tab.label}</button>
          );
        })}
      </div>
      <div className="hero-broadsheet-grid">
        {shippedFeed ? <HeroLaunchRadar feed={shippedFeed} radarItems={radarItems} activeAudience={activeAudience} activeTimeFilter={activeTimeFilter} activeContentType={activeContentType} /> : null}
        <HeroRadarPreview feed={shippedFeed} newsItems={newsItems} activeAudience={activeAudience} activeTimeFilter={activeTimeFilter} activeContentType={activeContentType} />
      </div>
    </>
  );
}

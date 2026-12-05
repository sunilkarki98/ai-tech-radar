"use client";

import { HeroRadarPreview } from "@/components/landing/hero-radar-preview";
import { HeroLaunchRadar } from "@/components/landing/hero-launch-radar";
import type { HeroShippedFeed } from "@/lib/hero-launches";
import type { NewsArticle, RadarItem } from "@/types/radar";
import type { HeroAudience } from "@/lib/radar-categories";

const audienceTabs: { id: HeroAudience; label: string }[] = [
  { id: "developers", label: "Developers" },
  { id: "marketers", label: "Marketing" },
  { id: "founders", label: "Founders" },
  { id: "creators", label: "Creators" },
  { id: "researchers", label: "Researchers" },
  { id: "designers", label: "Designers" },
  { id: "hackers", label: "Hackers" },
];

export function HeroBroadsheet({ shippedFeed, radarItems, newsItems, activeAudience, onAudienceChange }: { shippedFeed?: HeroShippedFeed; radarItems: RadarItem[]; newsItems: NewsArticle[]; activeAudience: HeroAudience; onAudienceChange: (audience: HeroAudience) => void }) {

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
      <div className="hero-broadsheet-grid">
        {shippedFeed ? <HeroLaunchRadar feed={shippedFeed} radarItems={radarItems} activeAudience={activeAudience} /> : null}
        <HeroRadarPreview feed={shippedFeed} newsItems={newsItems} activeAudience={activeAudience} />
      </div>
    </>
  );
}

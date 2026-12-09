"use client";

import { HeroRadarPreview } from "@/components/landing/hero-radar-preview";
import { HeroLaunchRadar } from "@/components/landing/hero-launch-radar";
import type { HeroShippedFeed } from "@/lib/hero-launches";
import { matchesHeroRadarAudience, matchesHeroToolAudience, type HeroAudience } from "@/lib/radar-categories";
import type { NewsArticle, RadarItem } from "@/types/radar";

const audienceTabs: { id: HeroAudience; label: string }[] = [
  { id: "developers", label: "Developers" },
  { id: "marketers", label: "Marketing" },
  { id: "founders", label: "Founders" },
  { id: "creators", label: "Creators" },
  { id: "researchers", label: "Researchers" },
  { id: "designers", label: "Designers" },
  { id: "hackers", label: "Hackers" },
];

export function HeroBroadsheet({
  shippedFeed,
  radarItems,
  newsItems,
  newsGeneratedAt,
  activeAudience,
  onAudienceChange,
}: {
  shippedFeed?: HeroShippedFeed;
  radarItems: RadarItem[];
  newsItems: NewsArticle[];
  newsGeneratedAt: string | null;
  activeAudience: HeroAudience;
  onAudienceChange: (audience: HeroAudience) => void;
}) {

  return (
    <>
      <div className="hero-audience-tabs" role="group" aria-label="Filter shipped items by audience">
        {audienceTabs.map((tab) => {
          const active = activeAudience === tab.id;
          const count = shippedFeed?.all.filter((entry) => {
            if (entry.radarItem) return matchesHeroRadarAudience(entry.radarItem, tab.id);
            if (entry.discoveredTool) return matchesHeroToolAudience(entry.discoveredTool, tab.id);
            return false;
          }).length ?? 0;
          return (
            <button
              key={tab.id}
              type="button"
              aria-label={`${tab.label}, ${count} shipped items`}
              aria-pressed={active}
              className={`hero-audience-tab${active ? " is-active" : ""}`}
              onClick={() => onAudienceChange(tab.id)}
            >
              {tab.label}<span className="hero-audience-count">{count}</span>
            </button>
          );
        })}
      </div>
      <div className="hero-broadsheet-grid">
        {shippedFeed ? <HeroLaunchRadar feed={shippedFeed} radarItems={radarItems} activeAudience={activeAudience} /> : null}
        <HeroRadarPreview newsItems={newsItems} generatedAt={newsGeneratedAt} />
      </div>
    </>
  );
}

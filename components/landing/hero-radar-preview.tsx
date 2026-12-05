"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  matchesHeroRadarAudience,
  matchesHeroToolAudience,
  type HeroAudience,
} from "@/lib/radar-categories";
import type { HeroShippedEntry, HeroShippedFeed } from "@/lib/hero-launches";
import type { AudienceKey } from "@/types/radar";

const audienceTabs: { id: AudienceKey | "hackers"; label: string }[] = [
  { id: "developers", label: "Developers" },
  { id: "marketers", label: "Marketing" },
  { id: "founders", label: "Founders" },
  { id: "creators", label: "Creators" },
  { id: "researchers", label: "Researchers" },
  { id: "designers", label: "Designers" },
  { id: "hackers", label: "Hackers" },
];

function matchesHackers(entry: HeroShippedEntry): boolean {
  if (entry.radarItem) return isSecurityItem(entry.radarItem);
  if (entry.discoveredTool) {
    const text = [
      entry.discoveredTool.name,
      entry.discoveredTool.description,
      ...entry.discoveredTool.categories,
      ...(entry.discoveredTool.signals?.topics ?? []),
    ].join(" ");
    return /\b(security|penetration|pentest|osint|ethical hacking|cybersecurity|vulnerability|forensics|red team)\b/i.test(text);
  }
  return false;
}

function matchesEventAudience(entry: HeroShippedEntry, audience: AudienceKey | "hackers"): boolean {
  if (audience === "hackers") return matchesHackers(entry);
  if (entry.radarItem) return matchesAudience(entry.radarItem, audience);
  if (entry.discoveredTool) return matchesToolAudience(entry.discoveredTool, audience);
  return false;
}

export function HeroRadarPreview({ feed, activeAudience }: { feed?: HeroShippedFeed; activeAudience: HeroAudience }) {

  const events = useMemo(() => {
    const entries = feed?.all ?? [];
    return entries.filter((entry) => {
      if (entry.radarItem) return matchesHeroRadarAudience(entry.radarItem, activeAudience);
      if (entry.discoveredTool) return matchesHeroToolAudience(entry.discoveredTool, activeAudience);
      return false;
    }).slice(0, 3);
  }, [feed, activeAudience]);

  return (
    <div className="hero-preview-stack" data-ui>
      <div className="hero-preview-kicker-bar">
        <div className="hero-preview-kicker-copy">
          <h2 className="hero-preview-kicker">New events</h2>
          <p className="hero-preview-kicker-sub">Recent launches and releases, filtered by your work</p>
        </div>
      </div>

      <aside className="hero-preview" aria-label="Recent AI and technology events">
        <div
          role="tablist"
          aria-label="Filter events by audience"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 7,
            paddingBottom: 14,
            borderBottom: "1px solid var(--line)",
          }}
        >
          {audienceTabs.map((tab) => {
            const active = activeAudience === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveAudience(tab.id)}
                style={{
                  minHeight: 34,
                  padding: "6px 10px",
                  border: `1px solid ${active ? "var(--accent-border)" : "var(--line)"}`,
                  borderRadius: "var(--radius-control)",
                  background: active ? "var(--accent-soft)" : "var(--surface-subtle)",
                  color: active ? "var(--accent-dark)" : "var(--ink)",
                  font: "inherit",
                  fontSize: 13,
                  fontWeight: active ? 700 : 600,
                  cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: "grid", gap: 10, paddingTop: 14 }}>
          {events.length > 0 ? (
            events.map((entry) => (
              <article
                key={entry.id}
                style={{
                  display: "grid",
                  gap: 7,
                  minWidth: 0,
                  padding: "13px 14px",
                  border: "1px solid var(--line)",
                  borderRadius: "var(--radius-md)",
                  background: "var(--surface-subtle)",
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "5px 8px" }}>
                  <span
                    style={{
                      padding: "3px 7px",
                      borderRadius: 4,
                      background: "var(--accent-soft)",
                      color: "var(--accent-dark)",
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    {entry.kind === "release" ? "Release" : "Launch"}
                  </span>
                  <span style={{ color: "var(--ink-secondary)", fontSize: 12.5, fontWeight: 600 }}>
                    {entry.badgeText}
                  </span>
                  <span style={{ marginLeft: "auto", color: "var(--ink-muted)", fontSize: 12.5 }}>
                    {entry.freshnessLabel}
                  </span>
                </div>
                <Link
                  href={entry.detailHref}
                  style={{
                    color: "var(--ink)",
                    fontSize: 16,
                    fontWeight: 720,
                    lineHeight: 1.3,
                    textDecoration: "none",
                  }}
                >
                  {entry.title}
                </Link>
                <p
                  style={{
                    display: "-webkit-box",
                    margin: 0,
                    overflow: "hidden",
                    color: "var(--ink-secondary)",
                    fontSize: 13.5,
                    lineHeight: 1.45,
                    WebkitBoxOrient: "vertical",
                    WebkitLineClamp: 2,
                  }}
                >
                  {entry.description}
                </p>
                {entry.metricText ? (
                  <span style={{ color: "var(--ink-muted)", fontSize: 12 }}>
                    {entry.metricText}
                  </span>
                ) : null}
              </article>
            ))
          ) : (
            <div
              style={{
                padding: "22px 14px",
                border: "1px dashed var(--line-strong)",
                borderRadius: "var(--radius-md)",
                color: "var(--ink-secondary)",
                fontSize: 14,
                lineHeight: 1.5,
              }}
            >
              No matching recent events in this audience yet. Try another audience to explore the latest discoveries.
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

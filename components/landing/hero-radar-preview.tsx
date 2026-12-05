"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, GitBranch, Heart, MessageSquare, PackageCheck, Sparkles, Star } from "lucide-react";
import { formatCompactCount, stripDecorativeEmoji } from "@/lib/format";
import type { FrontPageAppHighlight } from "@/lib/front-page";
import { getProjectSlug } from "@/lib/project-slug";
import { AGENT_CATEGORY, CORE_CATEGORIES } from "@/lib/radar-categories";
import type { RadarItem } from "@/types/radar";

type PreviewMode = "repo" | "app";

// Only include categories that the dashboard can initialize from its source query.
const discoveryCategories = [...CORE_CATEGORIES, AGENT_CATEGORY];

const categoryLinkStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  minHeight: 38,
  padding: "7px 11px",
  border: "1px solid var(--line)",
  borderRadius: "var(--radius-control)",
  background: "var(--surface-subtle)",
  color: "var(--ink)",
  fontSize: 13.5,
  fontWeight: 650,
  lineHeight: 1.3,
  textDecoration: "none",
  transition: "background-color .15s ease, border-color .15s ease, color .15s ease",
} as const;

const actionLinkStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  minHeight: 38,
  padding: "7px 12px",
  border: "1px solid var(--accent-border)",
  borderRadius: "var(--radius-control)",
  background: "var(--accent-soft)",
  color: "var(--accent-dark)",
  fontSize: 13.5,
  fontWeight: 700,
  textDecoration: "none",
} as const;

export function HeroRadarPreview({
  featured,
  featuredApp,
  deltaStars,
}: {
  featured?: RadarItem | null;
  featuredApp?: FrontPageAppHighlight | null;
  deltaStars?: number | null;
} = {}) {
  const [mode, setMode] = useState<PreviewMode>("repo");

  const title = featured ? stripDecorativeEmoji(featured.title) : "";
  const category = featured?.agent_type ?? featured?.category ?? "";
  const signalText =
    featured && typeof (featured.breakout_score ?? featured.score) === "number"
      ? `Breakout ${featured.breakout_score ?? featured.score}`
      : null;
  const summary =
    stripDecorativeEmoji(featured?.readme_summary) ||
    stripDecorativeEmoji(featured?.description) ||
    "No description is available from the source yet.";
  const license = featured?.license || null;
  const stars = typeof featured?.stars === "number" ? formatCompactCount(featured.stars) : null;
  const forks = typeof featured?.forks === "number" ? formatCompactCount(featured.forks) : null;
  const detailHref = featured?.title ? `/tools/${getProjectSlug(featured.title)}` : "/dashboard";

  const activeMode: PreviewMode = featuredApp && (mode === "app" || !featured) ? "app" : "repo";
  const dynamicContextLabel =
    activeMode === "app" && featuredApp
      ? featuredApp.surfaceLabel === "HF Space"
        ? "Top Hugging Face Space & interactive demo"
        : featuredApp.surfaceLabel === "SaaS / Web App"
          ? "Top SaaS launch & browser AI web app"
          : "Top open-source app with live product site"
      : featured ? "Top rising open-source AI repository" : "Explore the technology landscape";

  return (
    <div className="hero-preview-stack" data-ui>
      <div className="hero-preview-kicker-bar">
        <div className="hero-preview-kicker-copy">
          <h2 className="hero-preview-kicker">Explore the radar</h2>
          <p className="hero-preview-kicker-sub">{dynamicContextLabel}</p>
        </div>
        {featuredApp && (
          <div className="hero-preview-switcher" role="tablist" aria-label="Switch featured item">
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === "repo"}
              className={activeMode === "repo" ? "is-active" : ""}
              onClick={() => setMode("repo")}
              style={{
                padding: "7px 10px",
                border: "1px solid var(--line)",
                borderRadius: "var(--radius-control)",
                background: activeMode === "repo" ? "var(--accent-soft)" : "var(--surface)",
                color: activeMode === "repo" ? "var(--accent-dark)" : "var(--ink)",
                fontWeight: 650,
                cursor: "pointer",
              }}
            >
              Open-source
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === "app"}
              className={activeMode === "app" ? "is-active" : ""}
              onClick={() => setMode("app")}
              style={{
                padding: "7px 10px",
                border: "1px solid var(--line)",
                borderRadius: "var(--radius-control)",
                background: activeMode === "app" ? "var(--accent-soft)" : "var(--surface)",
                color: activeMode === "app" ? "var(--accent-dark)" : "var(--ink)",
                fontWeight: 650,
                cursor: "pointer",
              }}
            >
              Live apps
            </button>
          </div>
        )}
      </div>

      <aside className="hero-preview" aria-label="Featured discovery and technology categories">
        {activeMode === "app" && featuredApp ? (
          <>
            <div className="hero-preview-header">
              <div>
                <span className="hero-preview-badge">{featuredApp.surfaceLabel}</span>
                <Link href={featuredApp.detailHref} className="hero-preview-title-link">
                  <strong>{stripDecorativeEmoji(featuredApp.name) || featuredApp.name}</strong>
                </Link>
              </div>
              <span className="hero-preview-signal">
                {typeof featuredApp.likes === "number"
                  ? `${formatCompactCount(featuredApp.likes)} likes`
                  : typeof featuredApp.points === "number"
                    ? `${formatCompactCount(featuredApp.points)} pts`
                    : featuredApp.deltaStars && featuredApp.deltaStars > 0
                      ? `+${formatCompactCount(featuredApp.deltaStars)} stars`
                      : featuredApp.category}
              </span>
            </div>

            <p className="hero-preview-summary">
              {stripDecorativeEmoji(featuredApp.description) || featuredApp.description}
            </p>

            <div className="hero-preview-meta">
              <span><Sparkles size={15} aria-hidden="true" /> {featuredApp.category}</span>
              {typeof featuredApp.likes === "number" && (
                <span><Heart size={15} aria-hidden="true" /> {formatCompactCount(featuredApp.likes)} likes</span>
              )}
              {typeof featuredApp.points === "number" && (
                <span><MessageSquare size={15} aria-hidden="true" /> {formatCompactCount(featuredApp.points)} HN points</span>
              )}
              {typeof featuredApp.stars === "number" && (
                <span><Star size={15} fill="currentColor" aria-hidden="true" /> {formatCompactCount(featuredApp.stars)} stars</span>
              )}
            </div>

            <div className="hero-preview-evidence">
              <strong>Explore by category</strong>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 11 }}>
                {discoveryCategories.map((item) => (
                  <Link
                    key={item}
                    href={`/dashboard?source=${encodeURIComponent(item)}`}
                    style={categoryLinkStyle}
                  >
                    {item}<ArrowUpRight size={13} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>

            <div className="hero-preview-footer">
              <Link href={featuredApp.detailHref} style={actionLinkStyle}>
                View app profile <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <a href={featuredApp.liveUrl} target="_blank" rel="noreferrer" style={actionLinkStyle}>
                Try live <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </div>
          </>
        ) : (
          <>
            <div className="hero-preview-header">
              <div>
                <span className="hero-preview-badge">{category || "Open-source project"}</span>
                <Link href={detailHref} className="hero-preview-title-link">
                  <strong>{title || "No featured project available"}</strong>
                </Link>
              </div>
              {(deltaStars && deltaStars > 0) || signalText ? (
                <span className="hero-preview-signal">
                  {deltaStars && deltaStars > 0 ? `+${formatCompactCount(deltaStars)} stars` : signalText}
                </span>
              ) : null}
            </div>

            <p className="hero-preview-summary">{summary}</p>

            <div className="hero-preview-meta">
              {license ? <span><PackageCheck size={15} aria-hidden="true" /> {license}</span> : null}
              {stars ? <span><Star size={15} fill="currentColor" aria-hidden="true" /> {stars} stars</span> : null}
              {forks ? <span><GitBranch size={15} aria-hidden="true" /> {forks} forks</span> : null}
            </div>

            <div className="hero-preview-evidence">
              <strong>Explore by category</strong>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 11 }}>
                {discoveryCategories.map((item) => (
                  <Link
                    key={item}
                    href={`/dashboard?source=${encodeURIComponent(item)}`}
                    style={categoryLinkStyle}
                  >
                    {item}<ArrowUpRight size={13} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>

            <div className="hero-preview-footer">
              <Link href={detailHref} style={actionLinkStyle}>
                View full profile <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link href="/dashboard" style={actionLinkStyle}>
                Open-Source Radar <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

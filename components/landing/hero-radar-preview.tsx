"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, GitBranch, Heart, MessageSquare, PackageCheck, Sparkles, Star } from "lucide-react";
import { formatCompactCount, stripDecorativeEmoji } from "@/lib/format";
import type { FrontPageAppHighlight } from "@/lib/front-page";
import { getProjectSlug } from "@/lib/project-slug";
import type { CoreHeroRole, RadarItem } from "@/types/radar";

type PreviewRole = CoreHeroRole;
type PreviewMode = "repo" | "app";

const rolePreviews: Record<
  PreviewRole,
  {
    label: string;
    heading: string;
    checks: string[];
    ctaLabel: string;
  }
> = {
  developers: {
    label: "Developers",
    heading: "Checks before you adopt it",
    checks: [
      "TypeScript · MIT license listed",
      "Release v2.11.0 published recently",
      "214,016 stars · 11,390 forks",
    ],
    ctaLabel: "Open developer feed",
  },
  founders: {
    label: "Founders",
    heading: "Things worth validating",
    checks: [
      "Workflow: web scraping & markdown retrieval for AI agents",
      "Active open-source adoption — validate willingness to pay separately",
      "Compare managed hosting vs self-hosted maintenance cost",
    ],
    ctaLabel: "Open founder feed",
  },
  creators: {
    label: "Creators",
    heading: "Useful research angles",
    checks: [
      "High community momentum on agentic web tooling",
      "Live crawler demo & API workflow easy to walk through",
      "Verify benchmark claims directly in the repository",
    ],
    ctaLabel: "Open creator feed",
  },
};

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
  const [role, setRole] = useState<PreviewRole>("developers");
  const current = rolePreviews[role];

  const liveChecks =
    featured?.audience_evidence?.[role]?.filter(
      (line) => !line.startsWith("Primary source:") && !line.startsWith("Research starting point:"),
    ).slice(0, 3) ?? [];

  const title = stripDecorativeEmoji(featured?.title) || "firecrawl/firecrawl";
  const category = featured?.agent_type ?? featured?.category ?? "Established AI projects";
  const signalText =
    featured && typeof (featured.breakout_score ?? featured.score) === "number"
      ? `Breakout ${featured.breakout_score ?? featured.score}`
      : "Signal 58/65";
  const summary =
    stripDecorativeEmoji(featured?.readme_summary) ||
    stripDecorativeEmoji(featured?.description) ||
    "Turns entire websites into LLM-ready markdown or structured data for AI agents and RAG pipelines.";
  const license = featured?.license || "AGPL-3.0 / MIT";
  const stars = formatCompactCount(featured?.stars ?? 214016);
  const forks = formatCompactCount(featured?.forks ?? 11390);
  const checks = (liveChecks.length > 0 ? liveChecks : current.checks).map((line) =>
    stripDecorativeEmoji(line) || line,
  );
  const detailHref = featured?.title ? `/tools/${getProjectSlug(featured.title)}` : "/dashboard";

  const activeMode: PreviewMode = mode === "app" && featuredApp ? "app" : "repo";
  const dynamicContextLabel =
    activeMode === "app" && featuredApp
      ? featuredApp.surfaceLabel === "HF Space"
        ? "Top Hugging Face Space & interactive demo"
        : featuredApp.surfaceLabel === "SaaS / Web App"
          ? "Top SaaS launch & browser AI web app"
          : "Top open-source app with live product site"
      : "Top rising open-source AI repository";

  return (
    <div className="hero-preview-stack" data-ui>
      <div className="hero-preview-kicker-bar">
        <div className="hero-preview-kicker-copy">
          <h2 className="hero-preview-kicker">Trending today</h2>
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
            >
              Open-source repo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === "app"}
              className={activeMode === "app" ? "is-active" : ""}
              onClick={() => setMode("app")}
            >
              Live app &amp; SaaS
            </button>
          </div>
        )}
      </div>

      <aside className="hero-preview" aria-label="Interactive radar perspective preview">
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
              <strong>What this live entry includes</strong>
              <ul>
                <li>Verified live product page or browser-runnable interactive demo</li>
                <li>Dedicated profile page with capabilities &amp; watchlist tracking</li>
                <li>Original launch source &amp; activity history linked directly</li>
              </ul>
            </div>

            <div className="hero-preview-footer">
              <Link href={featuredApp.detailHref}>
                View app profile <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <a href={featuredApp.liveUrl} target="_blank" rel="noreferrer">
                Try live <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </div>
          </>
        ) : (
          <>
            <div className="hero-preview-header">
              <div>
                <span className="hero-preview-badge">{category}</span>
                <Link href={detailHref} className="hero-preview-title-link">
                  <strong>{title}</strong>
                </Link>
              </div>
              <span className="hero-preview-signal">
                {deltaStars && deltaStars > 0 ? `+${formatCompactCount(deltaStars)} stars` : signalText}
              </span>
            </div>

            <p className="hero-preview-summary">{summary}</p>

            <div className="hero-preview-meta">
              <span><PackageCheck size={15} aria-hidden="true" /> {license}</span>
              <span><Star size={15} fill="currentColor" aria-hidden="true" /> {stars} stars</span>
              <span><GitBranch size={15} aria-hidden="true" /> {forks} forks</span>
            </div>

            <div className="hero-preview-roles" role="group" aria-label="Preview by perspective">
              {(Object.keys(rolePreviews) as PreviewRole[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={role === key ? "is-active" : ""}
                  aria-pressed={role === key}
                  onClick={() => setRole(key)}
                >
                  {rolePreviews[key].label}
                </button>
              ))}
            </div>

            <div className="hero-preview-evidence">
              <strong>{current.heading}</strong>
              <ul>
                {checks.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>

            <div className="hero-preview-footer">
              <Link href={detailHref}>
                View full profile <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link href={`/dashboard?audience=${role}`}>
                {current.ctaLabel} <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

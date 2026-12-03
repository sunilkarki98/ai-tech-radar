"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, GitBranch, PackageCheck, Star } from "lucide-react";
import { formatCompactCount, stripDecorativeEmoji } from "@/lib/format";
import { getProjectSlug } from "@/lib/project-slug";
import type { CoreHeroRole, RadarItem } from "@/types/radar";

type PreviewRole = CoreHeroRole;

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
  deltaStars,
}: {
  featured?: RadarItem | null;
  deltaStars?: number | null;
} = {}) {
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

  return (
    <aside className="hero-preview" data-ui aria-label="Interactive radar perspective preview">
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
        <span>{featured ? "Top live signal from today's radar" : "Sample card from the live workspace"}</span>
        <Link href={`/dashboard?audience=${role}`}>
          {current.ctaLabel} <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}

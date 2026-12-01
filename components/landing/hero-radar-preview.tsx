"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, GitBranch, PackageCheck, Star } from "lucide-react";
import type { AudienceFilter } from "@/types/radar";

type PreviewRole = Exclude<AudienceFilter, "all">;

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

export function HeroRadarPreview() {
  const [role, setRole] = useState<PreviewRole>("developers");
  const current = rolePreviews[role];

  return (
    <aside className="hero-preview" data-ui aria-label="Interactive radar perspective preview">
      <div className="hero-preview-header">
        <div>
          <span className="hero-preview-badge">Established AI projects</span>
          <strong>firecrawl/firecrawl</strong>
        </div>
        <span className="hero-preview-signal">Signal 58/65</span>
      </div>

      <p className="hero-preview-summary">
        Turns entire websites into LLM-ready markdown or structured data for AI agents and RAG pipelines.
      </p>

      <div className="hero-preview-meta">
        <span><PackageCheck size={14} aria-hidden="true" /> AGPL-3.0 / MIT</span>
        <span><Star size={14} aria-hidden="true" /> 214,016 stars</span>
        <span><GitBranch size={14} aria-hidden="true" /> 11,390 forks</span>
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
          {current.checks.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      <div className="hero-preview-footer">
        <span>Sample card from the live workspace</span>
        <Link href={`/dashboard?audience=${role}`}>
          {current.ctaLabel} <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}

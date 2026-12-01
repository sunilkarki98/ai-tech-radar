"use client";

import Link from "next/link";
import { ArrowUpRight, GitCompareArrows, X } from "lucide-react";
import type { RadarItem } from "@/types/radar";
import { getProjectSlug } from "@/lib/project-slug";
import { getProjectIdentity } from "@/lib/project-identity";
import { getSecurityToolRole } from "@/lib/security-tool-role";

interface ProjectComparisonProps {
  items: RadarItem[];
  scoreMax: number;
  onRemove: (url: string) => void;
  onClear: () => void;
  onClose: () => void;
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en").format(value);
}

function formatDate(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getProjectRole(item: RadarItem) {
  return getSecurityToolRole(item) ?? getProjectIdentity(item)?.role ?? null;
}

function getCommunitySignal(item: RadarItem) {
  if (typeof item.stars === "number") return `${formatNumber(item.stars)} GitHub stars`;
  if (typeof item.points === "number") return `${formatNumber(item.points)} Hacker News points`;
  if (typeof item.likes === "number") return `${formatNumber(item.likes)} likes`;
  return "No community metric in source";
}

function getRelease(item: RadarItem) {
  if (item.latest_release_tag) {
    const date = formatDate(item.latest_release_published_at);
    return date ? `${item.latest_release_tag} · ${date}` : item.latest_release_tag;
  }
  if (item.release_lookup_status === "no_published_release") return "No published release found";
  if (item.release_lookup_status === "unavailable") return "Release data unavailable";
  return "Not collected";
}

export function ProjectComparison({
  items,
  scoreMax,
  onRemove,
  onClear,
  onClose,
}: ProjectComparisonProps) {
  if (items.length < 2) return null;

  const rows = [
    {
      label: "Practical role",
      values: items.map((item) => getProjectRole(item) ?? "Not enough source evidence"),
    },
    {
      label: "Useful for",
      values: items.map((item) => getProjectIdentity(item)?.useCases ?? []),
    },
    {
      label: "Discovery category",
      values: items.map((item) =>
        item.security_ecosystem
          ? item.security_type || "Security & ethical hacking"
          : item.agent_ecosystem
            ? item.agent_type || "Agent ecosystem"
            : item.category,
      ),
    },
    {
      label: "Primary language",
      values: items.map((item) => item.language || "Not listed"),
    },
    {
      label: "License",
      values: items.map((item) => item.license || "Not listed — verify before reuse"),
    },
    {
      label: "Last repository update",
      values: items.map((item) => formatDate(item.pushed_at ?? item.updated) ?? "Not available"),
    },
    {
      label: "Latest published release",
      values: items.map(getRelease),
    },
    {
      label: "Community signal",
      values: items.map(getCommunitySignal),
    },
    {
      label: "Radar signal",
      values: items.map((item) =>
        typeof item.score === "number"
          ? `${item.score}/${scoreMax}`
          : "Not scored by this system",
      ),
    },
    {
      label: "Topics",
      values: items.map((item) => (item.topics ?? item.tags ?? []).slice(0, 8)),
    },
  ];

  return (
    <section className="project-comparison-panel" aria-labelledby="project-comparison-title">
      <div className="project-comparison-heading">
        <div>
          <div className="section-kicker">SIDE-BY-SIDE REVIEW</div>
          <h2 id="project-comparison-title">
            <GitCompareArrows size={20} />
            Compare projects
          </h2>
          <p>Use source-backed details to decide what is worth investigating further.</p>
        </div>
        <div className="project-comparison-actions">
          <button type="button" className="comparison-clear-button" onClick={onClear}>
            Clear selection
          </button>
          <button type="button" className="comparison-close-button" onClick={onClose} aria-label="Close comparison">
            <X size={17} />
          </button>
        </div>
      </div>

      <div className="project-comparison-table-scroll" role="region" aria-label="Project comparison table" tabIndex={0}>
        <table className="project-comparison-table">
          <thead>
            <tr>
              <th className="comparison-dimension-heading" scope="col">Compare by</th>
              {items.map((item) => (
                <th scope="col" key={item.url}>
                  <div className="comparison-project-heading">
                    <strong>{item.title}</strong>
                    <div>
                      <Link href={`/tools/${getProjectSlug(item.title)}`}>
                        Details
                      </Link>
                      <a href={item.url} target="_blank" rel="noreferrer">
                        Source <ArrowUpRight size={12} />
                      </a>
                    </div>
                    <button type="button" onClick={() => onRemove(item.url)} aria-label={`Remove ${item.title} from comparison`}>
                      <X size={13} /> Remove
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                {row.values.map((value, index) => (
                  <td key={items[index].url}>
                    {Array.isArray(value) ? (
                      value.length > 0 ? (
                        <div className="comparison-topic-list">
                          {value.map((entry) => <span key={entry}>{entry}</span>)}
                        </div>
                      ) : (
                        <span className="comparison-muted">Not available</span>
                      )
                    ) : (
                      <span className={String(value).startsWith("Not ") ? "comparison-muted" : ""}>
                        {value}
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="project-comparison-note">
        Data comes from the latest available collection. Missing details are not assumptions: check the original source.
        GitHub stars, Hacker News points and likes are different signals and should not be treated as equivalent.
        Radar signal is a discovery sorting hint, not a quality or safety rating. Always review license terms before reuse.
      </p>
    </section>
  );
}

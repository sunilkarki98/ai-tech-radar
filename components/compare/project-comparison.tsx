"use client";

import { ArrowUpRight, GitCompareArrows, X } from "lucide-react";
import { GithubIcon, isGithubUrl } from "@/components/ui/github-icon";
import type { RadarItem, RadarTrendsReport } from "@/types/radar";
import { formatCount, formatDisplayDate, stripDecorativeEmoji } from "@/lib/format";
import { getProjectIdentity } from "@/lib/project-identity";
import { getSecurityToolRole } from "@/lib/security-tool-role";
import { findProjectTrend, formatTrendSummary } from "@/lib/trends";

interface ProjectComparisonProps {
  items: RadarItem[];
  scoreMax: number;
  trends?: RadarTrendsReport | null;
  onRemove: (url: string) => void;
  onClear: () => void;
  onClose: () => void;
}

function getProjectRole(item: RadarItem) {
  return getSecurityToolRole(item) ?? getProjectIdentity(item)?.role ?? null;
}

function getCommunitySignal(item: RadarItem) {
  if (typeof item.stars === "number") return `${formatCount(item.stars)} GitHub stars`;
  if (typeof item.points === "number") return `${formatCount(item.points)} Hacker News points`;
  if (typeof item.likes === "number") return `${formatCount(item.likes)} likes`;
  return "No community metric in source";
}

function getRelease(item: RadarItem) {
  if (item.latest_release_tag) {
    const date = formatDisplayDate(item.latest_release_published_at);
    return date ? `${item.latest_release_tag} · ${date}` : item.latest_release_tag;
  }
  if (item.release_lookup_status === "no_published_release") return "No published release found";
  if (item.release_lookup_status === "unavailable") return "Release data unavailable";
  return "Not collected";
}

function getMaintenanceLabel(item: RadarItem) {
  if (!item.maintenance_status) return "Not classified";
  if (typeof item.maintenance_days === "number") {
    return `${item.maintenance_status} (${item.maintenance_days}d since push)`;
  }
  return item.maintenance_status;
}

export function ProjectComparison({
  items,
  scoreMax,
  trends,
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
      values: items.map(
        (item) => formatDisplayDate(item.pushed_at ?? item.updated) ?? "Not available",
      ),
    },
    ...(items.some((item) => Boolean(item.maintenance_status))
      ? [
          {
            label: "Maintenance activity",
            values: items.map(getMaintenanceLabel),
          },
        ]
      : []),
    {
      label: "Latest published release",
      values: items.map(getRelease),
    },
    {
      label: "Community signal",
      values: items.map(getCommunitySignal),
    },
    {
      label: "Observed history",
      values: items.map((item) => {
        const summary = formatTrendSummary(findProjectTrend(trends, item.url));
        return summary.detail ? `${summary.text} · ${summary.detail}` : summary.text;
      }),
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
          <span className="comparison-eyebrow">Side-by-side review</span>
          <h2 id="project-comparison-title">
            <GitCompareArrows size={19} aria-hidden="true" />
            Compare {items.length} projects
          </h2>
          <p>Source-backed metadata to help you decide what is worth investigating or adopting.</p>
        </div>
        <div className="project-comparison-actions">
          <button type="button" className="comparison-clear-button" onClick={onClear}>
            Clear selection
          </button>
          <button
            type="button"
            className="comparison-close-button"
            onClick={onClose}
            aria-label="Close comparison"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="project-comparison-table-scroll"
        role="region"
        aria-label="Project comparison table"
        tabIndex={0}
      >
        <table className="project-comparison-table">
          <thead>
            <tr>
              <th className="comparison-dimension-heading" scope="col">
                Compare by
              </th>
              {items.map((item) => {
                const displayTitle = stripDecorativeEmoji(item.title) || item.title;
                return (
                  <th scope="col" key={item.url}>
                    <div className="comparison-project-heading">
                      <strong>{displayTitle}</strong>
                      <div className="comparison-project-links">
                        <a href={item.url} target="_blank" rel="noreferrer">
                          Source{" "}
                          {isGithubUrl(item.url) ? (
                            <GithubIcon size={12} />
                          ) : (
                            <ArrowUpRight size={12} aria-hidden="true" />
                          )}
                        </a>
                      </div>
                      <button
                        type="button"
                        className="comparison-remove-button"
                        onClick={() => onRemove(item.url)}
                        aria-label={`Remove ${displayTitle} from comparison`}
                      >
                        <X size={13} aria-hidden="true" /> Remove
                      </button>
                    </div>
                  </th>
                );
              })}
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
                        row.label === "Topics" ? (
                          <div className="comparison-topic-list">
                            {value.map((entry) => (
                              <span key={entry}>{entry}</span>
                            ))}
                          </div>
                        ) : (
                          <ul className="comparison-usecase-list">
                            {value.map((entry) => (
                              <li key={entry}>{entry}</li>
                            ))}
                          </ul>
                        )
                      ) : (
                        <span className="comparison-muted">Not enough source evidence</span>
                      )
                    ) : (
                      <span
                        className={
                          String(value).startsWith("Not ") ||
                          String(value).startsWith("No ") ||
                          String(value).startsWith("Release data") ||
                          String(value).startsWith("Baseline recorded")
                            ? "comparison-muted"
                            : ""
                        }
                      >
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
        Data comes from the latest collection. Missing details are not filled in: inspect the original source. GitHub stars, Hacker News points, and likes are distinct signals and not equivalent. Radar signal is a discovery sorting hint, not a quality or safety rating.
      </p>
    </section>
  );
}

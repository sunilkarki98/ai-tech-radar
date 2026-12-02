import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  MessageSquare,
  Play,
  Star,
} from "lucide-react";
import Link from "next/link";
import type { AudienceFilter, RadarItem } from "@/types/radar";
import { getCategoryTone } from "@/lib/category-theme";
import {
  formatCompactCount,
  formatCount,
  formatReleaseAge,
  formatShortDate,
  stripDecorativeEmoji,
} from "@/lib/format";
import { getProjectSlug } from "@/lib/project-slug";
import { getSecurityToolRole } from "@/lib/security-tool-role";

interface DiscoveryCardProps {
  item: RadarItem;
  audience: AudienceFilter;
  scoreMax: number;
  isSaved: boolean;
  onToggleSaved: () => void;
  layout?: "card" | "list";
}

function itemDate(item: RadarItem) {
  return item.updated ?? item.pushed_at?.slice(0, 10) ?? item.published_at?.slice(0, 10);
}

function getAudienceChecks(item: RadarItem, audience: AudienceFilter) {
  if (audience === "all") return [];
  return (item.audience_evidence?.[audience] ?? [])
    .filter(
      (entry) =>
        !entry.startsWith("Primary source:") && !entry.startsWith("Research starting point:"),
    )
    .slice(0, 2);
}

function getAudienceHeading(audience: AudienceFilter) {
  if (audience === "developers") return "Developer checks";
  if (audience === "founders") return "Validation notes";
  return "Creator angles";
}

function DuplicateReview({ item }: { item: RadarItem }) {
  const related = item.duplicate_review?.related_repositories ?? [];
  if (related.length === 0) return null;

  return (
    <details className="duplicate-review">
      <summary>Review {related.length} similar {related.length === 1 ? "repository" : "repositories"}</summary>
      <ul>
        {related.map((repository) => {
          const safeRepository = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository);
          return (
            <li key={repository}>
              {safeRepository ? (
                <a href={`https://github.com/${repository}`} target="_blank" rel="noreferrer">
                  {repository}
                </a>
              ) : repository}
            </li>
          );
        })}
      </ul>
      <p>Similarity is a review signal, not proof of copying.</p>
    </details>
  );
}

function shortLaneLabel(item: RadarItem): string {
  if (item.security_ecosystem) {
    return item.security_type || "Security tool";
  }
  if (item.agent_ecosystem) {
    return item.agent_type || "Agent tool";
  }
  const lower = item.category.toLowerCase();
  if (lower.includes("hacker news")) return "HN discussion";
  if (lower.includes("hugging face")) return "AI Space demo";
  if (lower.includes("new ai")) return "New project";
  if (lower.includes("emerging")) return "Emerging (1–500 stars)";
  if (lower.includes("established")) return "Established";
  if (lower.includes("recently active")) return "Active";
  return item.category;
}

export function DiscoveryCard({
  item,
  audience,
  scoreMax,
  isSaved,
  onToggleSaved,
  layout = "card",
}: DiscoveryCardProps) {
  const tone = getCategoryTone(item.category);
  const securityToolRole = getSecurityToolRole(item);
  const isHuggingFace = item.category.toLowerCase().includes("hugging face");
  const isHackerNews = item.category.toLowerCase().includes("hacker news");
  const cleanTitle = stripDecorativeEmoji(item.title) || item.title;
  const readmeSummary = stripDecorativeEmoji(item.readme_summary);
  const sourceDescription = stripDecorativeEmoji(item.description);
  const hasSourceDescription =
    Boolean(sourceDescription) &&
    sourceDescription.toLowerCase() !== cleanTitle.toLowerCase();
  const readmeNeedsContext =
    Boolean(readmeSummary) &&
    /^(it|this|the app|the tool|the project)\b/i.test(readmeSummary);

  const summary =
    (readmeSummary && !readmeNeedsContext
      ? readmeSummary
      : hasSourceDescription
        ? sourceDescription
        : readmeSummary) ||
    (isHackerNews
      ? "Community discussion on Hacker News. Open the thread to read practitioner feedback."
      : isHuggingFace
        ? "Interactive AI Space demo on Hugging Face."
        : "No summary provided by the repository yet.");

  const shortDate = formatShortDate(itemDate(item));
  const laneLabel = shortLaneLabel(item);
  const audienceChecks = getAudienceChecks(item, audience);
  const primaryHref = isHackerNews && item.discussion_url ? item.discussion_url : item.url;
  const primaryActionLabel = isHuggingFace
    ? "Open Space"
    : isHackerNews
      ? "Read thread"
      : "Repository";

  const primaryMetric =
    item.stars !== undefined
      ? {
          compact: formatCompactCount(item.stars),
          full: `${formatCount(item.stars)} stars`,
          suffix: "stars",
          icon: Star,
        }
      : item.points !== undefined
        ? {
            compact: formatCompactCount(item.points),
            full: `${formatCount(item.points)} points`,
            suffix: "pts",
            icon: Star,
          }
        : item.likes !== undefined
          ? {
              compact: formatCompactCount(item.likes),
              full: `${formatCount(item.likes)} likes`,
              suffix: "likes",
              icon: Star,
            }
          : null;

  if (layout === "list") {
    const MetricIcon = primaryMetric?.icon;
    return (
      <article className="discovery-row" data-tone={tone}>
        <div className="discovery-row-main">
          <div className="discovery-row-head">
            <span className="source-label">
              <span className="source-dot" aria-hidden="true" />
              {laneLabel}
            </span>
            {securityToolRole && <span className="security-tool-role">{securityToolRole}</span>}
            {item.security_ecosystem && item.maintenance_status && (
              <span className={`maintenance-status maintenance-${item.maintenance_status.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} title={typeof item.maintenance_days === "number" ? `Last pushed ${item.maintenance_days} days ago` : "Maintenance status based on available repository metadata"}>
                {item.maintenance_status}
              </span>
            )}
            <h4 className="discovery-row-title">
              <Link href={`/tools/${getProjectSlug(item.title)}`}>{cleanTitle}</Link>
            </h4>
          </div>
          <p className="discovery-row-summary">{summary}</p>
          <DuplicateReview item={item} />
        </div>

        <div className="discovery-row-meta">
          {primaryMetric && MetricIcon && (
            <span className="row-metric" title={primaryMetric.full}>
              <MetricIcon size={13} aria-hidden="true" />
              {primaryMetric.compact}
            </span>
          )}
          {!isHackerNews && !isHuggingFace && (
            <span className={item.license ? "row-license" : "fact-warning"}>
              {item.license || "No license"}
            </span>
          )}
          {isHuggingFace && item.sdk && <span className="row-license">{item.sdk}</span>}
          {isHackerNews && item.comments !== undefined && (
            <span className="row-metric">
              <MessageSquare size={13} aria-hidden="true" /> {item.comments}
            </span>
          )}
          {shortDate && <span className="row-date">{shortDate}</span>}
          {typeof item.score === "number" && (
            <span className="signal-pill" title={`Radar signal ${item.score} out of ${scoreMax}`}>
              {item.score}/{scoreMax}
            </span>
          )}
        </div>

        <div className="discovery-row-actions">
          <button
            type="button"
            className={`save-project-button ${isSaved ? "is-saved" : ""}`}
            onClick={onToggleSaved}
            aria-pressed={isSaved}
            aria-label={isSaved ? `Remove ${cleanTitle} from saved` : `Save ${cleanTitle}`}
          >
            {isSaved ? <BookmarkCheck size={14} aria-hidden="true" /> : <Bookmark size={14} aria-hidden="true" />}
          </button>
          <a
            className="row-external-link"
            href={primaryHref}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open ${cleanTitle} external source`}
          >
            <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
      </article>
    );
  }

  return (
    <article className="discovery-card" data-tone={tone}>
      <div className="card-topline">
        <div className="card-classification">
          <span className="source-label">
            <span className="source-dot" aria-hidden="true" />
            {laneLabel}
          </span>
          {securityToolRole && <span className="security-tool-role">{securityToolRole}</span>}
        </div>
        <div className="card-topline-actions">
          {typeof item.score === "number" && (
            <span className="signal-pill" title={`Radar signal ${item.score} out of ${scoreMax}`}>
              {item.score}/{scoreMax}
            </span>
          )}
          <button
            type="button"
            className={`save-project-button ${isSaved ? "is-saved" : ""}`}
            onClick={onToggleSaved}
            aria-pressed={isSaved}
            aria-label={isSaved ? `Remove ${cleanTitle} from saved projects` : `Save ${cleanTitle} to your radar`}
          >
            {isSaved ? <BookmarkCheck size={14} aria-hidden="true" /> : <Bookmark size={14} aria-hidden="true" />}
            <span>{isSaved ? "Saved" : "Save"}</span>
          </button>
        </div>
      </div>

      <h4 className="discovery-title">
        <Link href={`/tools/${getProjectSlug(item.title)}`}>{cleanTitle}</Link>
      </h4>

      <p className="discovery-description">{summary}</p>
      <DuplicateReview item={item} />

      {audienceChecks.length > 0 && (
        <div className="card-audience-checks">
          <strong>{getAudienceHeading(audience)}</strong>
          <ul>
            {audienceChecks.map((entry, index) => (
              <li key={`${item.url}-check-${index}`}>{stripDecorativeEmoji(entry)}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="discovery-facts" aria-label="Project details">
        {primaryMetric && (
          <span title={primaryMetric.full}>
            <primaryMetric.icon size={13} aria-hidden="true" />
            {primaryMetric.compact} {primaryMetric.suffix}
          </span>
        )}
        {isHackerNews && item.comments !== undefined && (
          <span>
            <MessageSquare size={13} aria-hidden="true" />
            {formatCount(item.comments)} comments
          </span>
        )}
        {item.language && item.language !== "Not listed" && <span>{item.language}</span>}
        {isHuggingFace && item.sdk && <span>{item.sdk}</span>}
        {!isHackerNews && !isHuggingFace && (
          <span className={item.license ? "" : "fact-warning"}>
            {item.license || "No license"}
          </span>
        )}
        {item.latest_release_age_days !== undefined ? (
          <span>{formatReleaseAge(item.latest_release_age_days)}</span>
        ) : (
          shortDate && <span>{shortDate}</span>
        )}
      </div>

      <div className="discovery-card-footer">
        <Link href={`/tools/${getProjectSlug(item.title)}`} className="tool-details-link">
          Details
        </Link>
        <div className="discovery-links">
          {item.homepage && !isHuggingFace && (
            <a href={item.homepage} target="_blank" rel="noreferrer">
              <Play size={12} aria-hidden="true" /> Demo
            </a>
          )}
          <a href={primaryHref} target="_blank" rel="noreferrer">
            {primaryActionLabel} <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
}

import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Check,
  Code2,
  GitCompareArrows,
  FolderKanban,
  MessageSquare,
  Play,
  Star,
} from "lucide-react";
import type { ReactNode } from "react";
import type { AudienceFilter, RadarItem } from "@/types/radar";
import { getCategoryTone } from "@/lib/category-theme";
import {
  formatCompactCount,
  formatCount,
  formatReleaseAge,
  formatShortDate,
  stripDecorativeEmoji,
} from "@/lib/format";
import { resolveSecondaryAction } from "@/lib/link-label";
import { getSecurityToolRole } from "@/lib/security-tool-role";
import { GithubIcon, isGithubUrl } from "@/components/ui/github-icon";
import { isHuggingFaceUrl } from "@/components/ui/hugging-face-icon";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";

interface DiscoveryCardProps {
  item: RadarItem;
  iconUrl?: string;
  audience: AudienceFilter;
  scoreMax: number;
  isSaved: boolean;
  onToggleSaved: () => void;
  isCompared?: boolean;
  onToggleCompare?: () => void;
  compareDisabled?: boolean;
  layout?: "card" | "list";
  trendDelta?: number | null;
  personalDetailsSlot?: ReactNode;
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

const AUDIENCE_HEADINGS: Record<Exclude<AudienceFilter, "all">, string> = {
  developers: "Developer checks",
  founders: "Validation notes",
  creators: "Creator angles",
  researchers: "Research fit",
  designers: "Design fit",
  marketers: "Marketing fit",
};

function getAudienceHeading(audience: AudienceFilter) {
  if (audience === "all") return "";
  return AUDIENCE_HEADINGS[audience];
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

function extractHostname(url?: string | null): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return host || null;
  } catch {
    return null;
  }
}

function shortLaneLabel(item: RadarItem): string {
  if (item.security_ecosystem) {
    return item.security_type || "Security tool";
  }
  if (item.agent_ecosystem) {
    return item.agent_type || "Agent tool";
  }
  const lower = item.category.toLowerCase();
  if (lower.includes("hacker news")) {
    return /^show hn\b/i.test(item.title.trim()) ? "Show HN launch" : "HN discussion";
  }
  if (lower.includes("hugging face") && lower.includes("paper")) return "AI paper";
  if (lower.includes("hugging face")) return "AI Space demo";
  if (lower.includes("new ai")) return "New project";
  if (lower.includes("emerging")) return "Emerging (1–500 stars)";
  if (lower.includes("established")) return "Established";
  if (lower.includes("recently active")) return "Active";
  return item.category;
}

export function DiscoveryCard({
  item,
  iconUrl,
  audience,
  scoreMax,
  isSaved,
  onToggleSaved,
  isCompared = false,
  onToggleCompare,
  compareDisabled = false,
  layout = "card",
  trendDelta = null,
  personalDetailsSlot,
}: DiscoveryCardProps) {
  const tone = getCategoryTone(item.category);
  const securityToolRole = getSecurityToolRole(item);
  const isHuggingFace = item.category.toLowerCase().includes("hugging face");
  const isHackerNews = item.category.toLowerCase().includes("hacker news");
  const isShowHn = isHackerNews && /^show hn\b/i.test(item.title.trim());
  const externalSiteUrl =
    isHackerNews && item.external_url && !item.external_url.includes("news.ycombinator.com")
      ? item.external_url
      : null;
  const externalDomain = extractHostname(externalSiteUrl ?? item.url);
  const identityKind = externalSiteUrl ? "app" : item.url.includes("github.com/") ? "repository" : "generic";
  const identityUrl = externalSiteUrl ?? item.url;
  const cleanTitle = stripDecorativeEmoji(item.title) || item.title;
  const readmeSummary = stripDecorativeEmoji(item.readme_summary);
  const sourceDescription = stripDecorativeEmoji(item.description);
  const hasSourceDescription =
    Boolean(sourceDescription) &&
    sourceDescription.toLowerCase() !== cleanTitle.toLowerCase();
  const readmeNeedsContext =
    Boolean(readmeSummary) &&
    /^(it|this|the app|the tool|the project)\b/i.test(readmeSummary);

  const hnFallbackSummary = isShowHn
    ? `Show HN launch on ${externalDomain ?? "external site"} (${formatCount(item.points ?? 0)} points, ${formatCount(item.comments ?? 0)} comments).`
    : `Hacker News thread on ${externalDomain ?? "news.ycombinator.com"} (${formatCount(item.points ?? 0)} points, ${formatCount(item.comments ?? 0)} comments).`;

  const summary =
    (readmeSummary && !readmeNeedsContext
      ? readmeSummary
      : hasSourceDescription
        ? sourceDescription
        : readmeSummary) ||
    (isHackerNews
      ? hnFallbackSummary
      : isHuggingFace
        ? "Interactive AI Space demo on Hugging Face."
        : "No summary provided by the repository yet.");

  const shortDate = formatShortDate(itemDate(item));
  const laneLabel = shortLaneLabel(item);
  const audienceChecks = getAudienceChecks(item, audience);
  const primaryHref = isHackerNews && item.discussion_url ? item.discussion_url : item.url;
  const secondaryAction = resolveSecondaryAction({
    isHackerNews,
    isHuggingFace,
    externalUrl: externalSiteUrl ?? item.url,
    homepage: item.homepage,
    primaryHref,
  });
  const primaryActionLabel = isHuggingFace
    ? item.category.toLowerCase().includes("paper")
      ? "Read paper"
      : "Open Space"
    : isHackerNews
      ? "HN thread"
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
              <a href={item.url} target="_blank" rel="noreferrer" className="title-with-tech-icon">
                <ProjectIdentityIcon
                  size={24}
                  name={cleanTitle}
                  url={identityUrl}
                  iconUrl={iconUrl}
                  kind={identityKind}
                  category={item.category}
                  language={item.language}
                  sdk={item.sdk}
                  agentEcosystem={item.agent_ecosystem}
                  agentType={item.agent_type}
                  sourceTypes={isHuggingFaceUrl(item.url) ? ["huggingface"] : undefined}
                />
                <span>{cleanTitle}</span>
              </a>
            </h4>
          </div>
          <p className="discovery-row-summary">{summary}</p>
          <DuplicateReview item={item} />
          {personalDetailsSlot}
        </div>

        <div className="discovery-row-meta">
          {typeof trendDelta === "number" && trendDelta > 0 && (
            <span className="trend-delta-pill" title="Observed star gain across recorded snapshots">
              +{formatCompactCount(trendDelta)} stars
            </span>
          )}
          {primaryMetric && MetricIcon && (
            <span className="row-metric" title={primaryMetric.full}>
              <MetricIcon size={14} fill={MetricIcon === Star ? "currentColor" : "none"} aria-hidden="true" />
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
          {onToggleCompare && (
            <button
              type="button"
              className={`compare-project-button ${isCompared ? "is-compared" : ""}`}
              onClick={onToggleCompare}
              aria-pressed={isCompared}
              disabled={compareDisabled && !isCompared}
              title={
                compareDisabled && !isCompared
                  ? "Maximum 4 projects selected for comparison"
                  : isCompared
                    ? `Remove ${cleanTitle} from comparison`
                    : `Add ${cleanTitle} to comparison`
              }
              aria-label={
                isCompared
                  ? `Remove ${cleanTitle} from comparison`
                  : `Add ${cleanTitle} to comparison`
              }
            >
              {isCompared ? <Check size={14} aria-hidden="true" /> : <GitCompareArrows size={14} aria-hidden="true" />}
            </button>
          )}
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

  const repoLinkHref =
    primaryActionLabel === "Repository"
      ? primaryHref
      : secondaryAction?.isRepo
        ? secondaryAction.href
        : null;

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
        <a href={item.url} target="_blank" rel="noreferrer" className="title-with-tech-icon">
          <ProjectIdentityIcon
            size={24}
            name={cleanTitle}
            url={identityUrl}
            iconUrl={iconUrl}
            kind={identityKind}
            category={item.category}
            language={item.language}
            sdk={item.sdk}
            agentEcosystem={item.agent_ecosystem}
            agentType={item.agent_type}
          />
          <span>{cleanTitle}</span>
        </a>
      </h4>

      <p className="discovery-description">{summary}</p>
      <DuplicateReview item={item} />
      {personalDetailsSlot}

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
        {typeof trendDelta === "number" && trendDelta > 0 && (
          <span className="trend-delta-pill" title="Observed star gain across recorded snapshots">
            +{formatCompactCount(trendDelta)} stars
          </span>
        )}
        {primaryMetric && (
          <span title={primaryMetric.full}>
            <primaryMetric.icon size={14} fill={primaryMetric.icon === Star ? "currentColor" : "none"} aria-hidden="true" />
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
        <div className="discovery-footer-left">
          <a href={item.url} target="_blank" rel="noreferrer" className="tool-details-link">
            {isGithubUrl(item.url) ? (
              <GithubIcon size={13} />
            ) : (
              <FolderKanban size={13} aria-hidden="true" />
            )}
            Source
          </a>
          {onToggleCompare && (
            <button
              type="button"
              className={`compare-project-button ${isCompared ? "is-compared" : ""}`}
              onClick={onToggleCompare}
              aria-pressed={isCompared}
              disabled={compareDisabled && !isCompared}
              title={
                compareDisabled && !isCompared
                  ? "Maximum 4 projects selected for comparison"
                  : isCompared
                    ? `Remove ${cleanTitle} from comparison`
                    : `Add ${cleanTitle} to comparison`
              }
            >
              {isCompared ? <Check size={13} aria-hidden="true" /> : <GitCompareArrows size={13} aria-hidden="true" />}
              <span>{isCompared ? "Comparing" : "Compare"}</span>
            </button>
          )}
          {repoLinkHref && (
            <a
              className="discovery-repo-icon-link"
              href={repoLinkHref}
              target="_blank"
              rel="noreferrer"
              aria-label={`Open ${cleanTitle} repository`}
              title={repoLinkHref.includes("github.com") ? `Open ${cleanTitle} on GitHub` : `Open ${cleanTitle} repository`}
            >
              {repoLinkHref.includes("github.com") ? (
                <GithubIcon size={17} />
              ) : (
                <Code2 size={16} aria-hidden="true" />
              )}
            </a>
          )}
        </div>
        <div className="discovery-links">
          {secondaryAction && !secondaryAction.isRepo && (
            <a href={secondaryAction.href} target="_blank" rel="noreferrer">
              <Play size={12} aria-hidden="true" /> {secondaryAction.label}
            </a>
          )}
          {primaryActionLabel !== "Repository" && (
            <a href={primaryHref} target="_blank" rel="noreferrer">
              {primaryActionLabel} <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

import {
  ArrowUpRight,
  ExternalLink,
  GitBranch,
  MessageSquare,
  PackageCheck,
  Star,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  GitCompareArrows,
} from "lucide-react";
import Link from "next/link";
import type { AudienceFilter, RadarItem } from "@/types/radar";
import { getProjectSlug } from "@/lib/project-slug";
import { getSecurityToolRole } from "@/lib/security-tool-role";
import { getProjectIdentity } from "@/lib/project-identity";
import { getCategoryTone } from "@/lib/category-theme";

interface DiscoveryCardProps {
  item: RadarItem;
  audience: AudienceFilter;
  scoreMax: number;
  isSaved: boolean;
  onToggleSaved: () => void;
  isCompared: boolean;
  onToggleCompared: () => void;
}

function formatNumber(value?: number) {
  return typeof value === "number"
    ? new Intl.NumberFormat("en").format(value)
    : null;
}

function itemDate(item: RadarItem) {
  return item.updated ?? item.pushed_at?.slice(0, 10) ?? item.published_at?.slice(0, 10);
}

function getEvidence(item: RadarItem, audience: AudienceFilter) {
  if (audience !== "all") {
    return item.audience_evidence?.[audience] ?? [];
  }
  return (item.signals ?? []).slice(0, 3);
}

function getEvidenceTitle(audience: AudienceFilter) {
  if (audience === "developers") return "Checks before you adopt it";
  if (audience === "founders") return "Things worth validating";
  if (audience === "creators") return "Useful research angles";
  return "Why it appears in the radar";
}

export function DiscoveryCard({
  item,
  audience,
  scoreMax,
  isSaved,
  onToggleSaved,
  isCompared,
  onToggleCompared,
}: DiscoveryCardProps) {
  const evidence = getEvidence(item, audience)
    .filter((entry) => !entry.startsWith("Primary source:"))
    .slice(0, 4);
  const topics = (item.topics ?? item.tags ?? []).slice(0, 5);
  const date = itemDate(item);
  const tone = getCategoryTone(item.category);
  const securityToolRole = getSecurityToolRole(item);
  const projectIdentity = getProjectIdentity(item);
  const isHuggingFace = item.category.toLowerCase().includes("hugging face");
  const isHackerNews = item.category.toLowerCase().includes("hacker news");
  const readmeSummary = item.readme_summary?.trim();
  const sourceDescription = item.description?.trim();
  const hasSourceDescription =
    Boolean(sourceDescription) &&
    sourceDescription?.toLowerCase() !== item.title.toLowerCase();
  const readmeNeedsContext =
    Boolean(readmeSummary) &&
    /^(it|this|the app|the tool|the project)\b/i.test(readmeSummary ?? "");
  const description = readmeSummary && !readmeNeedsContext
    ? readmeSummary
    : hasSourceDescription
      ? sourceDescription
      : readmeSummary || null;

  const overviewLabel = isHuggingFace
    ? "Demo overview"
    : isHackerNews
      ? "Discussion context"
      : "Project overview";

  const overviewFallback = isHackerNews
    ? "A community discussion. Open the discussion or linked article to understand the full context."
    : isHuggingFace
      ? "The Space is an AI demo. Open it to inspect the task and try the workflow."
      : "No project overview is available from the source yet. Open the repository to inspect its documentation and examples.";

  return (
    <article className="discovery-card" data-tone={tone}>
      <div className="card-topline">
        <div className="card-classification">
          <span className="source-label">{item.security_ecosystem ? item.security_type || "Security & ethical hacking" : item.agent_ecosystem ? item.agent_type || "Agent ecosystem" : item.category}</span>
          {securityToolRole && <span className="security-tool-role">{securityToolRole}</span>}
          {!securityToolRole && projectIdentity && (
            <span className="project-role-label">{projectIdentity.role}</span>
          )}
        </div>
        <div className="card-topline-actions">
          {typeof item.score === "number" ? (
            <span className="signal-pill">Radar signal {item.score}/{scoreMax}</span>
          ) : (
            <span className="source-type-pill">{isHackerNews ? "Discussion" : "AI demo"}</span>
          )}
          <button
            type="button"
            className={`save-project-button ${isSaved ? "is-saved" : ""}`}
            onClick={onToggleSaved}
            aria-pressed={isSaved}
            aria-label={isSaved ? `Remove ${item.title} from saved projects` : `Save ${item.title} to your radar`}
            title={isSaved ? "Remove from saved" : "Save project"}
          >
            {isSaved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
            <span>{isSaved ? "Saved" : "Save"}</span>
          </button>
        </div>
      </div>

      <h4 className="discovery-title">
        <a href={item.url} target="_blank" rel="noreferrer">
          {item.title}<ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </h4>

      <div className="discovery-overview">
        <span className="discovery-overview-label">{overviewLabel}</span>
        <p className="discovery-description">{description || overviewFallback}</p>
      </div>

      {projectIdentity && (
        <div className="discovery-use-cases">
          <span>Useful for</span>
          <p>{projectIdentity.useCases.slice(0, 2).join(" · ")}</p>
        </div>
      )}

      <div className="discovery-facts" aria-label="Project details">
        {item.language && item.language !== "Not listed" && (
          <span>{item.language}</span>
        )}
        {item.license ? (
          <span><PackageCheck size={14} /> {item.license}</span>
        ) : !isHackerNews && (
          <span className="fact-warning">License not listed</span>
        )}
        {item.stars !== undefined && (
          <span><Star size={14} /> {formatNumber(item.stars)} stars</span>
        )}
        {item.forks !== undefined && (
          <span><GitBranch size={14} /> {formatNumber(item.forks)} forks</span>
        )}
        {item.points !== undefined && (
          <span><Star size={14} /> {formatNumber(item.points)} points</span>
        )}
        {item.comments !== undefined && (
          <span><MessageSquare size={14} /> {formatNumber(item.comments)} comments</span>
        )}
        {item.likes !== undefined && (
          <span><Star size={14} /> {formatNumber(item.likes)} likes</span>
        )}
        {item.sdk && <span>{item.sdk}</span>}
        {item.latest_release_tag && (
          <span>Release {item.latest_release_tag}</span>
        )}
        {date && <span>Updated {date}</span>}
      </div>

      {evidence.length > 0 && (
        <details className="card-evidence">
          <summary>{getEvidenceTitle(audience)}</summary>
          <ul>
            {evidence.map((entry, index) => (
              <li key={`${item.url}-evidence-${index}`}>{entry}</li>
            ))}
          </ul>
        </details>
      )}

      {topics.length > 0 && (
        <div className="discovery-topics" aria-label="Related topics">
          {topics.map((topic) => <span key={topic}>{topic}</span>)}
        </div>
      )}

      <div className="discovery-card-footer">
        <span>
          {item.latest_release_age_days !== undefined
            ? `Release ${item.latest_release_age_days} days ago`
            : isHuggingFace
              ? "Open and test the demo"
              : item.security_ecosystem
              ? "Authorized testing only"
              : isHackerNews
                ? "Read the discussion"
                : "Inspect before adopting"}
        </span>
        <div className="discovery-links">
          {item.homepage && (
            <a href={item.homepage} target="_blank" rel="noreferrer">
              Demo / site <ExternalLink size={13} />
            </a>
          )}
          {item.latest_release_url && (
            <a href={item.latest_release_url} target="_blank" rel="noreferrer">
              Release <ExternalLink size={13} />
            </a>
          )}
          {item.discussion_url && (
            <a href={item.discussion_url} target="_blank" rel="noreferrer">
              Discussion <ExternalLink size={13} />
            </a>
          )}
          <button
            type="button"
            className={`compare-card-toggle ${isCompared ? "is-selected" : ""}`}
            onClick={onToggleCompared}
            aria-pressed={isCompared}
            aria-label={isCompared ? `Remove ${item.title} from comparison` : `Add ${item.title} to comparison`}
          >
            <GitCompareArrows size={13} />
            {isCompared ? "Selected" : "Compare"}
          </button>
          <Link href={`/tools/${getProjectSlug(item.title)}`} className="tool-details-link">
            <BookOpen size={13} /> Tool details
          </Link>
          <a href={item.url} target="_blank" rel="noreferrer">
            Original source <ArrowUpRight size={14} />
          </a>
        </div>
      </div>
    </article>
  );
}

import {
  ArrowUpRight,
  ExternalLink,
  GitBranch,
  MessageSquare,
  PackageCheck,
  Star,
} from "lucide-react";
import type { AudienceFilter, RadarItem } from "@/types/radar";

interface DiscoveryCardProps {
  item: RadarItem;
  audience: AudienceFilter;
  scoreMax: number;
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
  if (audience === "developers") return "Implementation checks";
  if (audience === "founders") return "Signals to research";
  if (audience === "creators") return "Research starting points";
  return "Why it appears in the radar";
}

export function DiscoveryCard({
  item,
  audience,
  scoreMax,
}: DiscoveryCardProps) {
  const evidence = getEvidence(item, audience).filter((entry) =>
    !entry.startsWith("Primary source:"),
  ).slice(0, 4);
  const topics = (item.topics ?? item.tags ?? []).slice(0, 5);
  const date = itemDate(item);
  const isHuggingFace = item.category.toLowerCase().includes("hugging face");
  const isHackerNews = item.category.toLowerCase().includes("hacker news");
  const description =
    item.description?.startsWith("Recently updated Hugging Face Space.")
      ? "Recently updated AI demo. Open the Space to inspect its task and test the workflow."
      : item.description || "The source did not provide a description.";

  return (
    <article className="discovery-card">
      <div className="card-topline">
        <span className="source-label">{item.category}</span>
        {typeof item.score === "number" ? (
          <span className="signal-pill">Radar signal {item.score}/{scoreMax}</span>
        ) : (
          <span className="source-type-pill">{isHackerNews ? "Discussion" : "AI demo"}</span>
        )}
      </div>

      <h4 className="discovery-title">
        <a href={item.url} target="_blank" rel="noreferrer">
          {item.title}<ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </h4>

      <p className="discovery-description">{description}</p>

      <div className="discovery-facts">
        {item.language && item.language !== "Not listed" && (
          <span>{item.language}</span>
        )}
        {item.license ? (
          <span><PackageCheck size={12} /> {item.license}</span>
        ) : !isHackerNews && (
          <span className="fact-warning">License not listed</span>
        )}
        {item.stars !== undefined && (
          <span><Star size={12} /> {formatNumber(item.stars)} stars</span>
        )}
        {item.forks !== undefined && (
          <span><GitBranch size={12} /> {formatNumber(item.forks)} forks</span>
        )}
        {item.points !== undefined && (
          <span><Star size={12} /> {formatNumber(item.points)} points</span>
        )}
        {item.comments !== undefined && (
          <span><MessageSquare size={12} /> {formatNumber(item.comments)} comments</span>
        )}
        {item.likes !== undefined && (
          <span><Star size={12} /> {formatNumber(item.likes)} likes</span>
        )}
        {item.sdk && <span>{item.sdk}</span>}
        {item.latest_release_tag && (
          <span>Release {item.latest_release_tag}</span>
        )}
        {date && <span>Updated {date}</span>}
      </div>

      {evidence.length > 0 && (
        <div className="card-evidence">
          <strong>{getEvidenceTitle(audience)}</strong>
          <ul>
            {evidence.map((entry, index) => (
              <li key={`${item.url}-evidence-${index}`}>{entry}</li>
            ))}
          </ul>
        </div>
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
              : isHackerNews
                ? "Read the discussion"
                : "Inspect before adopting"}
        </span>
        <div className="discovery-links">
          {item.homepage && (
            <a href={item.homepage} target="_blank" rel="noreferrer">
              Demo / site <ExternalLink size={12} />
            </a>
          )}
          {item.latest_release_url && (
            <a href={item.latest_release_url} target="_blank" rel="noreferrer">
              Release <ExternalLink size={12} />
            </a>
          )}
          {item.discussion_url && (
            <a href={item.discussion_url} target="_blank" rel="noreferrer">
              Discussion <ExternalLink size={12} />
            </a>
          )}
          <a href={item.url} target="_blank" rel="noreferrer">
            Original source <ArrowUpRight size={13} />
          </a>
        </div>
      </div>
    </article>
  );
}
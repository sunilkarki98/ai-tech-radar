import { ArrowUpRight, ExternalLink } from "lucide-react";
import type { AudienceFilter, RadarItem } from "@/types/radar";

interface DiscoveryCardProps {
  item: RadarItem;
  audience: AudienceFilter;
  scoreMax: number;
}

function formatNumber(value?: number) {
  return typeof value === "number" ? new Intl.NumberFormat("en").format(value) : null;
}

export function DiscoveryCard({
  item,
  audience,
  scoreMax,
}: DiscoveryCardProps) {
  const evidence = audience === "all" ? [] : item.audience_evidence?.[audience] ?? [];
  const scoreAvailable = typeof item.score === "number";
  const topics = (item.topics ?? item.tags ?? []).slice(0, 4);
  const activityDate = item.updated ?? item.pushed_at?.slice(0, 10) ?? item.published_at?.slice(0, 10);

  return (
    <article className="discovery-card">
      <div className="card-overline">
        <span className="category-label">{item.category}</span>
        {scoreAvailable ? (
          <span className="score-label" title="Radar sorting heuristic">
            <span className="score-dot" />
            {item.score}/{scoreMax} signal
          </span>
        ) : (
          <span className="community-label">Community signal</span>
        )}
      </div>

      <h3 className="card-title">
        <a href={item.url} target="_blank" rel="noreferrer">
          {item.title}
          <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </h3>

      <p className="card-description">
        {item.description || "No description was provided by the source."}
      </p>

      <div className="metadata-row" aria-label="Project details">
        {item.language && <span>{item.language}</span>}
        {item.stars !== undefined && <span>★ {formatNumber(item.stars)}</span>}
        {item.forks !== undefined && <span>⑂ {formatNumber(item.forks)} forks</span>}
        {item.watchers !== undefined && item.watchers > 0 && <span>{formatNumber(item.watchers)} watchers</span>}
        {item.sdk && <span>{item.sdk}</span>}
        {item.latest_release_tag && <span>Release {item.latest_release_tag}{item.latest_release_age_days !== undefined ? ` · ${item.latest_release_age_days}d ago` : ""}</span>}
        {item.points !== undefined && <span>▲ {formatNumber(item.points)} points</span>}
        {item.comments !== undefined && <span>{formatNumber(item.comments)} comments</span>}
        {item.likes !== undefined && <span>♥ {formatNumber(item.likes)} likes</span>}
        {activityDate && <span>Updated {activityDate}</span>}
      </div>

      {evidence.length > 0 && (
        <div className="evidence-block">
          <div className="evidence-heading">
            <span className="evidence-marker" />
            {audience === "founders"
              ? "Signals to investigate"
              : audience === "creators"
                ? "Research starting points"
                : "Evaluation notes"}
          </div>
          <ul>
            {evidence.slice(0, 6).map((note, index) => (
              <li key={`${item.url}-${index}`}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {topics.length > 0 && (
        <div className="topic-list" aria-label="Topics">
          {topics.map((topic) => (
            <span className="topic-chip" key={topic}>{topic}</span>
          ))}
        </div>
      )}

      <div className="card-footer">
        <span>{item.license ? `License: ${item.license}` : "Inspect the source before adopting"}</span>
        <div className="card-actions">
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
          <a href={item.url} target="_blank" rel="noreferrer">
            Open source <ArrowUpRight size={14} />
          </a>
        </div>
      </div>
    </article>
  );
}
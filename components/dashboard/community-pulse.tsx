import { ArrowUpRight, MessageSquare } from "lucide-react";
import { TechIcon } from "@/components/ui/tech-icon";
import { formatCount, stripDecorativeEmoji } from "@/lib/format";
import type { RadarItem } from "@/types/radar";

interface CommunityPulseProps {
  items: RadarItem[];
}

function getHostname(url?: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

export function CommunityPulse({ items }: CommunityPulseProps) {
  if (items.length === 0) return null;

  return (
    <section className="community-pulse-panel" aria-labelledby="community-pulse-heading">
      <div className="community-pulse-header">
        <div>
          <h3 id="community-pulse-heading">Practitioner pulse (Hacker News)</h3>
          <p>Top non-launch AI discussions separated from buildable projects.</p>
        </div>
        <span className="group-count">
          {items.length} {items.length === 1 ? "thread" : "threads"}
        </span>
      </div>

      <ul className="community-pulse-list">
        {items.map((item) => {
          const title = stripDecorativeEmoji(item.title) || item.title;
          const articleHref = item.external_url || item.url;
          const discussionHref = item.discussion_url || item.url;
          const domain = getHostname(articleHref);

          return (
            <li className="community-pulse-row" key={item.url}>
              <div className="community-pulse-main">
                <a className="community-pulse-title title-with-tech-icon" href={articleHref} target="_blank" rel="noreferrer">
                  <TechIcon size={15} category={item.category} />
                  <span>{title}</span>
                </a>
                {domain && <span className="community-pulse-domain">{domain}</span>}
              </div>

              <div className="community-pulse-meta">
                <span>{formatCount(item.points ?? 0)} pts</span>
                <span>
                  <MessageSquare size={13} aria-hidden="true" /> {formatCount(item.comments ?? 0)}
                </span>
                <a href={discussionHref} target="_blank" rel="noreferrer">
                  HN thread <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

import { GithubIcon, isGithubUrl } from "@/components/ui/github-icon";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { WatchlistToggleButton } from "@/components/tools/watchlist-toggle-button";
import type { DiscoveredTool, ToolDiscoverySourceType } from "@/types/radar";
import styles from "./seo-hubs.module.css";

const SOURCE_ACTION_LABELS: Partial<Record<ToolDiscoverySourceType, string>> = {
  github: "Open GitHub source",
  hacker_news: "Open Hacker News source",
  huggingface: "Open Hugging Face source",
  product_hunt: "Open Product Hunt source",
  web: "Open original source",
};

export function SeoHubToolList({
  tools,
  sourceType,
}: {
  tools: DiscoveredTool[];
  sourceType?: ToolDiscoverySourceType;
}) {
  return (
    <ul className={styles.list}>
      {tools.map((tool) => (
        <li className={styles.item} key={tool.url}>
          <ProjectIdentityIcon
            size={36}
            name={tool.name}
            url={tool.url}
            iconUrl={tool.icon_url}
            kind="app"
          />
          <div className={styles.identity}>
            <h2>
              <a href={tool.url} target="_blank" rel="noreferrer">{tool.name}</a>
            </h2>
            <p>{tool.description}</p>
            {sourceType && (() => {
              const sourceUrl = tool.discovery_sources.find((source) => source.type === sourceType)?.url;
              return sourceUrl ? (
                <a className={styles.sourceLink} href={sourceUrl} target="_blank" rel="noreferrer">
                  {isGithubUrl(sourceUrl) ? <GithubIcon size={12} /> : null}{" "}
                  {SOURCE_ACTION_LABELS[sourceType]}
                  {isGithubUrl(sourceUrl) ? null : " ↗"}
                </a>
              ) : null;
            })()}
          </div>
          <div className={styles.save}>
            <WatchlistToggleButton tool={tool} />
          </div>
        </li>
      ))}
    </ul>
  );
}

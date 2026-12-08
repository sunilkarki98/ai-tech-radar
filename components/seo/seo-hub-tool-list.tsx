import Link from "next/link";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { WatchlistToggleButton } from "@/components/tools/watchlist-toggle-button";
import { getDiscoveredToolSlugMap, getProjectSlug } from "@/lib/project-slug";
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
  allTools,
  sourceType,
}: {
  tools: DiscoveredTool[];
  allTools: DiscoveredTool[];
  sourceType?: ToolDiscoverySourceType;
}) {
  const toolSlugs = getDiscoveredToolSlugMap(allTools);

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
              <Link href={`/tools/discovered/${toolSlugs.get(tool.url) ?? getProjectSlug(tool.name)}`}>{tool.name}</Link>
            </h2>
            <p>{tool.description}</p>
            {sourceType && (() => {
              const sourceUrl = tool.discovery_sources.find((source) => source.type === sourceType)?.url;
              return sourceUrl ? (
                <a className={styles.sourceLink} href={sourceUrl} target="_blank" rel="noreferrer">
                  {SOURCE_ACTION_LABELS[sourceType]} ↗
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

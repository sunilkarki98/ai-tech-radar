"use client";

import {
  Activity,
  ArrowBigUp,
  ArrowDownToLine,
  Heart,
  Star,
} from "lucide-react";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import { CatalogRow, catalogRowStyles, type CatalogRowTag } from "@/components/ui/catalog-row";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { normalizeWatchlistUrl } from "@/lib/personal-radar-updates";
import type { DiscoveredTool, RadarItem, SavedModel } from "@/types/radar";
import styles from "./home-briefing.module.css";

export interface HomeSpotlight {
  kind: "app" | "repository" | "generic";
  title: string;
  description: string;
  url: string;
  profileSlug?: string;
  iconUrl?: string;
  category?: string;
  language?: string;
  sourceTypes?: string[];
  tags: CatalogRowTag[];
  metric?: {
    kind: "stars" | "likes" | "points" | "tokens" | "downloads";
    value: string;
    title: string;
  };
  saveTarget?:
    | { kind: "repo"; item: RadarItem }
    | { kind: "app"; tool: DiscoveredTool }
    | { kind: "model"; model: SavedModel };
}

export function HomeMoversList({ spotlights }: { spotlights: HomeSpotlight[] }) {
  const {
    profile,
    isReady,
    toggleSaved,
    toggleSavedTool,
    toggleSavedModel,
  } = usePersonalRadar();

  return (
    <div className={styles.moversScroll} role="region" aria-label="Scrollable top movers list">
      <ul className={catalogRowStyles.list}>
        {spotlights.map((item) => {
          const metricIcon = item.metric?.kind === "stars"
            ? <Star size={12} fill="currentColor" aria-hidden="true" />
            : item.metric?.kind === "likes"
              ? <Heart size={12} fill="currentColor" aria-hidden="true" />
              : item.metric?.kind === "points"
                ? <ArrowBigUp size={13} fill="currentColor" aria-hidden="true" />
                : item.metric?.kind === "downloads"
                  ? <ArrowDownToLine size={12} aria-hidden="true" />
                  : <Activity size={12} aria-hidden="true" />;

          const inlineTags: CatalogRowTag[] = [...item.tags];
          if (item.metric) {
            const metricLabel = item.metric.kind === "tokens"
              ? `${item.metric.value} tokens`
              : item.metric.kind === "points"
                ? `${item.metric.value} pts`
                : item.metric.value;
            const accentIndex = inlineTags.findIndex((tag) => tag.accent);
            const metricTag: CatalogRowTag = {
              icon: metricIcon,
              label: metricLabel,
            };
            if (accentIndex >= 0) {
              inlineTags.splice(accentIndex, 0, metricTag);
            } else {
              inlineTags.push(metricTag);
            }
          }

          const isSaved = (() => {
            if (!item.saveTarget) return false;
            if (item.saveTarget.kind === "repo") {
              const norm = normalizeWatchlistUrl(item.saveTarget.item.url);
              return profile.savedItems.some((s) => normalizeWatchlistUrl(s.url) === norm);
            }
            if (item.saveTarget.kind === "app") {
              const norm = normalizeWatchlistUrl(item.saveTarget.tool.url);
              return profile.savedTools.some((s) => normalizeWatchlistUrl(s.url) === norm);
            }
            const norm = normalizeWatchlistUrl(item.saveTarget.model.url);
            return profile.savedModels.some((s) => normalizeWatchlistUrl(s.url) === norm);
          })();

          const bookmarkAction = item.saveTarget ? (
            <WatchlistBookmarkButton
              variant="default"
              itemName={item.title}
              itemType={
                item.saveTarget.kind === "repo"
                  ? "repository"
                  : item.saveTarget.kind === "app"
                    ? "app"
                    : "model"
              }
              isSaved={isSaved}
              isReady={isReady}
              onToggle={() => {
                if (!item.saveTarget) return;
                if (item.saveTarget.kind === "repo") toggleSaved(item.saveTarget.item);
                else if (item.saveTarget.kind === "app") toggleSavedTool(item.saveTarget.tool);
                else toggleSavedModel(item.saveTarget.model);
              }}
            />
          ) : null;

          return (
            <CatalogRow
              key={`${item.kind}:${item.url}`}
              headingLevel={3}
              icon={(
                <ProjectIdentityIcon
                  size={48}
                  name={item.title}
                  url={item.url}
                  iconUrl={item.iconUrl}
                  kind={item.kind}
                  category={item.category}
                  language={item.language}
                  sourceTypes={item.sourceTypes}
                />
              )}
              title={item.title}
              href={item.profileSlug ? `/tools/${item.profileSlug}` : item.url}
              external={!item.profileSlug}
              description={item.description}
              tags={inlineTags}
              actionSlot={bookmarkAction}
            />
          );
        })}
      </ul>
    </div>
  );
}

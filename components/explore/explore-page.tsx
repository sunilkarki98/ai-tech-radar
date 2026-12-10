"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Activity, ArrowDownToLine, ArrowUpRight, Check, Code2, GitCompareArrows, Heart, Search, SlidersHorizontal, Sparkles, Star } from "lucide-react";
import { CompareTray } from "@/components/dashboard/compare-tray";
import { MAX_COMPARE_ITEMS } from "@/components/dashboard/dashboard-constants";
import { InterestEditor } from "@/components/dashboard/interest-editor";
import { ProjectComparison } from "@/components/compare/project-comparison";
import { SiteHeader } from "@/components/layout/site-header";
import { CatalogRow, catalogRowStyles, type CatalogRowTag, type CatalogRowTile } from "@/components/ui/catalog-row";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { RADAR_INTERESTS, ROLE_DEFAULT_INTERESTS, matchesRadarInterests, matchesToolInterests, type RadarInterestId } from "@/lib/radar-interests";
import { formatCompactCount, formatDisplayDate, formatShortDate } from "@/lib/format";
import { getEligibleToolCategories, getEligibleToolSources } from "@/lib/seo-hubs";
import { matchesExploreSearch } from "@/lib/explore-search";
import {
  matchesHeroRadarAudience,
  matchesHeroToolAudience,
  type HeroAudienceFilter,
} from "@/lib/radar-categories";
import { canonicalGithubUrl } from "@/lib/trends";
import type {
  DiscoveredTool,
  ModelTrendRecord,
  OpenRouterTrendsReport,
  OpenRouterUsageRow,
  RadarItem,
  RadarReport,
  ToolDiscoveryReport,
} from "@/types/radar";
import { getRouteSearchParam, type RouteSearchParams } from "@/lib/route-search-params";
import styles from "./explore-page.module.css";

type ExploreType = "all" | "apps" | "repos" | "models";
type ExploreView = "discover" | "for-you" | "new";

const EXPLORE_VIEWS: { id: ExploreView; label: string }[] = [
  { id: "discover", label: "Discover" },
  { id: "for-you", label: "For you" },
  { id: "new", label: "New" },
];

interface ExploreEntry {
  id: string;
  title: string;
  description: string;
  kinds: Exclude<ExploreType, "all">[];
  category: string;
  sourceHref: string;
  repoSourceHref?: string;
  updatedAt: string;
  stars?: number;
  likes?: number;
  points?: number;
  downloads?: number;
  tokens?: string;
  growthPercent?: number;
  tags?: string[];
  modelSource?: "openrouter" | "huggingface";
  tool?: DiscoveredTool;
  radarItem?: RadarItem;
}

const EXPLORE_TYPES: { id: ExploreType; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "apps", label: "Apps" },
  { id: "repos", label: "Repos" },
  { id: "models", label: "Models" },
];

const EXPLORE_AUDIENCES: { id: HeroAudienceFilter; label: string }[] = [
  { id: "all", label: "All audiences" },
  { id: "developers", label: "Developers" },
  { id: "marketers", label: "Marketing" },
  { id: "founders", label: "Founders" },
  { id: "creators", label: "Creators" },
  { id: "researchers", label: "Researchers" },
  { id: "designers", label: "Designers" },
  { id: "hackers", label: "Hackers" },
];

function isExploreAudience(value: string | null): value is HeroAudienceFilter {
  return value !== null && EXPLORE_AUDIENCES.some((entry) => entry.id === value);
}

function isExploreView(value: string | null): value is ExploreView {
  return value !== null && EXPLORE_VIEWS.some((entry) => entry.id === value);
}

function modelMatchesAudience(entry: ExploreEntry, audience: HeroAudienceFilter): boolean {
  if (audience === "developers" || audience === "researchers") return true;
  if (audience === "founders") return entry.modelSource === "openrouter" || /text-generation|multimodal|reasoning|chat/i.test(`${entry.category} ${(entry.tags ?? []).join(" ")}`);
  if (audience === "creators" || audience === "designers") {
    return /\b(image|video|audio|speech|3d|text-to-image|text-to-video|text-to-speech|multimodal|vision)\b/i.test(
      `${entry.category} ${entry.description} ${(entry.tags ?? []).join(" ")}`,
    );
  }
  if (audience === "hackers") {
    return /\b(security|guard|shield|safety|red-team)\b/i.test(
      `${entry.title} ${entry.description} ${(entry.tags ?? []).join(" ")}`,
    );
  }
  return false;
}

function entryMatchesAudience(entry: ExploreEntry, audience: HeroAudienceFilter) {
  if (audience === "all") return true;
  if (entry.kinds.includes("models")) {
    return modelMatchesAudience(entry, audience);
  }
  return Boolean(
    (entry.tool && matchesHeroToolAudience(entry.tool, audience)) ||
    (entry.radarItem && matchesHeroRadarAudience(entry.radarItem, audience)),
  );
}

function matchesModelInterests(entry: ExploreEntry, interests: RadarInterestId[]): boolean {
  if (interests.length === 0) return true;
  const searchable = [
    entry.title,
    entry.description,
    entry.category,
    entry.modelSource === "huggingface" ? "hugging face model llm" : "openrouter model llm",
    ...(entry.tags ?? []),
  ]
    .join(" ")
    .toLowerCase();
  return RADAR_INTERESTS
    .filter((interest) => interests.includes(interest.id))
    .some((interest) => interest.keywords.some((keyword) => searchable.includes(keyword)));
}

function formatCompactTokens(value: string): string {
  try {
    return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(BigInt(value));
  } catch {
    return value;
  }
}

function openRouterModelEntry(row: OpenRouterUsageRow, updatedAt: string): ExploreEntry {
  const provider = row.id.includes("/") ? row.id.split("/")[0] : "openrouter";
  return {
    id: `model:or:${row.id}`,
    title: row.name,
    description: `API model by ${provider} routed on OpenRouter.`,
    kinds: ["models"],
    category: "OpenRouter model",
    sourceHref: row.url,
    updatedAt,
    tokens: row.total_tokens,
    growthPercent: row.growth_percent,
    tags: ["openrouter", "llm", "api", provider],
    modelSource: "openrouter",
  };
}

function hfModelEntry(model: ModelTrendRecord): ExploreEntry {
  const taskLabel = model.pipeline_tag ? model.pipeline_tag.replace(/[-_]+/g, " ") : "Open model";
  const downloadsLabel = typeof model.downloads_30d === "number"
    ? `${formatCompactCount(model.downloads_30d) ?? model.downloads_30d} downloads in the last 30 days.`
    : "Model tracked on Hugging Face.";
  return {
    id: `model:hf:${model.url}`,
    title: model.name,
    description: model.description || `${taskLabel} model on Hugging Face · ${downloadsLabel}`,
    kinds: ["models"],
    category: taskLabel,
    sourceHref: model.url,
    updatedAt: model.latest_observed,
    downloads: model.downloads_30d ?? undefined,
    likes: model.likes ?? undefined,
    tags: model.tags,
    modelSource: "huggingface",
  };
}

function isPaper(item: RadarItem) {
  return item.url.includes("huggingface.co/papers/") || item.category.toLowerCase().includes("paper");
}

function compactUrl(value: string) {
  try {
    const url = new URL(value);
    return `${url.hostname.replace(/^www\./, "")}${url.pathname.replace(/\/$/, "")}`;
  } catch {
    return value;
  }
}

function appEntry(tool: DiscoveredTool): ExploreEntry {
  const sourceRepo = tool.source_urls?.find((url) => canonicalGithubUrl(url)) ?? undefined;
  const updatedAt = tool.signals?.updated_at ?? tool.published_at ?? tool.repository_created_at ?? "";
  return {
    id: `app:${tool.url}`,
    title: tool.name,
    description: tool.description,
    kinds: ["apps"],
    category: tool.categories[0] ?? "AI app",
    sourceHref: tool.url,
    ...(sourceRepo ? { repoSourceHref: sourceRepo } : {}),
    updatedAt,
    stars: tool.signals?.stars,
    likes: tool.signals?.likes,
    points: tool.signals?.points,
    tool,
  };
}

function projectEntry(item: RadarItem): ExploreEntry {
  return {
    id: `repo:${item.url}`,
    title: item.title,
    description: item.description || item.readme_summary || "Open the original source for details.",
    kinds: ["repos"],
    category: item.category,
    sourceHref: item.url,
    updatedAt: item.pushed_at ?? item.latest_release_published_at ?? item.updated ?? "",
    stars: item.stars,
    likes: item.likes,
    points: item.points,
    radarItem: item,
  };
}

function parseIsoMs(value?: string | null): number {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

function mergeExploreEntries(
  tools: DiscoveredTool[],
  items: RadarItem[],
  modelTrends: ModelTrendRecord[] = [],
  openRouterTrends?: OpenRouterTrendsReport | null,
): ExploreEntry[] {
  const entries = new Map<string, ExploreEntry>();
  const appsByGithubRepo = new Map<string, ExploreEntry[]>();

  for (const tool of tools) {
    const entry = appEntry(tool);
    entries.set(compactUrl(tool.url), entry);
    const githubIdentity = tool.source_urls?.map(canonicalGithubUrl).find(Boolean);
    if (githubIdentity) {
      const existing = appsByGithubRepo.get(githubIdentity) ?? [];
      existing.push(entry);
      appsByGithubRepo.set(githubIdentity, existing);
    }
  }

  for (const item of items) {
    if (isPaper(item) || !canonicalGithubUrl(item.url)) continue;
    const entry = projectEntry(item);
    const identity = canonicalGithubUrl(item.url)!;
    const matchingApps = appsByGithubRepo.get(identity);
    if (matchingApps && matchingApps.length > 0) {
      for (const existing of matchingApps) {
        existing.kinds = ["apps", "repos"];
        existing.repoSourceHref = entry.sourceHref;
        existing.radarItem = item;
        existing.stars ??= entry.stars;
        existing.updatedAt = [existing.updatedAt, entry.updatedAt]
          .filter(Boolean)
          .sort((a, b) => parseIsoMs(b) - parseIsoMs(a))[0] ?? "";
      }
      continue;
    }
    entries.set(identity, entry);
  }

  const seenOpenRouterIds = new Set<string>();
  for (const period of ["day", "week", "month"] as const) {
    const periodData = openRouterTrends?.models?.[period];
    if (!periodData?.rows?.length) continue;
    const updatedAt = periodData.as_of ?? periodData.end_date ?? openRouterTrends?.as_of ?? openRouterTrends?.generated_at ?? "";
    for (const row of periodData.rows) {
      if (!row?.id || seenOpenRouterIds.has(row.id)) continue;
      seenOpenRouterIds.add(row.id);
      const entry = openRouterModelEntry(row, updatedAt);
      entries.set(entry.id, entry);
    }
  }

  for (const model of modelTrends) {
    if (!model?.url || !model?.name) continue;
    const entry = hfModelEntry(model);
    if (!entries.has(entry.id)) {
      entries.set(entry.id, entry);
    }
  }

  return [...entries.values()].sort((a, b) => {
    const timeDiff = parseIsoMs(b.updatedAt) - parseIsoMs(a.updatedAt);
    if (timeDiff !== 0) return timeDiff;
    if (a.kinds.includes("models") && b.kinds.includes("models")) {
      return (b.downloads ?? b.growthPercent ?? 0) - (a.downloads ?? a.growthPercent ?? 0);
    }
    return 0;
  });
}

export function ExplorePageView({
  radarReport,
  toolsReport,
  initialSearchParams = {},
}: {
  radarReport: RadarReport | null;
  toolsReport: ToolDiscoveryReport | null;
  initialSearchParams?: RouteSearchParams;
}) {
  const searchParams = initialSearchParams;
  const [type, setType] = useState<ExploreType>(() => {
    const initial = getRouteSearchParam(searchParams, "type");
    return EXPLORE_TYPES.some((entry) => entry.id === initial) ? (initial as ExploreType) : "all";
  });
  const [audience, setAudience] = useState<HeroAudienceFilter>(() => {
    const initial = getRouteSearchParam(searchParams, "audience");
    return isExploreAudience(initial) ? initial : "all";
  });
  const [view, setView] = useState<ExploreView>(() => {
    const initial = getRouteSearchParam(searchParams, "view");
    return isExploreView(initial) ? initial : "discover";
  });
  const [query, setQuery] = useState(() => getRouteSearchParam(searchParams, "q") ?? "");
  const [visibleCount, setVisibleCount] = useState(24);
  const [isInterestEditorOpen, setIsInterestEditorOpen] = useState(false);
  const [interestDraft, setInterestDraft] = useState<RadarInterestId[]>([]);
  const [compareUrls, setCompareUrls] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [compareStatus, setCompareStatus] = useState("");
  const urlHydratedRef = useRef(false);
  const {
    profile,
    isReady,
    toggleSaved,
    toggleSavedTool,
    saveInterests,
    markNewItemsReviewed,
  } = usePersonalRadar(
    radarReport?.items ?? [],
    toolsReport?.items ?? [],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlType = params.get("type");
    const urlAudience = params.get("audience");
    const urlView = params.get("view");
    const urlQuery = params.get("q");
    const timer = window.setTimeout(() => {
      if (urlType && EXPLORE_TYPES.some((entry) => entry.id === urlType)) setType(urlType as ExploreType);
      if (isExploreAudience(urlAudience)) setAudience(urlAudience);
      if (isExploreView(urlView)) setView(urlView);
      if (urlQuery) setQuery(urlQuery);
      urlHydratedRef.current = true;
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!urlHydratedRef.current) return;
    const next = new URLSearchParams();
    if (type !== "all") next.set("type", type);
    if (view !== "discover") next.set("view", view);
    if (audience !== "all") next.set("audience", audience);
    if (query.trim()) next.set("q", query.trim());
    const search = next.toString();
    window.history.replaceState(null, "", search ? `/explore?${search}` : "/explore");
  }, [audience, query, type, view]);

  const allEntries = useMemo(
    () =>
      mergeExploreEntries(
        toolsReport?.items ?? [],
        radarReport?.items ?? [],
        radarReport?.trends?.model_trends?.models ?? [],
        radarReport?.trends?.openrouter_trends,
      ),
    [radarReport, toolsReport],
  );
  const effectiveInterests = useMemo<RadarInterestId[]>(() => {
    if (profile.preferencesSet) return profile.interests;
    if (audience === "hackers") return ["ai-security"];
    return ROLE_DEFAULT_INTERESTS[audience];
  }, [audience, profile.interests, profile.preferencesSet]);
  const forYouEntries = useMemo(
    () => effectiveInterests.length === 0
      ? []
      : allEntries.filter((entry) => Boolean(
          (entry.tool && matchesToolInterests(entry.tool, effectiveInterests)) ||
          (entry.radarItem && matchesRadarInterests(entry.radarItem, effectiveInterests)) ||
          (entry.kinds.includes("models") && matchesModelInterests(entry, effectiveInterests)),
        )),
    [allEntries, effectiveInterests],
  );
  const newEntries = useMemo(() => {
    const newItemUrls = new Set(profile.newItems.map((item) => item.url));
    const newToolUrls = new Set(profile.newTools.map((tool) => tool.url));
    return allEntries.filter((entry) =>
      Boolean(
        (entry.radarItem && newItemUrls.has(entry.radarItem.url)) ||
        (entry.tool && newToolUrls.has(entry.tool.url)),
      ),
    );
  }, [allEntries, profile.newItems, profile.newTools]);
  const viewEntries = view === "for-you"
    ? forYouEntries
    : view === "new"
      ? newEntries
      : allEntries;
  const audienceCounts = useMemo(
    () => new Map(EXPLORE_AUDIENCES.map((entry) => [
      entry.id,
      entry.id === "all" ? viewEntries.length : viewEntries.filter((item) => entryMatchesAudience(item, entry.id)).length,
    ])),
    [viewEntries],
  );
  const compareItems = useMemo(() => {
    const itemsByUrl = new Map(
      allEntries.flatMap((entry) => entry.radarItem ? [[entry.radarItem.url, entry.radarItem] as const] : []),
    );
    return compareUrls
      .map((url) => itemsByUrl.get(url))
      .filter((item): item is RadarItem => Boolean(item));
  }, [allEntries, compareUrls]);
  const categoryHubs = useMemo(
    () => getEligibleToolCategories(toolsReport?.items ?? []),
    [toolsReport],
  );
  const sourceHubs = useMemo(
    () => getEligibleToolSources(toolsReport?.items ?? []),
    [toolsReport],
  );

  const filteredEntries = useMemo(() => {
    const term = query.trim().toLowerCase();
    return viewEntries.filter((entry) => {
      if (type !== "all" && !entry.kinds.includes(type)) return false;
      if (!entryMatchesAudience(entry, audience)) return false;
      return matchesExploreSearch(entry, term);
    });
  }, [audience, query, type, viewEntries]);

  const hasActiveFilters = type !== "all" || audience !== "all" || Boolean(query.trim());

  const repoCollectionDate = formatDisplayDate(radarReport?.collected_at);
  const appCollectionDate = formatDisplayDate(toolsReport?.generated_at);
  const feedsUnavailable = !radarReport && !toolsReport;
  const unavailableSources = [
    ...(radarReport ? radarReport.sources_unavailable : ["Repositories and papers"]),
    ...(toolsReport ? toolsReport.sources_unavailable : ["Apps and demos"]),
  ];
  const sourceStatus = unavailableSources.length > 0
    ? `${unavailableSources.length} source${unavailableSources.length === 1 ? "" : "s"} unavailable`
    : "No reported source failures";

  function changeView(nextView: ExploreView) {
    setView(nextView);
    setVisibleCount(24);
    setIsInterestEditorOpen(false);
  }

  function toggleCompared(item: RadarItem) {
    const title = item.title;
    setCompareUrls((current) => {
      if (current.includes(item.url)) {
        const next = current.filter((url) => url !== item.url);
        if (next.length < 2) setIsCompareOpen(false);
        setCompareStatus(`Removed ${title} from comparison.`);
        return next;
      }
      if (current.length >= MAX_COMPARE_ITEMS) {
        setCompareStatus(`You can compare up to ${MAX_COMPARE_ITEMS} projects.`);
        return current;
      }
      setCompareStatus(`Added ${title} to comparison (${current.length + 1} selected).`);
      return [...current, item.url];
    });
  }

  function removeCompared(url: string) {
    setCompareUrls((current) => {
      const next = current.filter((entry) => entry !== url);
      if (next.length < 2) setIsCompareOpen(false);
      return next;
    });
  }

  function clearComparison() {
    setCompareUrls([]);
    setIsCompareOpen(false);
    setCompareStatus("Cleared project comparison.");
  }

  function openComparison() {
    if (compareItems.length >= 2) setIsCompareOpen(true);
  }

  return (
    <main className={`dashboard-shell ${styles.shell}`} id="main-content">
      <SiteHeader variant="dashboard" activePage="explore" />
      <div className={styles.main}>
        <header className={styles.header}>
          <div>
            <span className={styles.kicker}><Sparkles size={15} aria-hidden="true" /> AI discovery</span>
            <h1>Explore apps, repos, and AI models.</h1>
            <p>
              Search runnable apps, open-source repositories, and AI models. Looking for research papers?{" "}
              <Link href="/news">Read the Briefing</Link>.
            </p>
          </div>
          <div className={styles.feedStatus} aria-label="Collection freshness and source status">
            <span>Repositories &amp; models <strong>{repoCollectionDate ?? "unavailable"}</strong></span>
            <span>Apps &amp; demos <strong>{appCollectionDate ?? "unavailable"}</strong></span>
            <span className={unavailableSources.length > 0 ? styles.feedWarning : undefined} title={unavailableSources.length > 0 ? unavailableSources.join(", ") : undefined}>
              {sourceStatus}
            </span>
          </div>
        </header>

        <section className={styles.viewBar} aria-label="Personal discovery views">
          <div className={styles.viewFilters} role="group" aria-label="Choose discovery view">
            {EXPLORE_VIEWS.map((entry) => {
              const count = entry.id === "discover"
                ? allEntries.length
                : entry.id === "for-you"
                  ? forYouEntries.length
                  : newEntries.length;
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={view === entry.id}
                  disabled={entry.id !== "discover" && !isReady}
                  className={view === entry.id ? styles.activeFilter : undefined}
                  onClick={() => changeView(entry.id)}
                >
                  {entry.label}<span>{isReady || entry.id === "discover" ? count : "—"}</span>
                </button>
              );
            })}
          </div>
          {view !== "new" && (
            <button
              type="button"
              className={styles.personalizeButton}
              disabled={!isReady}
              aria-expanded={isInterestEditorOpen}
              onClick={() => {
                setInterestDraft(profile.preferencesSet ? profile.interests : effectiveInterests);
                setIsInterestEditorOpen((open) => !open);
              }}
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              {profile.preferencesSet ? `Edit topics (${profile.interests.length})` : "Choose topics"}
            </button>
          )}
        </section>

        {view === "for-you" && (
          <p className={styles.viewNote}>
            Matches topic keywords against project descriptions, categories, and tags. Choose topics to personalize the list; this is not a quality rating.
          </p>
        )}

        {view === "new" && (
          <div className={styles.newItemsNote}>
            <span>New items were added after this browser first saved a catalog baseline. They stay here until reviewed.</span>
            {(profile.newItems.length > 0 || profile.newTools.length > 0) && (
              <button type="button" onClick={() => markNewItemsReviewed()}>
                Mark all reviewed <Check size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {isReady && isInterestEditorOpen && (
          <InterestEditor
            interestDraft={interestDraft}
            onToggleInterest={(id) => setInterestDraft((current) =>
              current.includes(id) ? current.filter((interest) => interest !== id) : [...current, id],
            )}
            onCancel={() => {
              setInterestDraft(profile.interests);
              setIsInterestEditorOpen(false);
            }}
            onReset={() => {
              saveInterests([]);
              setInterestDraft([]);
              setIsInterestEditorOpen(false);
              changeView("discover");
            }}
            onSave={() => {
              saveInterests(interestDraft);
              setIsInterestEditorOpen(false);
              changeView("for-you");
            }}
          />
        )}

        <div className="sr-only" aria-live="polite">{compareStatus}</div>
        {isCompareOpen && compareItems.length >= 2 && (
          <div>
            <ProjectComparison
              items={compareItems}
              scoreMax={radarReport?.score_max ?? 65}
              trends={radarReport?.trends}
              onRemove={removeCompared}
              onClear={clearComparison}
              onClose={() => setIsCompareOpen(false)}
            />
          </div>
        )}

        <section className={styles.explorer} aria-label="Search and filter discoveries">
          <div className={styles.toolbar}>
            <div className={styles.searchTypeRow}>
              <label className={styles.search}>
                <Search size={17} aria-hidden="true" />
                <span className="sr-only">Search apps, projects, and papers</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setVisibleCount(24);
                  }}
                  placeholder="Search by name or topic…"
                />
              </label>
              <div className={styles.typeFilters} role="group" aria-label="Filter by content type">
                {EXPLORE_TYPES.map((entry) => {
                  const count = entry.id === "all"
                    ? viewEntries.length
                    : viewEntries.filter((item) => item.kinds.includes(entry.id as Exclude<ExploreType, "all">)).length;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      aria-pressed={type === entry.id}
                      className={type === entry.id ? styles.activeFilter : undefined}
                      onClick={() => {
                        setType(entry.id);
                        setVisibleCount(24);
                      }}
                    >
                      {entry.label}<span>{count}</span>
                    </button>
                  );
                })}
              </div>
              <label className={styles.audienceSelectWrap}>
                <span className={styles.audienceLabel}>Audience</span>
                <select
                  aria-label="Filter by audience"
                  value={audience}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (isExploreAudience(next)) {
                      setAudience(next);
                      setVisibleCount(24);
                    }
                  }}
                >
                  {EXPLORE_AUDIENCES.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.id === "all" ? "All" : entry.label} ({audienceCounts.get(entry.id) ?? 0})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className={styles.resultsHeader} aria-live="polite">
            <strong>{filteredEntries.length} {filteredEntries.length === 1 ? "result" : "results"}</strong>
            {hasActiveFilters && (
              <button
                type="button"
                className={styles.resetFiltersButton}
                onClick={() => {
                  setType("all");
                  setAudience("all");
                  setQuery("");
                  setVisibleCount(24);
                }}
              >
                Clear filters
              </button>
            )}
          </div>

          {filteredEntries.length > 0 ? (
            <>
              <ul className={catalogRowStyles.list}>
                {filteredEntries.slice(0, visibleCount).map((entry) => {
                  const kindLabel = entry.kinds.includes("apps") && entry.kinds.includes("repos")
                    ? "App · Open source"
                    : entry.kinds[0] === "apps"
                      ? "App"
                      : entry.kinds[0] === "repos"
                        ? "Repository"
                        : "Model";
                  const dateLabel = formatShortDate(entry.updatedAt);
                  const tags: CatalogRowTag[] = [
                    { label: kindLabel },
                    { label: entry.category },
                    ...(dateLabel ? [{ label: dateLabel }] : []),
                  ];
                  if (entry.radarItem?.agent_type === "mcp") {
                    tags.push({ label: "MCP", accent: true });
                  } else if (typeof entry.growthPercent === "number" && Number.isFinite(entry.growthPercent)) {
                    tags.push({
                      label: `+${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(entry.growthPercent)}%`,
                      accent: true,
                    });
                  }

                  const tiles: CatalogRowTile[] = [];
                  if (typeof entry.stars === "number") {
                    tiles.push({
                      key: "stars",
                      icon: <Star size={14} fill="currentColor" aria-hidden="true" />,
                      label: formatCompactCount(entry.stars) ?? String(entry.stars),
                      title: `${entry.stars.toLocaleString()} GitHub stars`,
                    });
                  } else if (typeof entry.likes === "number") {
                    tiles.push({
                      key: "likes",
                      icon: <Heart size={14} fill="currentColor" aria-hidden="true" />,
                      label: formatCompactCount(entry.likes) ?? String(entry.likes),
                      title: `${entry.likes.toLocaleString()} Hugging Face likes`,
                    });
                  } else if (typeof entry.tokens === "string") {
                    const formattedTokens = formatCompactTokens(entry.tokens);
                    tiles.push({
                      key: "tokens",
                      icon: <Activity size={14} aria-hidden="true" />,
                      label: formattedTokens,
                      title: `${formattedTokens} tokens routed on OpenRouter`,
                      tone: "accent",
                    });
                  } else if (typeof entry.downloads === "number") {
                    tiles.push({
                      key: "downloads",
                      icon: <ArrowDownToLine size={14} aria-hidden="true" />,
                      label: formatCompactCount(entry.downloads) ?? String(entry.downloads),
                      title: `${entry.downloads.toLocaleString()} downloads (30d)`,
                    });
                  } else {
                    tiles.push({
                      key: "open",
                      icon: <ArrowUpRight size={14} aria-hidden="true" />,
                      label: "Open",
                      href: entry.sourceHref,
                      external: true,
                      ariaLabel: `Open ${entry.title}`,
                    });
                  }

                  if (entry.kinds.includes("repos") && entry.repoSourceHref) {
                    tiles.push({
                      key: "code",
                      icon: <Code2 size={14} aria-hidden="true" />,
                      label: "Code",
                      href: entry.repoSourceHref,
                      external: true,
                      ariaLabel: `View source code for ${entry.title}`,
                      title: "View source repository",
                    });
                  }

                  if (entry.kinds.includes("repos") && entry.radarItem) {
                    const isCompared = compareUrls.includes(entry.radarItem.url);
                    tiles.push({
                      key: "compare",
                      icon: <GitCompareArrows size={14} aria-hidden="true" />,
                      label: isCompared ? "Added" : "Compare",
                      active: isCompared,
                      disabled: compareUrls.length >= MAX_COMPARE_ITEMS && !isCompared,
                      onClick: () => toggleCompared(entry.radarItem!),
                      ariaLabel: isCompared
                        ? `Remove ${entry.title} from comparison`
                        : `Compare ${entry.title}`,
                      ariaPressed: isCompared,
                      title: isCompared ? "Remove from comparison" : "Add to comparison",
                    });
                  }

                  const icon = entry.kinds.includes("apps") && (entry.tool?.icon_url || !entry.kinds.includes("repos")) ? (
                    <ProjectIdentityIcon
                      size={48}
                      name={entry.title}
                      url={entry.sourceHref}
                      iconUrl={entry.tool?.icon_url}
                      kind="app"
                    />
                  ) : entry.kinds.includes("repos") ? (
                    <ProjectIdentityIcon
                      size={48}
                      name={entry.title}
                      url={entry.repoSourceHref ?? entry.sourceHref}
                      kind="repository"
                      category={entry.radarItem?.category ?? entry.category}
                      language={entry.radarItem?.language}
                      sdk={entry.radarItem?.sdk}
                      agentEcosystem={entry.radarItem?.agent_ecosystem}
                      agentType={entry.radarItem?.agent_type}
                    />
                  ) : entry.kinds.includes("models") ? (
                    <ProjectIdentityIcon
                      size={48}
                      name={entry.title}
                      kind="generic"
                      category={entry.modelSource === "huggingface" ? "Hugging Face model" : entry.category}
                      sourceTypes={entry.modelSource === "huggingface" ? ["huggingface"] : undefined}
                    />
                  ) : (
                    <ProjectIdentityIcon
                      size={48}
                      name={entry.title}
                      kind="generic"
                      category={entry.category}
                    />
                  );

                  const bookmarkAction = entry.tool && entry.kinds.includes("repos") && entry.radarItem ? (() => {
                    const toolSaved = profile.savedTools.some((saved) => saved.url === entry.tool?.url);
                    const repoSaved = profile.savedItems.some((saved) => saved.url === entry.radarItem?.url);
                    const mergedSaved = toolSaved || repoSaved;
                    return (
                      <WatchlistBookmarkButton
                        variant="tile"
                        className={catalogRowStyles.tileButton}
                        itemName={entry.title}
                        isSaved={mergedSaved}
                        isReady={isReady}
                        onToggle={() => {
                          if (mergedSaved) {
                            if (toolSaved) toggleSavedTool(entry.tool!);
                            if (repoSaved) toggleSaved(entry.radarItem!);
                          } else {
                            toggleSavedTool(entry.tool!);
                            toggleSaved(entry.radarItem!);
                          }
                        }}
                      />
                    );
                  })() : entry.tool ? (
                    <WatchlistBookmarkButton
                      variant="tile"
                      className={catalogRowStyles.tileButton}
                      itemName={entry.title}
                      itemType="app"
                      isSaved={profile.savedTools.some((saved) => saved.url === entry.tool?.url)}
                      isReady={isReady}
                      onToggle={() => toggleSavedTool(entry.tool!)}
                    />
                  ) : entry.kinds.includes("repos") && entry.radarItem ? (
                    <WatchlistBookmarkButton
                      variant="tile"
                      className={catalogRowStyles.tileButton}
                      itemName={entry.title}
                      itemType="repository"
                      isSaved={profile.savedItems.some((saved) => saved.url === entry.radarItem?.url)}
                      isReady={isReady}
                      onToggle={() => toggleSaved(entry.radarItem!)}
                    />
                  ) : null;

                  return (
                    <CatalogRow
                      key={entry.id}
                      icon={icon}
                      title={entry.title}
                      href={entry.sourceHref}
                      external
                      headingLevel={2}
                      description={entry.description}
                      tags={tags}
                      tiles={tiles}
                      actionSlot={bookmarkAction}
                    />
                  );
                })}
              </ul>
              {filteredEntries.length > visibleCount && (
                <button className={styles.moreButton} type="button" onClick={() => setVisibleCount((count) => count + 24)}>
                  Show 24 more
                </button>
              )}
            </>
          ) : (
            <div className={styles.empty}>
                <Search size={22} aria-hidden="true" />
                <h2>
                  {feedsUnavailable
                    ? "The discovery feeds are unavailable"
                    : view === "new"
                      ? "No new discoveries yet"
                      : view === "for-you"
                        ? "No projects match these topics"
                        : "No results found"}
                </h2>
                <p>
                  {feedsUnavailable
                    ? "Try again later; the discovery feeds are temporarily unavailable."
                    : view === "new"
                      ? "New apps and repositories will appear here after a future collection."
                      : view === "for-you"
                        ? "Try other topics or clear your search and audience filters."
                        : "Try a different search, audience, or content type."}
                </p>
                {view === "for-you" && !feedsUnavailable && (
                  <button
                    className={styles.emptyAction}
                    type="button"
                    onClick={() => {
                      setInterestDraft(profile.interests);
                      setIsInterestEditorOpen(true);
                    }}
                  >
                    Change topics
                  </button>
                )}
                {view !== "discover" && !feedsUnavailable && (
                  <button className={styles.emptyAction} type="button" onClick={() => changeView("discover")}>
                    Browse all discoveries
                  </button>
                )}
            </div>
          )}
        </section>

        {(categoryHubs.length > 0 || sourceHubs.length > 0) && (
          <nav className={styles.hubDirectory} aria-label="Browse categories and discovery sources">
            {categoryHubs.length > 0 && (
              <div className={styles.hubLinks}>
                <span>Browse categories</span>
                {categoryHubs.map((category) => (
                  <Link key={category.slug} href={`/tools/category/${category.slug}`}>
                    {category.label}<span>{category.itemCount}</span>
                  </Link>
                ))}
              </div>
            )}
            {sourceHubs.length > 0 && (
              <div className={styles.hubLinks}>
                <span>Sources</span>
                <Link href="/sources">All sources</Link>
                {sourceHubs.map((source) => (
                  <Link key={source.slug} href={`/sources/${source.slug}`}>
                    {source.label}<span>{source.itemCount}</span>
                  </Link>
                ))}
              </div>
            )}
          </nav>
        )}

        {compareItems.length > 0 && !isCompareOpen && (
          <CompareTray
            items={compareItems}
            onRemove={removeCompared}
            onClear={clearComparison}
            onOpenComparison={openComparison}
          />
        )}

      </div>
    </main>
  );
}

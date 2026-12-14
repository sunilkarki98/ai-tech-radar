"use client";

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Bookmark,
  Check,
  Code2,
  Download,
  FolderPlus,
  GitCompareArrows,
  Heart,
  NotebookPen,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Upload,
  Workflow,
  X,
} from "lucide-react";
import { ProjectComparison } from "@/components/compare/project-comparison";
import { ToolkitEntryEditor, type ToolkitEntryDetails } from "@/components/dashboard/toolkit-entry-editor";
import { MAX_COMPARE_ITEMS } from "@/components/dashboard/dashboard-constants";
import { SiteHeader } from "@/components/layout/site-header";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import { CatalogRow, catalogRowStyles, type CatalogRowTag, type CatalogRowTile } from "@/components/ui/catalog-row";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { CURATED_WORKFLOWS, type CuratedWorkflow } from "@/data/workflows";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import {
  buildCatalogEntities,
  catalogEntityToSavedModel,
  formatCompactTokens,
  type CatalogEntity,
} from "@/lib/entities";
import { formatCompactCount, formatDisplayDate, formatShortDate, stripDecorativeEmoji } from "@/lib/format";
import { normalizeWatchlistUrl } from "@/lib/personal-radar-updates";
import { getProjectSlug } from "@/lib/project-slug";
import { parseWatchlistTarget } from "@/lib/watchlist-checker";
import type {
  DiscoveredTool,
  RadarItem,
  RadarReport,
  SavedDiscoveredTool,
  SavedModel,
  SavedRadarItem,
  SavedWorkflowEntry,
  ToolDiscoveryReport,
  ToolkitStatus,
  ToolkitStatusFilter,
  ToolkitTypeFilter,
} from "@/types/radar";
import styles from "./toolkit-workspace.module.css";

const WATCHLIST_CHECK_CHUNK_SIZE = 20;

const TOOLKIT_TABS: Array<{ id: ToolkitTypeFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "apps", label: "Apps" },
  { id: "repositories", label: "Repositories" },
  { id: "models", label: "Models" },
  { id: "workflows", label: "Workflows" },
];

const STATUS_FILTERS: Array<{ id: ToolkitStatusFilter; label: string }> = [
  { id: "all", label: "All statuses" },
  { id: "Considering", label: "Considering" },
  { id: "Testing", label: "Testing" },
  { id: "Using", label: "Using" },
  { id: "Integrated", label: "Integrated" },
];

const STARTER_ENTITY_SLUGS = ["n8n", "unslothai--unsloth", "heygen-com--hyperframes"];

type UnifiedToolkitEntry =
  | {
      kind: "apps";
      key: string;
      slug: string;
      title: string;
      description: string;
      category: string;
      status: ToolkitStatus;
      purpose?: string;
      integrationLocation?: string;
      addedAt: string;
      sourceHref: string;
      tool: SavedDiscoveredTool;
    }
  | {
      kind: "repositories";
      key: string;
      slug: string;
      title: string;
      description: string;
      category: string;
      status: ToolkitStatus;
      purpose?: string;
      integrationLocation?: string;
      addedAt: string;
      sourceHref: string;
      repoSourceHref?: string;
      stars?: number;
      item: SavedRadarItem;
    }
  | {
      kind: "models";
      key: string;
      slug: string;
      title: string;
      description: string;
      category: string;
      status: ToolkitStatus;
      purpose?: string;
      integrationLocation?: string;
      addedAt: string;
      sourceHref: string;
      model: SavedModel;
    }
  | {
      kind: "workflows";
      key: string;
      slug: string;
      title: string;
      description: string;
      category: string;
      status: ToolkitStatus;
      purpose?: string;
      integrationLocation?: string;
      addedAt: string;
      workflow: CuratedWorkflow;
      saved: SavedWorkflowEntry;
    };

function buildWorkflowMembershipKey(slug: string) {
  return `workflow:${slug}`;
}

export function ToolkitWorkspace({
  radarReport,
  toolsReport,
}: {
  radarReport: RadarReport | null;
  toolsReport: ToolDiscoveryReport | null;
}) {
  const [activeTab, setActiveTab] = useState<ToolkitTypeFilter>("all");
  const [statusFilter, setStatusFilter] = useState<ToolkitStatusFilter>("all");
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [isAddingCollection, setIsAddingCollection] = useState(false);
  const [collectionDraft, setCollectionDraft] = useState("");
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
  const [isAddingTarget, setIsAddingTarget] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [compareUrls, setCompareUrls] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const catalogEntities = useMemo(
    () =>
      buildCatalogEntities({
        tools: toolsReport?.items ?? [],
        items: radarReport?.items ?? [],
        modelTrends: radarReport?.trends?.model_trends?.models ?? [],
        openRouterTrends: radarReport?.trends?.openrouter_trends,
      }),
    [radarReport, toolsReport],
  );

  const catalogModels = useMemo(
    () =>
      catalogEntities
        .filter((entry) => entry.kinds.includes("models"))
        .map(catalogEntityToSavedModel)
        .filter((model): model is SavedModel => Boolean(model)),
    [catalogEntities],
  );

  const {
    profile,
    isReady,
    toggleSaved,
    toggleSavedTool,
    toggleSavedModel,
    toggleSavedWorkflow,
    updateSavedItemDetails,
    updateSavedToolDetails,
    updateModelDetails,
    updateWorkflowDetails,
    createCollection,
    deleteCollection,
    toggleCollectionMembership,
    applyLiveCheckResults,
    importWatchlistSnapshot,
    markSavedUpdateReviewed,
    markSavedUpdatesReviewed,
  } = usePersonalRadar(radarReport?.items ?? [], toolsReport?.items ?? [], catalogModels);

  const slugByUrl = useMemo(() => {
    const map = new Map<string, string>();
    for (const entity of catalogEntities) {
      map.set(normalizeWatchlistUrl(entity.sourceHref), entity.slug);
      if (entity.repoSourceHref) {
        map.set(normalizeWatchlistUrl(entity.repoSourceHref), entity.slug);
      }
      for (const sourceUrl of entity.tool?.source_urls ?? []) {
        map.set(normalizeWatchlistUrl(sourceUrl), entity.slug);
      }
    }
    return map;
  }, [catalogEntities]);

  const entityByUrl = useMemo(() => {
    const map = new Map<string, CatalogEntity>();
    for (const entity of catalogEntities) {
      map.set(normalizeWatchlistUrl(entity.sourceHref), entity);
    }
    return map;
  }, [catalogEntities]);

  const workflowBySlug = useMemo(
    () => new Map(CURATED_WORKFLOWS.map((workflow) => [workflow.slug, workflow])),
    [],
  );

  const allSavedEntries = useMemo<UnifiedToolkitEntry[]>(() => {
    const entries: UnifiedToolkitEntry[] = [];

    for (const tool of profile.savedTools) {
      const slug = slugByUrl.get(normalizeWatchlistUrl(tool.url)) ?? getProjectSlug(tool.name);
      entries.push({
        kind: "apps",
        key: normalizeWatchlistUrl(tool.url),
        slug,
        title: tool.name,
        description: tool.description,
        category: tool.categories[0] ?? "AI app",
        status: tool.status,
        purpose: tool.purpose,
        integrationLocation: tool.integrationLocation,
        addedAt: tool.addedAt,
        sourceHref: tool.url,
        tool,
      });
    }

    for (const item of profile.savedItems) {
      const cleanTitle = stripDecorativeEmoji(item.title) || item.title;
      const slug = slugByUrl.get(normalizeWatchlistUrl(item.url)) ?? getProjectSlug(cleanTitle);
      entries.push({
        kind: "repositories",
        key: normalizeWatchlistUrl(item.url),
        slug,
        title: cleanTitle,
        description: item.description || item.readme_summary || "Open-source repository saved to your toolkit.",
        category: item.category ?? "Open-source repo",
        status: item.status,
        purpose: item.purpose,
        integrationLocation: item.integrationLocation,
        addedAt: item.addedAt,
        sourceHref: item.url,
        repoSourceHref: item.url,
        stars: item.stars,
        item,
      });
    }

    for (const model of profile.savedModels) {
      const slug = slugByUrl.get(normalizeWatchlistUrl(model.url)) ?? getProjectSlug(model.name);
      entries.push({
        kind: "models",
        key: normalizeWatchlistUrl(model.url),
        slug,
        title: model.name,
        description: model.description || `Tracked ${model.type === "huggingface" ? "Hugging Face" : "OpenRouter"} AI model.`,
        category: model.type === "huggingface" ? "Hugging Face model" : "OpenRouter model",
        status: model.status,
        purpose: model.purpose,
        integrationLocation: model.integrationLocation,
        addedAt: model.addedAt,
        sourceHref: model.url,
        model,
      });
    }

    for (const savedWf of profile.savedWorkflows) {
      const workflow = workflowBySlug.get(savedWf.slug);
      if (!workflow) continue;
      entries.push({
        kind: "workflows",
        key: buildWorkflowMembershipKey(workflow.slug),
        slug: workflow.slug,
        title: workflow.title,
        description: workflow.summary,
        category: `${workflow.steps.length}-step workflow · ${workflow.costProfile}`,
        status: savedWf.status,
        purpose: savedWf.purpose,
        integrationLocation: savedWf.integrationLocation,
        addedAt: savedWf.addedAt,
        workflow,
        saved: savedWf,
      });
    }

    return entries.sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt));
  }, [profile.savedTools, profile.savedItems, profile.savedModels, profile.savedWorkflows, slugByUrl, workflowBySlug]);

  const tabCounts = useMemo<Record<ToolkitTypeFilter, number>>(
    () => ({
      all: allSavedEntries.length,
      apps: allSavedEntries.filter((entry) => entry.kind === "apps").length,
      repositories: allSavedEntries.filter((entry) => entry.kind === "repositories").length,
      models: allSavedEntries.filter((entry) => entry.kind === "models").length,
      workflows: allSavedEntries.filter((entry) => entry.kind === "workflows").length,
    }),
    [allSavedEntries],
  );

  const filteredEntries = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return allSavedEntries.filter((entry) => {
      if (activeTab !== "all" && entry.kind !== activeTab) return false;
      if (statusFilter !== "all" && entry.status !== statusFilter) return false;
      if (selectedCollectionId !== "all") {
        const assigned = profile.collectionMemberships[entry.key] ?? [];
        if (!assigned.includes(selectedCollectionId)) return false;
      }
      if (!trimmed) return true;
      const text = [
        entry.title,
        entry.description,
        entry.category,
        entry.purpose,
        entry.integrationLocation,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return text.includes(trimmed);
    });
  }, [allSavedEntries, activeTab, statusFilter, selectedCollectionId, profile.collectionMemberships, query]);

  const customWatchTarget = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return null;
    return parseWatchlistTarget(trimmed);
  }, [query]);

  const alreadyTrackedTarget = useMemo(() => {
    if (!customWatchTarget) return false;
    const norm = normalizeWatchlistUrl(customWatchTarget.canonicalUrl);
    return (
      profile.savedItems.some((item) => normalizeWatchlistUrl(item.url) === norm) ||
      profile.savedTools.some((tool) => normalizeWatchlistUrl(tool.url) === norm) ||
      profile.savedModels.some((model) => normalizeWatchlistUrl(model.url) === norm)
    );
  }, [customWatchTarget, profile.savedItems, profile.savedTools, profile.savedModels]);

  const quickAddEntities = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed || customWatchTarget) return [];
    const savedUrls = new Set(allSavedEntries.map((entry) => entry.key));
    return catalogEntities
      .filter((entity) => !savedUrls.has(normalizeWatchlistUrl(entity.sourceHref)))
      .filter((entity) =>
        `${entity.title} ${entity.description} ${entity.category}`.toLowerCase().includes(trimmed),
      )
      .slice(0, 6);
  }, [query, customWatchTarget, allSavedEntries, catalogEntities]);

  const quickAddWorkflows = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed || customWatchTarget) return [];
    const savedSlugs = new Set(profile.savedWorkflows.map((entry) => entry.slug));
    return CURATED_WORKFLOWS.filter(
      (wf) =>
        !savedSlugs.has(wf.slug) &&
        `${wf.title} ${wf.summary} ${wf.costProfile}`.toLowerCase().includes(trimmed),
    ).slice(0, 3);
  }, [query, customWatchTarget, profile.savedWorkflows]);

  const starterEntities = useMemo(() => {
    const picked = STARTER_ENTITY_SLUGS.map((slug) =>
      catalogEntities.find((entity) => entity.slug === slug),
    ).filter((entry): entry is CatalogEntity => Boolean(entry));
    if (picked.length > 0) return picked;
    return catalogEntities.slice(0, 3);
  }, [catalogEntities]);

  const compareItems = useMemo(
    () =>
      compareUrls
        .map((url) => profile.savedItems.find((item) => item.url === url))
        .filter((item): item is SavedRadarItem => Boolean(item)),
    [compareUrls, profile.savedItems],
  );

  const collectionMap = useMemo(
    () => new Map(profile.collections.map((collection) => [collection.id, collection])),
    [profile.collections],
  );

  function saveCatalogEntity(entity: CatalogEntity) {
    if (entity.kinds.includes("models")) {
      const model = catalogEntityToSavedModel(entity);
      if (model) toggleSavedModel(model);
      return;
    }
    if (entity.tool) {
      toggleSavedTool(entity.tool);
      return;
    }
    if (entity.radarItem) {
      toggleSaved(entity.radarItem);
    }
  }

  function isEntitySaved(entity: CatalogEntity) {
    const norm = normalizeWatchlistUrl(entity.sourceHref);
    if (entity.kinds.includes("models")) {
      return profile.savedModels.some((m) => normalizeWatchlistUrl(m.url) === norm);
    }
    if (entity.tool) {
      return profile.savedTools.some((t) => normalizeWatchlistUrl(t.url) === normalizeWatchlistUrl(entity.tool!.url));
    }
    if (entity.radarItem) {
      return profile.savedItems.some((i) => normalizeWatchlistUrl(i.url) === normalizeWatchlistUrl(entity.radarItem!.url));
    }
    return false;
  }

  async function handleTrackCustomTarget() {
    if (!customWatchTarget || isAddingTarget) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setIsAddingTarget(true);
    try {
      const response = await fetch("/api/watchlist/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: customWatchTarget.canonicalUrl }),
      });
      const payload = (await response.json()) as {
        error?: string;
        results?: Array<{
          ok: boolean;
          item?: RadarItem;
          tool?: DiscoveredTool;
          error?: string;
        }>;
      };
      const result = payload.results?.[0];
      if (!response.ok || !result || !result.ok || (!result.item && !result.tool)) {
        setErrorMessage(result?.error ?? payload.error ?? "Could not resolve that repository or URL.");
        return;
      }
      applyLiveCheckResults([result], { addNew: true });
      setQuery("");
      setStatusMessage(
        `Added ${result.tool?.name ?? stripDecorativeEmoji(result.item?.title ?? "") ?? customWatchTarget.canonicalUrl} to Watchlist.`,
      );
    } catch {
      setErrorMessage("Network error checking that URL. Please try again.");
    } finally {
      setIsAddingTarget(false);
    }
  }

  async function handleRefreshWatchlist() {
    if (isCheckingUpdates) return;
    const targets = [
      ...profile.savedItems.map((item) => item.url),
      ...profile.savedTools.map((tool) => tool.url),
    ];
    if (targets.length === 0) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setIsCheckingUpdates(true);

    try {
      const allResults: Array<{ ok: boolean; item?: RadarItem; tool?: DiscoveredTool; error?: string }> = [];
      let failedTargets = 0;

      for (let i = 0; i < targets.length; i += WATCHLIST_CHECK_CHUNK_SIZE) {
        const chunk = targets.slice(i, i + WATCHLIST_CHECK_CHUNK_SIZE);
        const response = await fetch("/api/watchlist/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targets: chunk }),
        });
        const payload = (await response.json()) as {
          error?: string;
          results?: Array<{ ok: boolean; item?: RadarItem; tool?: DiscoveredTool; error?: string }>;
        };
        if (!response.ok || !Array.isArray(payload.results)) {
          failedTargets += chunk.length;
          continue;
        }
        for (const entry of payload.results) {
          allResults.push(entry);
          if (!entry.ok) failedTargets += 1;
        }
      }

      const reconciled = applyLiveCheckResults(allResults, { addNew: false });
      if (failedTargets > 0) {
        setStatusMessage(
          `Checked ${reconciled.checked} items (${reconciled.alertsAdded} new alerts). ${failedTargets} targets could not be refreshed.`,
        );
      } else {
        setStatusMessage(
          `Checked ${reconciled.checked} tracked items — ${reconciled.alertsAdded} new update alerts found.`,
        );
      }
    } catch {
      setErrorMessage("Unable to refresh tracked items right now. Please try again.");
    } finally {
      setIsCheckingUpdates(false);
    }
  }

  function handleExportBackup() {
    const snapshot = {
      savedItems: profile.savedItems,
      savedTools: profile.savedTools,
      savedModels: profile.savedModels,
      savedWorkflows: profile.savedWorkflows,
      collections: profile.collections,
      collectionMemberships: profile.collectionMemberships,
      interests: profile.interests,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ai-tech-radar-toolkit-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatusMessage("Exported toolkit JSON backup.");
  }

  function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      try {
        const raw = loadEvent.target?.result;
        if (typeof raw !== "string") throw new Error("Invalid file contents.");
        const imported = importWatchlistSnapshot(raw);
        setStatusMessage(
          `Imported ${imported.addedRepos} repos, ${imported.addedTools} apps, and ${imported.addedModels} models.`,
        );
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "Could not import this backup file.");
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  function handleCreateCollection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const created = createCollection(collectionDraft);
    if (created) {
      setCollectionDraft("");
      setIsAddingCollection(false);
      setSelectedCollectionId(created.id);
      setStatusMessage(`Created collection "${created.name}".`);
    }
  }

  function toggleExpanded(key: string) {
    setExpandedKeys((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  }

  function toggleCompare(item: RadarItem) {
    setCompareUrls((current) => {
      if (current.includes(item.url)) {
        const next = current.filter((url) => url !== item.url);
        if (next.length < 2) setIsCompareOpen(false);
        return next;
      }
      if (current.length >= MAX_COMPARE_ITEMS) return current;
      return [...current, item.url];
    });
  }

  function saveEntryDetails(entry: UnifiedToolkitEntry, details: ToolkitEntryDetails) {
    if (entry.kind === "apps") updateSavedToolDetails(entry.tool.url, details);
    else if (entry.kind === "repositories") updateSavedItemDetails(entry.item.url, details);
    else if (entry.kind === "models") updateModelDetails(entry.model.url, details);
    else updateWorkflowDetails(entry.workflow.slug, details);
    setStatusMessage(`Saved toolkit notes for "${entry.title}".`);
  }

  const hasSavedAnything = allSavedEntries.length > 0;
  const visibleUpdates = profile.savedProjectUpdates;

  return (
    <div className={`dashboard-shell ${styles.shell}`}>
      <SiteHeader variant="dashboard" activePage="watchlist" />

      <main className={styles.main} id="main-content">
        <header className={styles.header}>
          <div className={styles.headerIntro}>
            <span className={styles.kicker}>
              <Bookmark size={14} aria-hidden="true" />
              Personal workspace
            </span>
            <h1>Watchlist & My Toolkit</h1>
            <p>
              Keep saved apps, open-source repositories, AI models, and multi-step workflows in one organized workspace with status tracking, collections, and live release checks.
            </p>
          </div>

          <div className={styles.headerActions}>
            <div className={styles.utilityRow}>
              <button
                type="button"
                className={styles.utilityButton}
                disabled={!isReady || isCheckingUpdates || profile.savedItems.length + profile.savedTools.length === 0}
                onClick={handleRefreshWatchlist}
              >
                <RefreshCw size={14} aria-hidden="true" />
                {isCheckingUpdates ? "Checking…" : "Check updates"}
              </button>
              <button
                type="button"
                className={styles.utilityButton}
                disabled={!isReady || !hasSavedAnything}
                onClick={handleExportBackup}
              >
                <Download size={14} aria-hidden="true" />
                Export JSON
              </button>
              <button
                type="button"
                className={styles.utilityButton}
                disabled={!isReady}
                onClick={() => importInputRef.current?.click()}
              >
                <Upload size={14} aria-hidden="true" />
                Import JSON
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                hidden
                aria-label="Import toolkit JSON backup"
                onChange={handleImportFile}
              />
            </div>
            <p className={styles.metaCaption}>
              Saved locally in this browser{profile.lastLiveCheckAt ? ` · Last check ${formatDisplayDate(profile.lastLiveCheckAt) ?? "recent"}` : ""}
            </p>
          </div>
        </header>

        <section className={styles.workspace} aria-label="Toolkit workspace">
          <div className={styles.viewBar}>
            <div className={styles.viewFilters} role="group" aria-label="Filter toolkit by type">
              {TOOLKIT_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={activeTab === tab.id}
                  className={activeTab === tab.id ? styles.activeFilter : undefined}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                  <span>{isReady ? tabCounts[tab.id] : "—"}</span>
                </button>
              ))}
            </div>
            <Link className={styles.exploreLink} href="/explore">
              Explore tools & models <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div className={styles.toolbar}>
            <div className={styles.searchStatusRow}>
              <label className={styles.searchBox}>
                <Search size={17} aria-hidden="true" />
                <span className="sr-only">Search saved toolkit items or paste a URL to track</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="Search saved stack, quick-add catalog items, or paste a GitHub / app URL…"
                />
                {query && (
                  <button
                    type="button"
                    className={styles.clearBtn}
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("");
                      setErrorMessage(null);
                    }}
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                )}
              </label>

              <label className={styles.selectWrap}>
                <span>Status</span>
                <select
                  aria-label="Filter by usage status"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as ToolkitStatusFilter)}
                >
                  {STATUS_FILTERS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className={styles.collectionsBar} aria-label="Collections">
              <span className={styles.collectionsLabel}>Collections:</span>
              <button
                type="button"
                className={`${styles.collectionChip} ${selectedCollectionId === "all" ? styles.activeChip : ""}`}
                onClick={() => setSelectedCollectionId("all")}
              >
                All ({isReady ? allSavedEntries.length : 0})
              </button>
              {profile.collections.map((collection) => {
                const count = allSavedEntries.filter((entry) =>
                  (profile.collectionMemberships[entry.key] ?? []).includes(collection.id),
                ).length;
                const active = selectedCollectionId === collection.id;
                return (
                  <span
                    key={collection.id}
                    className={`${styles.collectionChip} ${active ? styles.activeChip : ""}`}
                  >
                    <button
                      type="button"
                      style={{ all: "unset", cursor: "pointer" }}
                      onClick={() => setSelectedCollectionId(collection.id)}
                    >
                      {collection.name} ({count})
                    </button>
                    <button
                      type="button"
                      className={styles.collectionDeleteBtn}
                      aria-label={`Delete collection ${collection.name}`}
                      onClick={() => {
                        if (selectedCollectionId === collection.id) setSelectedCollectionId("all");
                        deleteCollection(collection.id);
                      }}
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  </span>
                );
              })}
              {isAddingCollection ? (
                <form className={styles.collectionForm} onSubmit={handleCreateCollection}>
                  <input
                    type="text"
                    value={collectionDraft}
                    maxLength={48}
                    placeholder="e.g. Video pipeline"
                    aria-label="New collection name"
                    onChange={(event) => setCollectionDraft(event.target.value)}
                    autoFocus
                  />
                  <button type="submit" className={styles.utilityButton}>Add</button>
                  <button
                    type="button"
                    className={styles.utilityButton}
                    onClick={() => {
                      setIsAddingCollection(false);
                      setCollectionDraft("");
                    }}
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  className={styles.collectionChip}
                  disabled={!isReady}
                  onClick={() => setIsAddingCollection(true)}
                >
                  <FolderPlus size={13} aria-hidden="true" /> New collection
                </button>
              )}
            </div>
          </div>

          {errorMessage && <p className={styles.errorText} role="alert">{errorMessage}</p>}
          {statusMessage && <div className={styles.noticeBanner} role="status">{statusMessage}</div>}

          {customWatchTarget && (
            <div className={styles.customTargetCard}>
              <div className={styles.customTargetMeta}>
                <span>
                  {customWatchTarget.kind === "github"
                    ? "GitHub repository detected"
                    : "Web URL detected"}
                </span>
                <code>{customWatchTarget.canonicalUrl}</code>
              </div>
              <div className={styles.customTargetActions}>
                {alreadyTrackedTarget ? (
                  <span className={styles.metaCaption}>Already in your Watchlist</span>
                ) : (
                  <button
                    type="button"
                    className={styles.primaryAction}
                    disabled={isAddingTarget}
                    onClick={handleTrackCustomTarget}
                  >
                    {isAddingTarget ? "Checking URL…" : "Track URL in Watchlist"}
                  </button>
                )}
              </div>
            </div>
          )}

          {(quickAddEntities.length > 0 || quickAddWorkflows.length > 0) && (
            <div className={styles.suggestionsBar} aria-label="Quick add matching catalog items">
              <span className={styles.suggestionsLabel}>Quick add from catalog:</span>
              {quickAddEntities.map((entity) => (
                <button
                  key={entity.id}
                  type="button"
                  className={styles.suggestionChip}
                  onClick={() => saveCatalogEntity(entity)}
                >
                  <Plus size={12} aria-hidden="true" /> {entity.title}
                </button>
              ))}
              {quickAddWorkflows.map((workflow) => (
                <button
                  key={workflow.slug}
                  type="button"
                  className={styles.suggestionChip}
                  onClick={() => toggleSavedWorkflow(workflow.slug)}
                >
                  <Workflow size={12} aria-hidden="true" /> {workflow.title}
                </button>
              ))}
            </div>
          )}

          {visibleUpdates.length > 0 && (
            <section className={styles.updatesPanel} aria-label="Tracked project updates">
              <div className={styles.updatesHeader}>
                <h2>Tracked updates ({visibleUpdates.length})</h2>
                <button type="button" className={styles.utilityButton} onClick={markSavedUpdatesReviewed}>
                  <Check size={14} aria-hidden="true" /> Mark all reviewed
                </button>
              </div>
              <ul className={styles.updateList}>
                {visibleUpdates.slice(0, 8).map((update) => (
                  <li key={update.id} className={styles.updateRow}>
                    <div>
                      <strong>{stripDecorativeEmoji(update.item.title) || update.item.title}</strong>{" "}
                      <span>— {update.message}</span>
                    </div>
                    <div className={styles.utilityRow}>
                      <a href={update.linkUrl} target="_blank" rel="noreferrer">
                        View change <ArrowUpRight size={13} aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        className={styles.clearBtn}
                        aria-label={`Dismiss update for ${update.item.title}`}
                        onClick={() => markSavedUpdateReviewed(update.id)}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {isCompareOpen && compareItems.length >= 2 && (
            <ProjectComparison
              items={compareItems}
              scoreMax={radarReport?.score_max ?? 65}
              trends={radarReport?.trends}
              onRemove={(url) => {
                setCompareUrls((current) => {
                  const next = current.filter((u) => u !== url);
                  if (next.length < 2) setIsCompareOpen(false);
                  return next;
                });
              }}
              onClear={() => {
                setCompareUrls([]);
                setIsCompareOpen(false);
              }}
              onClose={() => setIsCompareOpen(false)}
            />
          )}

          {compareUrls.length > 0 && (
            <div className={styles.noticeBanner}>
              <strong>{compareUrls.length}</strong> repositories selected for comparison.{" "}
              {compareUrls.length >= 2 && (
                <button
                  type="button"
                  className={styles.utilityButton}
                  style={{ marginLeft: 8 }}
                  onClick={() => setIsCompareOpen((open) => !open)}
                >
                  <GitCompareArrows size={14} aria-hidden="true" />
                  {isCompareOpen ? "Hide comparison" : "Open comparison"}
                </button>
              )}
            </div>
          )}

          {!isReady ? (
            <div className={styles.emptyCard}>
              <div className={styles.emptyIntro}>
                <h2>Loading your saved toolkit…</h2>
                <p>Reading locally saved apps, repositories, models, and workflows.</p>
              </div>
            </div>
          ) : !hasSavedAnything ? (
            <div className={styles.emptyCard}>
              <div className={styles.emptyIntro}>
                <Bookmark size={24} aria-hidden="true" />
                <h2>Nothing saved yet</h2>
                <p>
                  Search above to find and save apps, repositories, models, or workflows to your toolkit — or start from Explore or the Workflow Library.
                </p>
              </div>

              <div className={styles.emptyActions}>
                <Link className={styles.primaryAction} href="/explore">
                  <Sparkles size={15} aria-hidden="true" /> Browse Explore by task
                </Link>
                <Link className={styles.utilityButton} href="/workflows">
                  <Workflow size={15} aria-hidden="true" /> Browse Workflows
                </Link>
              </div>

              {starterEntities.length > 0 && (
                <div className={styles.starterGrid}>
                  <p className={styles.starterHeading}>Verified free & open starter picks</p>
                  <div className={styles.starterRow}>
                    {starterEntities.map((entity) => (
                      <div key={entity.id} className={styles.starterCard}>
                        <div>
                          <strong>{entity.title}</strong>
                          <p>{entity.description}</p>
                        </div>
                        <button
                          type="button"
                          className={styles.utilityButton}
                          onClick={() => saveCatalogEntity(entity)}
                        >
                          <Plus size={14} aria-hidden="true" />
                          {isEntitySaved(entity) ? "Saved" : "Save to toolkit"}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className={styles.emptyCard}>
              <div className={styles.emptyIntro}>
                <h2>No matching items in this view</h2>
                <p>Try clearing your search, switching types, or selecting All collections.</p>
              </div>
              <div className={styles.emptyActions}>
                <button
                  type="button"
                  className={styles.utilityButton}
                  onClick={() => {
                    setActiveTab("all");
                    setStatusFilter("all");
                    setSelectedCollectionId("all");
                    setQuery("");
                  }}
                >
                  Reset filters
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className={styles.resultsMeta}>
                <span>
                  Showing <strong>{filteredEntries.length}</strong> of {allSavedEntries.length} saved{" "}
                  {allSavedEntries.length === 1 ? "item" : "items"}
                </span>
              </div>

              <ul className={catalogRowStyles.list}>
                {filteredEntries.map((entry) => {
                  const catalogMatch =
                    entry.kind !== "workflows"
                      ? entityByUrl.get(normalizeWatchlistUrl(entry.sourceHref))
                      : undefined;
                  const resolvedSlug = catalogMatch?.slug ?? entry.slug;
                  const internalHref =
                    entry.kind === "workflows"
                      ? `/workflows/${entry.slug}`
                      : `/tools/${resolvedSlug}`;

                  const assignedCollections = profile.collectionMemberships[entry.key] ?? [];
                  const isExpanded = expandedKeys.includes(entry.key);
                  const dateLabel = formatShortDate(entry.addedAt);
                  const tags: CatalogRowTag[] = [
                    {
                      label:
                        entry.kind === "apps"
                          ? "App"
                          : entry.kind === "repositories"
                            ? "Repository"
                            : entry.kind === "models"
                              ? "Model"
                              : "Workflow",
                      accent: entry.kind === "workflows",
                    },
                    { label: entry.category },
                    ...(dateLabel ? [{ label: `Saved ${dateLabel}` }] : []),
                  ];

                  for (const cid of assignedCollections) {
                    const col = collectionMap.get(cid);
                    if (col) tags.push({ label: col.name, accent: true });
                  }

                  const tiles: CatalogRowTile[] = [];
                  if (entry.kind === "repositories") {
                    if (typeof entry.stars === "number") {
                      tiles.push({
                        key: "stars",
                        icon: <Star size={14} fill="currentColor" aria-hidden="true" />,
                        label: formatCompactCount(entry.stars) ?? String(entry.stars),
                        title: `${entry.stars.toLocaleString()} GitHub stars`,
                      });
                    }
                    tiles.push({
                      key: "code",
                      icon: <Code2 size={14} aria-hidden="true" />,
                      label: "Code",
                      href: entry.repoSourceHref ?? entry.sourceHref,
                      external: true,
                      ariaLabel: `Open repository ${entry.title}`,
                    });
                    const isCompared = compareUrls.includes(entry.item.url);
                    tiles.push({
                      key: "compare",
                      icon: <GitCompareArrows size={14} aria-hidden="true" />,
                      label: isCompared ? "Added" : "Compare",
                      active: isCompared,
                      disabled: compareUrls.length >= MAX_COMPARE_ITEMS && !isCompared,
                      onClick: () => toggleCompare(entry.item),
                      ariaLabel: isCompared
                        ? `Remove ${entry.title} from comparison`
                        : `Compare ${entry.title}`,
                      ariaPressed: isCompared,
                    });
                  } else if (entry.kind === "models") {
                    const tokens = catalogMatch?.tokens;
                    const likes = catalogMatch?.likes;
                    if (typeof likes === "number") {
                      tiles.push({
                        key: "likes",
                        icon: <Heart size={14} fill="currentColor" aria-hidden="true" />,
                        label: formatCompactCount(likes) ?? String(likes),
                      });
                    } else if (tokens) {
                      tiles.push({
                        key: "tokens",
                        icon: <Activity size={14} aria-hidden="true" />,
                        label: formatCompactTokens(tokens),
                        tone: "accent",
                      });
                    }
                    tiles.push({
                      key: "source",
                      icon: <ArrowUpRight size={14} aria-hidden="true" />,
                      label: "Open",
                      href: entry.sourceHref,
                      external: true,
                      ariaLabel: `Open ${entry.title} externally`,
                    });
                  } else if (entry.kind === "apps") {
                    tiles.push({
                      key: "open",
                      icon: <ArrowUpRight size={14} aria-hidden="true" />,
                      label: "Open",
                      href: entry.sourceHref,
                      external: true,
                      ariaLabel: `Open ${entry.title} externally`,
                    });
                  } else {
                    tiles.push({
                      key: "steps",
                      icon: <Workflow size={14} aria-hidden="true" />,
                      label: `${entry.workflow.steps.length} steps`,
                      href: `/workflows/${entry.workflow.slug}`,
                      ariaLabel: `Open ${entry.title} workflow guide`,
                    });
                  }

                  const icon =
                    entry.kind === "workflows" ? (
                      <ProjectIdentityIcon size={48} name={entry.title} kind="generic" category="Workflow" />
                    ) : entry.kind === "apps" ? (
                      <ProjectIdentityIcon
                        size={48}
                        name={entry.title}
                        url={entry.sourceHref}
                        iconUrl={entry.tool.icon_url}
                        kind="app"
                      />
                    ) : entry.kind === "repositories" ? (
                      <ProjectIdentityIcon
                        size={48}
                        name={entry.title}
                        url={entry.sourceHref}
                        kind="repository"
                        category={entry.category}
                        language={entry.item.language}
                      />
                    ) : (
                      <ProjectIdentityIcon
                        size={48}
                        name={entry.title}
                        kind="generic"
                        category={entry.category}
                        sourceTypes={entry.model.type === "huggingface" ? ["huggingface"] : undefined}
                      />
                    );

                  const removeAction = (
                    <WatchlistBookmarkButton
                      variant="tile"
                      className={catalogRowStyles.tileButton}
                      itemName={entry.title}
                      itemType={
                        entry.kind === "apps"
                          ? "app"
                          : entry.kind === "repositories"
                            ? "repository"
                            : undefined
                      }
                      isSaved
                      isReady={isReady}
                      onToggle={() => {
                        if (entry.kind === "apps") toggleSavedTool(entry.tool);
                        else if (entry.kind === "repositories") toggleSaved(entry.item);
                        else if (entry.kind === "models") toggleSavedModel(entry.model);
                        else toggleSavedWorkflow(entry.workflow.slug);
                      }}
                    />
                  );

                  const belowContent = (
                    <div className={styles.entryBelow}>
                      <div className={styles.entryFooterBar}>
                        <div className={styles.entryControls}>
                          <span className={styles.statusBadge}>{entry.status || "Considering"}</span>
                          {entry.purpose && <p className={styles.notePreview}>{entry.purpose}</p>}
                          {entry.integrationLocation && (
                            <span className={styles.metaCaption}>· {entry.integrationLocation}</span>
                          )}
                        </div>
                        <button
                          type="button"
                          className={styles.utilityButton}
                          aria-expanded={isExpanded}
                          onClick={() => toggleExpanded(entry.key)}
                        >
                          <NotebookPen size={13} aria-hidden="true" />
                          {isExpanded ? "Hide notes" : "Notes & collections"}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className={styles.detailsPanel}>
                          <ToolkitEntryEditor
                            itemName={entry.title}
                            details={{
                              status: entry.status || "Considering",
                              purpose: entry.purpose,
                              integrationLocation: entry.integrationLocation,
                            }}
                            onSave={(details) => saveEntryDetails(entry, details)}
                          />
                          {profile.collections.length > 0 && (
                            <div className={styles.collectionsAssign}>
                              <span className={styles.collectionsLabel}>Assign collections:</span>
                              {profile.collections.map((collection) => {
                                const assigned = assignedCollections.includes(collection.id);
                                return (
                                  <button
                                    key={collection.id}
                                    type="button"
                                    className={`${styles.collectionChip} ${assigned ? styles.activeChip : ""}`}
                                    aria-pressed={assigned}
                                    onClick={() => toggleCollectionMembership(entry.key, collection.id)}
                                  >
                                    {assigned ? <Check size={12} aria-hidden="true" /> : <Plus size={12} aria-hidden="true" />}
                                    {collection.name}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );

                  return (
                    <CatalogRow
                      key={entry.key}
                      icon={icon}
                      title={entry.title}
                      href={internalHref}
                      headingLevel={2}
                      description={entry.description}
                      tags={tags}
                      tiles={tiles}
                      actionSlot={removeAction}
                      below={belowContent}
                    />
                  );
                })}
              </ul>
            </>
          )}
        </section>

        <footer className={styles.footer}>
          <span>AI Tech Radar — Watchlist & My Toolkit</span>
          <div className={styles.utilityRow}>
            <Link href="/workflows">Workflows</Link>
            <Link href="/explore">Explore</Link>
            <Link href="/methodology">Methodology</Link>
          </div>
        </footer>
      </main>
    </div>
  );
}

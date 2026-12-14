"use client";

import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Code2,
  Heart,
  Info,
  Star,
  Workflow,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import { CatalogRow, catalogRowStyles, type CatalogRowTile } from "@/components/ui/catalog-row";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import type { CuratedWorkflow } from "@/data/workflows";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { catalogEntityToSavedModel, formatCompactTokens, type CatalogEntity } from "@/lib/entities";
import { formatCompactCount, formatDisplayDate } from "@/lib/format";
import { normalizeWatchlistUrl } from "@/lib/personal-radar-updates";
import { TASK_DEFINITIONS } from "@/lib/taxonomy";
import styles from "./tool-intelligence-profile.module.css";

const TASK_BY_ID = new Map(TASK_DEFINITIONS.map((task) => [task.id, task]));

function formatHostingModes(modes: CatalogEntity["hostingModes"]): string {
  if (modes.length === 0) return "Not yet verified";
  return modes
    .map((mode) => (mode === "self_hosted" ? "Self-hosted / Local" : mode === "api" ? "API" : "Cloud hosted"))
    .join(" · ");
}

function formatModelTokens(value?: number | null): string | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return `${new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 }).format(value)} tokens`;
}

function formatUsdPerMillionTokens(value?: string | null): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const perToken = Number(value);
  if (!Number.isFinite(perToken) || perToken < 0) return null;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
  }).format(perToken * 1_000_000);
}

function formatModalityList(values?: string[]): string | null {
  if (!values?.length) return null;
  return values
    .map((value) => value.charAt(0).toUpperCase() + value.slice(1))
    .join(" + ");
}

function supportedModelFeatures(parameters?: string[]): string[] {
  const values = new Set(parameters ?? []);
  return [
    ...(values.has("tools") || values.has("tool_choice") ? ["Tool calling"] : []),
    ...(values.has("reasoning") || values.has("include_reasoning") ? ["Reasoning controls"] : []),
    ...(values.has("structured_outputs") || values.has("response_format") ? ["Structured output"] : []),
    ...(values.has("parallel_tool_calls") ? ["Parallel tool calls"] : []),
    ...(values.has("logprobs") ? ["Token probabilities"] : []),
  ];
}

export function ToolIntelligenceProfile({
  entity,
  alternatives,
  workflows,
  workflowsAreDirectMatches,
}: {
  entity: CatalogEntity;
  alternatives: CatalogEntity[];
  workflows: CuratedWorkflow[];
  workflowsAreDirectMatches: boolean;
}) {
  const {
    profile,
    isReady,
    toggleSaved,
    toggleSavedTool,
    toggleSavedModel,
  } = usePersonalRadar();

  const displayTitle = entity.displayTitle ?? entity.title;
  const modelMetadata = entity.openRouterMetadata;

  const kindLabel =
    entity.kinds.includes("apps") && entity.kinds.includes("repos")
      ? "App + Open-source repository"
      : entity.kinds.includes("models")
        ? entity.modelSource === "huggingface"
          ? "Hugging Face model"
          : "OpenRouter model"
        : entity.kinds.includes("apps")
          ? "AI App"
          : "Open-source repository";

  const isSaved = (() => {
    const normSource = normalizeWatchlistUrl(entity.sourceHref);
    if (entity.kinds.includes("models")) {
      return profile.savedModels.some((model) => normalizeWatchlistUrl(model.url) === normSource);
    }
    if (entity.tool && entity.radarItem) {
      return (
        profile.savedTools.some((t) => normalizeWatchlistUrl(t.url) === normalizeWatchlistUrl(entity.tool!.url)) ||
        profile.savedItems.some((i) => normalizeWatchlistUrl(i.url) === normalizeWatchlistUrl(entity.radarItem!.url))
      );
    }
    if (entity.tool) {
      return profile.savedTools.some((t) => normalizeWatchlistUrl(t.url) === normalizeWatchlistUrl(entity.tool!.url));
    }
    if (entity.radarItem) {
      return profile.savedItems.some((i) => normalizeWatchlistUrl(i.url) === normalizeWatchlistUrl(entity.radarItem!.url));
    }
    return false;
  })();

  function handleToggleSave() {
    if (entity.kinds.includes("models")) {
      const model = catalogEntityToSavedModel(entity);
      if (model) toggleSavedModel(model);
      return;
    }
    if (entity.tool) toggleSavedTool(entity.tool);
    if (entity.radarItem) toggleSaved(entity.radarItem);
  }

  const icon = entity.kinds.includes("apps") && (entity.tool?.icon_url || !entity.kinds.includes("repos")) ? (
    <ProjectIdentityIcon
      size={56}
      name={displayTitle}
      url={entity.sourceHref}
      iconUrl={entity.tool?.icon_url}
      kind="app"
    />
  ) : entity.kinds.includes("repos") ? (
    <ProjectIdentityIcon
      size={56}
      name={displayTitle}
      url={entity.repoSourceHref ?? entity.sourceHref}
      kind="repository"
      category={entity.radarItem?.category ?? entity.category}
      language={entity.radarItem?.language}
      sdk={entity.radarItem?.sdk}
      agentEcosystem={entity.radarItem?.agent_ecosystem}
      agentType={entity.radarItem?.agent_type}
    />
  ) : (
    <ProjectIdentityIcon
      size={56}
      name={displayTitle}
      kind="generic"
      category={entity.modelSource === "huggingface" ? "Hugging Face model" : entity.category}
      sourceTypes={entity.modelSource === "huggingface" ? ["huggingface"] : undefined}
    />
  );

  const signalParts: string[] = [];
  if (typeof entity.stars === "number") signalParts.push(`${entity.stars.toLocaleString()} GitHub stars`);
  if (typeof entity.likes === "number") signalParts.push(`${entity.likes.toLocaleString()} Hugging Face likes`);
  if (typeof entity.downloads === "number") signalParts.push(`${entity.downloads.toLocaleString()} downloads (30d)`);
  if (typeof entity.tokens === "string") signalParts.push(`${formatCompactTokens(entity.tokens)} OpenRouter tokens`);
  if (typeof entity.points === "number") signalParts.push(`${entity.points} community points`);

  const updatedLabel = formatDisplayDate(entity.updatedAt);

  return (
    <div className={`dashboard-shell ${styles.shell}`}>
      <SiteHeader variant="dashboard" activePage="explore" />

      <main className={styles.main} id="main-content">
        <Breadcrumbs
          items={[
            { label: "Explore", href: "/explore" },
            { label: entity.category, href: `/explore?q=${encodeURIComponent(entity.category)}` },
            { label: displayTitle },
          ]}
        />

        <section className={styles.heroCard} aria-label="Tool overview">
          <div className={styles.heroTop}>
            {icon}
            <div className={styles.identityBody}>
              <div className={styles.badgeRow}>
                {entity.enrichment ? (
                  <span className={styles.badgeVerified}>
                    <CheckCircle2 size={13} aria-hidden="true" />
                    Verified profile · {entity.enrichment.verifiedAt}
                  </span>
                ) : modelMetadata ? (
                  <span className={styles.badgeSnapshot}>
                    <Info size={13} aria-hidden="true" />
                    OpenRouter catalogue data
                  </span>
                ) : (
                  <span className={styles.badgeSnapshot}>
                    <Info size={13} aria-hidden="true" />
                    Indexed snapshot · details unverified
                  </span>
                )}
                <span className={styles.kindTag}>{kindLabel}</span>
                <span className={styles.kindTag}>· {entity.costLabel}</span>
              </div>
              <h1>{displayTitle}</h1>
              <p className={styles.summary}>{entity.description}</p>
            </div>

            <div className={styles.heroActions}>
              <a
                className={styles.primaryLink}
                href={entity.sourceHref}
                target="_blank"
                rel="noreferrer"
              >
                {entity.kinds.includes("models") ? "Open model page" : "Open source"} <ArrowUpRight size={15} aria-hidden="true" />
              </a>
              {entity.repoSourceHref && entity.repoSourceHref !== entity.sourceHref && (
                <a
                  className={styles.secondaryLink}
                  href={entity.repoSourceHref}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Code2 size={15} aria-hidden="true" /> Repository
                </a>
              )}
              {modelMetadata?.hugging_face_id && (
                <a
                  className={styles.secondaryLink}
                  href={`https://huggingface.co/${modelMetadata.hugging_face_id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Code2 size={15} aria-hidden="true" /> Weights &amp; files
                </a>
              )}
              <WatchlistBookmarkButton
                itemName={displayTitle}
                visibleLabel={isSaved ? "Saved in Watchlist" : "Save to Watchlist"}
                isSaved={isSaved}
                isReady={isReady}
                onToggle={handleToggleSave}
              />
            </div>
          </div>
        </section>

        <div className={styles.intelGrid}>
          <section className={styles.panel} aria-label="Capabilities and best fit">
            <h2>What it does & best fit</h2>
            <dl className={styles.factList}>
              <div className={styles.factRow}>
                <dt>Practical use case</dt>
                <dd>{entity.enrichment?.useCase ?? entity.description}</dd>
              </div>

              {modelMetadata && (
                <>
                  <div className={styles.factRow}>
                    <dt>Context window</dt>
                    <dd>
                      {formatModelTokens(modelMetadata.context_length ?? modelMetadata.top_provider?.context_length) ?? "Not listed"}
                      {formatModelTokens(modelMetadata.top_provider?.max_completion_tokens)
                        ? ` · ${formatModelTokens(modelMetadata.top_provider?.max_completion_tokens)} maximum output`
                        : ""}
                    </dd>
                  </div>
                  <div className={styles.factRow}>
                    <dt>Input &amp; output</dt>
                    <dd>
                      {formatModalityList(modelMetadata.architecture?.input_modalities) ?? "Input not listed"}
                      {" → "}
                      {formatModalityList(modelMetadata.architecture?.output_modalities) ?? "Output not listed"}
                      {modelMetadata.architecture?.tokenizer ? ` · ${modelMetadata.architecture.tokenizer} tokenizer` : ""}
                    </dd>
                  </div>
                  {supportedModelFeatures(modelMetadata.supported_parameters).length > 0 && (
                    <div className={styles.factRow}>
                      <dt>Supported API features</dt>
                      <dd>{supportedModelFeatures(modelMetadata.supported_parameters).join(" · ")}</dd>
                    </div>
                  )}
                </>
              )}
              <div className={styles.factRow}>
                <dt>Matching tasks</dt>
                <dd className={styles.chipList}>
                  {entity.tasks.length > 0 ? (
                    entity.tasks.map((taskId) => {
                      const task = TASK_BY_ID.get(taskId);
                      if (!task) return null;
                      return (
                        <Link key={task.id} href={`/explore?task=${task.id}`} className={styles.taskLink}>
                          {task.label}
                        </Link>
                      );
                    })
                  ) : (
                    <span>General AI & developer utility (browse Explore to filter by task).</span>
                  )}
                </dd>
              </div>

              {entity.capabilities.length > 0 && (
                <div className={styles.factRow}>
                  <dt>Capabilities</dt>
                  <dd className={styles.chipList}>
                    {entity.capabilities.map((cap) => (
                      <span key={cap} className={styles.capabilityTag}>
                        {cap}
                      </span>
                    ))}
                  </dd>
                </div>
              )}

              <div className={styles.factRow}>
                <dt>Who should use it</dt>
                <dd>
                  {entity.enrichment?.whoShouldUse?.length ? (
                    <ul className={styles.bulletList}>
                      {entity.enrichment.whoShouldUse.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <span>Not yet verified — inspect the linked documentation before adopting.</span>
                  )}
                </dd>
              </div>

              <div className={styles.factRow}>
                <dt>Who should skip / limitations</dt>
                <dd>
                  {entity.enrichment?.limitations?.length || entity.enrichment?.whoShouldNotUse?.length ? (
                    <ul className={styles.bulletList}>
                      {(entity.enrichment.whoShouldNotUse ?? []).map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                      {(entity.enrichment.limitations ?? []).map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <span>Limitations have not been verified for this snapshot entry yet.</span>
                  )}
                </dd>
              </div>
            </dl>
          </section>

          <section className={styles.panel} aria-label="Cost, license, and runtime details">
            <h2>Cost, license & runtime</h2>
            <dl className={styles.factList}>
              <div className={styles.factRow}>
                <dt>{modelMetadata ? "OpenRouter API pricing" : "Pricing & free-tier status"}</dt>
                <dd>
                  {modelMetadata ? (
                    <>
                      <strong>
                        {formatUsdPerMillionTokens(modelMetadata.pricing?.prompt)
                          ? `Input ${formatUsdPerMillionTokens(modelMetadata.pricing?.prompt)} / 1M tokens`
                          : "Input price not listed"}
                      </strong>
                      {" · "}
                      <strong>
                        {formatUsdPerMillionTokens(modelMetadata.pricing?.completion)
                          ? `Output ${formatUsdPerMillionTokens(modelMetadata.pricing?.completion)} / 1M tokens`
                          : "Output price not listed"}
                      </strong>
                      {formatUsdPerMillionTokens(modelMetadata.pricing?.input_cache_read) && (
                        <span>
                          {" · "}Cached input {formatUsdPerMillionTokens(modelMetadata.pricing?.input_cache_read)} / 1M tokens
                        </span>
                      )}
                      <p>
                        Listed catalogue rates; provider choices and pricing overrides may differ.{" "}
                        <a className={styles.provenanceLink} href={entity.sourceHref} target="_blank" rel="noreferrer">
                          View current pricing &amp; providers ↗
                        </a>
                      </p>
                    </>
                  ) : entity.enrichment ? (
                    <>
                      <strong>{entity.costLabel}</strong>
                      {" — "}
                      {entity.enrichment.pricingNote}{" "}
                      <a
                        className={styles.provenanceLink}
                        href={entity.enrichment.pricingUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Source provenance ↗
                      </a>
                    </>
                  ) : (
                    <>
                      <strong>{entity.costLabel}</strong>
                      <span>
                        {" — "}Paid vs. free tier terms have not been manually verified yet. Check the official source link above before committing.
                      </span>
                    </>
                  )}
                </dd>
              </div>

              <div className={styles.factRow}>
                <dt>License & open-source status</dt>
                <dd>
                  {modelMetadata
                    ? modelMetadata.is_open_weight
                      ? "Open weights (check the linked model card for its exact license)"
                      : modelMetadata.is_open_weight === false
                        ? "Not listed as an open-weight model"
                        : "Open-weight status not listed"
                    : entity.radarItem?.license
                      ? `Open source (${entity.radarItem.license})`
                      : entity.licenseStatus === "open_source"
                        ? "Public source repository linked"
                        : "License unverified — confirm on official website"}
                </dd>
              </div>

              <div className={styles.factRow}>
                <dt>Hosting & deployment</dt>
                <dd>{formatHostingModes(entity.hostingModes)}</dd>
              </div>

              <div className={styles.factRow}>
                <dt>Hardware requirements</dt>
                <dd>
                  {modelMetadata
                    ? "No local hardware is required when using the OpenRouter API."
                    : entity.enrichment?.hardwareNotes ??
                      "Not listed in snapshot — check README or pricing docs for VRAM/CPU requirements."}
                </dd>
              </div>

              <div className={styles.factRow}>
                <dt>Observed activity & signals</dt>
                <dd>
                  {signalParts.length > 0 ? signalParts.join(" · ") : "Listed in discovery snapshot"}
                  {updatedLabel ? ` · Last updated ${updatedLabel}` : ""}
                </dd>
              </div>
            </dl>
          </section>
        </div>

        {workflows.length > 0 && (
          <section className={styles.sectionBlock} aria-label="Compatible workflows">
            <div className={styles.sectionHeader}>
              <h2>
                {workflowsAreDirectMatches
                  ? `Workflows using ${displayTitle}`
                  : "Related step-by-step workflows"}
              </h2>
              <p>Connect individual tools into repeatable end-to-end processes.</p>
            </div>
            <div className={styles.workflowGrid}>
              {workflows.map((workflow) => (
                <Link key={workflow.slug} href={`/workflows/${workflow.slug}`} className={styles.workflowCard}>
                  <span className={styles.workflowMeta}>
                    <Workflow size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 5 }} aria-hidden="true" />
                    {workflow.steps.length} steps · {workflow.costProfile}
                  </span>
                  <h3>{workflow.title}</h3>
                  <p>{workflow.summary}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {alternatives.length > 0 && (
          <section
            className={`${styles.sectionBlock} ${styles.alternativesSection}`}
            aria-label="Free and similar alternatives"
          >
            <div className={styles.sectionHeader}>
              <h2>Free options & similar alternatives</h2>
              <p>Comparable tools sharing tasks or categories.</p>
            </div>
            <ul className={catalogRowStyles.list}>
              {alternatives.map((alt) => {
                const tiles: CatalogRowTile[] = [];
                if (typeof alt.stars === "number") {
                  tiles.push({
                    key: "stars",
                    icon: <Star size={14} fill="currentColor" aria-hidden="true" />,
                    label: formatCompactCount(alt.stars) ?? String(alt.stars),
                  });
                } else if (typeof alt.likes === "number") {
                  tiles.push({
                    key: "likes",
                    icon: <Heart size={14} fill="currentColor" aria-hidden="true" />,
                    label: formatCompactCount(alt.likes) ?? String(alt.likes),
                  });
                } else if (typeof alt.tokens === "string") {
                  tiles.push({
                    key: "tokens",
                    icon: <Activity size={14} aria-hidden="true" />,
                    label: formatCompactTokens(alt.tokens),
                    tone: "accent",
                  });
                }
                tiles.push({
                  key: "source",
                  icon: <ArrowUpRight size={14} aria-hidden="true" />,
                  label: "Open",
                  href: alt.sourceHref,
                  external: true,
                  ariaLabel: `Open ${alt.title} externally`,
                });

                const altIcon = (
                  <ProjectIdentityIcon
                    size={48}
                    name={alt.title}
                    url={alt.sourceHref}
                    iconUrl={alt.tool?.icon_url}
                    kind={alt.kinds.includes("apps") ? "app" : alt.kinds.includes("repos") ? "repository" : "generic"}
                    category={alt.category}
                  />
                );

                return (
                  <CatalogRow
                    key={alt.id}
                    icon={altIcon}
                    title={alt.title}
                    href={`/tools/${alt.slug}`}
                    headingLevel={3}
                    description={alt.description}
                    tags={[
                      { label: alt.costLabel, accent: alt.costTier === "open_source_free" },
                      { label: alt.category },
                    ]}
                    tiles={tiles}
                  />
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Code2,
  Heart,
  Info,
  Star,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { WatchlistBookmarkButton } from "@/components/tools/watchlist-bookmark-button";
import { CatalogRow, catalogRowStyles, type CatalogRowTile } from "@/components/ui/catalog-row";
import { GithubIcon, isGithubUrl } from "@/components/ui/github-icon";
import { SourceLinkIcon, hasBrandSourceIcon } from "@/components/ui/source-link-icon";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { CopyTextButton, ShareButton } from "@/components/ui/share-actions";
import { usePersonalRadar } from "@/hooks/use-personal-radar";
import { catalogEntityToSavedModel, formatCompactTokens, type CatalogEntity } from "@/lib/entities";
import { formatCompactCount, formatDisplayDate } from "@/lib/format";
import { formatContextWindow, formatModelPricingDetail, hasModelPricing, isFreeModelPricing } from "@/lib/model-pricing";
import { getSecurityToolRole } from "@/lib/security-tool-role";
import { normalizeWatchlistUrl } from "@/lib/personal-radar-updates";
import { outboundDestinationType, trackEvent } from "@/lib/analytics";
import { buildBadgeEmbed } from "@/lib/sharing";
import { siteUrl } from "@/lib/site-url";
import { CATEGORY_BY_ID } from "@/lib/categories";
import styles from "./tool-intelligence-profile.module.css";


function formatHostingModes(modes: CatalogEntity["hostingModes"]): string {
  if (modes.length === 0) return "Not yet verified";
  return modes
    .map((mode) => (mode === "self_hosted" ? "Self-hosted / Local" : mode === "api" ? "API" : "Cloud hosted"))
    .join(" · ");
}

export function ToolIntelligenceProfile({
  entity,
  alternatives,
  badgeSlug = null,
  matchingTasks = [],
}: {
  entity: CatalogEntity;
  alternatives: CatalogEntity[];
  /** Set only when the badge endpoint resolves this profile's slug. */
  badgeSlug?: string | null;
  /** Task guides this tool genuinely matches (profile → task links). */
  matchingTasks?: Array<{ id: string; label: string }>;
}) {
  const {
    profile,
    isReady,
    toggleSaved,
    toggleSavedTool,
    toggleSavedModel,
  } = usePersonalRadar();

  const viewedSlugRef = useRef<string | null>(null);
  useEffect(() => {
    if (viewedSlugRef.current === entity.slug) return;
    viewedSlugRef.current = entity.slug;
    trackEvent("tool_profile_view", {
      slug: entity.slug,
      item_type: entity.kinds.join("+"),
    });
  }, [entity.slug, entity.kinds]);

  function trackOutbound(url: string, linkType: string) {
    trackEvent("outbound_click", {
      slug: entity.slug,
      link_type: linkType,
      destination_type: outboundDestinationType(url),
    });
  }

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

  const normSource = normalizeWatchlistUrl(entity.sourceHref);
  const modelSaved =
    entity.kinds.includes("models") &&
    profile.savedModels.some((model) => normalizeWatchlistUrl(model.url) === normSource);
  const toolSaved = Boolean(
    entity.tool &&
      profile.savedTools.some(
        (tool) => normalizeWatchlistUrl(tool.url) === normalizeWatchlistUrl(entity.tool!.url),
      ),
  );
  const repoSaved = Boolean(
    entity.radarItem &&
      profile.savedItems.some(
        (item) => normalizeWatchlistUrl(item.url) === normalizeWatchlistUrl(entity.radarItem!.url),
      ),
  );
  const isCombinedEntity = Boolean(
    entity.tool && entity.radarItem && entity.kinds.includes("repos"),
  );
  const isSaved = entity.kinds.includes("models")
    ? modelSaved
    : isCombinedEntity
      ? toolSaved || repoSaved
      : Boolean(toolSaved || repoSaved);

  function handleToggleSave() {
    if (entity.kinds.includes("models")) {
      const model = catalogEntityToSavedModel(entity);
      if (model) toggleSavedModel(model);
      return;
    }
    if (isCombinedEntity) {
      if (toolSaved || repoSaved) {
        if (toolSaved && entity.tool) toggleSavedTool(entity.tool);
        if (repoSaved && entity.radarItem) toggleSaved(entity.radarItem);
      } else {
        if (entity.tool) toggleSavedTool(entity.tool);
        if (entity.radarItem) toggleSaved(entity.radarItem);
      }
      return;
    }
    if (entity.tool) {
      toggleSavedTool(entity.tool);
      return;
    }
    if (entity.radarItem) toggleSaved(entity.radarItem);
  }

  const icon = entity.kinds.includes("apps") && (entity.tool?.icon_url || !entity.kinds.includes("repos")) ? (
    <ProjectIdentityIcon
      size={56}
      name={entity.title}
      url={entity.sourceHref}
      iconUrl={entity.iconUrl ?? entity.tool?.icon_url}
      kind="app"
    />
  ) : entity.kinds.includes("repos") ? (
    <ProjectIdentityIcon
      size={56}
      name={entity.title}
      url={entity.repoSourceHref ?? entity.sourceHref}
      kind="repository"
      category={entity.category}
      language={entity.radarItem?.language}
      sdk={entity.radarItem?.sdk}
      agentEcosystem={entity.radarItem?.agent_ecosystem}
      agentType={entity.radarItem?.agent_type}
    />
  ) : (
    <ProjectIdentityIcon
      size={56}
      name={entity.title}
      url={entity.sourceHref}
      iconUrl={entity.iconUrl}
      kind="generic"
      category={entity.category}
    />
  );

  const signalParts: string[] = [];
  if (typeof entity.stars === "number") signalParts.push(`${entity.stars.toLocaleString()} GitHub stars`);
  if (typeof entity.likes === "number") signalParts.push(`${entity.likes.toLocaleString()} Hugging Face likes`);
  if (typeof entity.downloads === "number") signalParts.push(`${entity.downloads.toLocaleString()} downloads (30d)`);
  if (typeof entity.tokens === "string") signalParts.push(`${formatCompactTokens(entity.tokens)} OpenRouter tokens`);
  if (typeof entity.points === "number") signalParts.push(`${entity.points} community points`);

  const updatedLabel = formatDisplayDate(entity.updatedAt);
  const contextLabel = formatContextWindow(entity.contextLength);
  const modelPricingAvailable = entity.modelSource === "openrouter" && hasModelPricing(entity.pricing);
  const modelPricingFree = modelPricingAvailable && isFreeModelPricing(entity.pricing);
  const modelPricingDetail = formatModelPricingDetail(entity.pricing);

  const securityTypes = entity.radarItem?.security_types?.length
    ? entity.radarItem.security_types
    : entity.radarItem?.security_type
      ? [entity.radarItem.security_type]
      : [];
  const securityRole = entity.radarItem ? getSecurityToolRole(entity.radarItem) : null;
  const securityFocus = securityTypes.length > 0 ? securityTypes : securityRole ? [securityRole] : [];

  const allTopics = (entity.radarItem?.topics ?? []).filter(
    (topic): topic is string => typeof topic === "string" && topic.trim().length > 0,
  );
  const topicTags = allTopics.slice(0, 8);
  const hiddenTopicCount = allTopics.length - topicTags.length;

  const homepageRaw = entity.radarItem?.homepage?.trim() ?? "";
  const homepageHref = /^https?:\/\//i.test(homepageRaw) ? homepageRaw : null;
  const normalizeForCompare = (value?: string | null) => (value ?? "").trim().toLowerCase().replace(/\/+$/, "");
  const badgeEmbed = badgeSlug ? buildBadgeEmbed({ siteUrl, slug: badgeSlug }) : null;

  const showHomepage = Boolean(
    homepageHref &&
      normalizeForCompare(homepageHref) !== normalizeForCompare(entity.sourceHref) &&
      normalizeForCompare(homepageHref) !== normalizeForCompare(entity.repoSourceHref),
  );

  return (
    <div className={`dashboard-shell ${styles.shell}`}>
      <SiteHeader variant="dashboard" activePage="explore" />

      <main className={styles.main} id="main-content" tabIndex={-1}>
        <Breadcrumbs
          items={[
            { label: "Explore", href: "/explore" },
            entity.categories.length > 0
              ? {
                  label: entity.category,
                  href: `/tools/category/${CATEGORY_BY_ID.get(entity.categories[0])?.slug}`,
                }
              : { label: entity.category, href: "/explore" },
            { label: entity.title },
          ]}
        />

        <section className={styles.heroCard} aria-label="Tool overview">
          <div className={styles.heroTop}>
            {icon}
            <div className={styles.identityBody}>
              <div className={styles.badgeRow}>
                {entity.pricingVerifiedAt ? (
                  <span className={styles.badgeVerified}>
                    <CheckCircle2 size={13} aria-hidden="true" />
                    Easy to use — no code · Price checked {entity.pricingVerifiedAt}
                  </span>
                ) : entity.enrichment ? (
                  <span className={styles.badgeVerified}>
                    <CheckCircle2 size={13} aria-hidden="true" />
                    Verified profile · {entity.enrichment.verifiedAt}
                  </span>
                ) : (
                  <span className={styles.badgeSnapshot}>
                    <Info size={13} aria-hidden="true" />
                    Indexed snapshot · details unverified
                  </span>
                )}
                <span className={styles.kindTag}>{kindLabel}</span>
                <span className={styles.kindTag}>· {entity.costLabel}</span>
                {contextLabel && (
                  <span className={styles.kindTag}>· {contextLabel} context</span>
                )}
              </div>
              <h1>{entity.title}</h1>
              <p className={styles.summary}>{entity.description}</p>
            </div>

            <div className={styles.heroActions}>
              <a
                className={styles.primaryLink}
                href={entity.sourceHref}
                target="_blank"
                rel="noreferrer"
                onClick={() => trackOutbound(entity.sourceHref, "source")}
              >
                Open source{" "}
                {isGithubUrl(entity.sourceHref) ? (
                  <GithubIcon size={18} />
                ) : (
                  <ArrowUpRight size={16} aria-hidden="true" />
                )}
              </a>
              {entity.repoSourceHref && entity.repoSourceHref !== entity.sourceHref && (
                <a
                  className={styles.secondaryLink}
                  href={entity.repoSourceHref}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackOutbound(entity.repoSourceHref!, "repository")}
                >
                  {isGithubUrl(entity.repoSourceHref) ? (
                    <GithubIcon size={15} />
                  ) : (
                    <Code2 size={15} aria-hidden="true" />
                  )}{" "}
                  Repository
                </a>
              )}
              {showHomepage && homepageHref && (
                <a
                  className={styles.secondaryLink}
                  href={homepageHref}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackOutbound(homepageHref, "homepage")}
                >
                  Homepage <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              )}
              <ShareButton
                title={`${entity.title} — AI Tech Radar`}
                text={entity.description}
                url={`/tools/${entity.slug}`}
              />
              <WatchlistBookmarkButton
                itemName={entity.title}
                visibleLabel={isSaved ? "Saved in Toolkit" : "Save to Toolkit"}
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

              <div className={styles.factRow}>
                <dt>Categories</dt>
                <dd className={styles.chipList}>
                  {entity.categories.length > 0 ? (
                    entity.categories.map((categoryId) => {
                      const category = CATEGORY_BY_ID.get(categoryId);
                      if (!category) return null;
                      return (
                        <Link
                          key={category.id}
                          href={`/tools/category/${category.slug}`}
                          className={styles.taskLink}
                        >
                          {category.label}
                        </Link>
                      );
                    })
                  ) : (
                    <span>Not categorized yet — browse Explore to find similar tools.</span>
                  )}
                </dd>
              </div>

              {securityFocus.length > 0 && (
                <div className={styles.factRow}>
                  <dt>Security focus</dt>
                  <dd className={styles.chipList}>
                    {securityFocus.map((focus) => (
                      <span key={focus} className={styles.capabilityTag}>
                        {focus}
                      </span>
                    ))}
                  </dd>
                </div>
              )}


              {topicTags.length > 0 && (
                <div className={styles.factRow}>
                  <dt>Topics</dt>
                  <dd className={styles.chipList}>
                    {topicTags.map((topic) => (
                      <span key={topic} className={styles.capabilityTag}>
                        {topic}
                      </span>
                    ))}
                    {hiddenTopicCount > 0 && (
                      <span className={styles.topicMore}>+{hiddenTopicCount} more</span>
                    )}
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
                <dt>Pricing & free-tier status</dt>
                <dd>
                  {modelPricingAvailable && modelPricingDetail ? (
                    <>
                      <strong>{modelPricingFree ? "Free" : "Paid API"}</strong>
                      {" — "}
                      {modelPricingDetail}{" "}
                      <a
                        className={styles.provenanceLink}
                        href={entity.sourceHref}
                        target="_blank"
                        rel="noreferrer"
                      >
                        OpenRouter model ↗
                      </a>
                    </>
                  ) : (
                    <>
                      <strong>{entity.costLabel}</strong>
                      {entity.pricingVerifiedAt && entity.pricingNote ? (
                        <>
                          {" — "}
                          {entity.pricingNote}
                          {entity.freeLimitNote ? ` Free limit: ${entity.freeLimitNote}.` : ""}
                          {entity.cardRequiredToTry === false ? " No card needed to try." : entity.cardRequiredToTry === true ? " Card needed to try." : ""}{" "}
                          <a className={styles.provenanceLink} href={entity.pricingUrl} target="_blank" rel="noreferrer">
                            Official pricing ↗
                          </a>
                        </>
                      ) : entity.enrichment ? (
                        <>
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
                      ) : entity.costTier === "unknown" ? (
                        <span>
                          {" — "}Paid vs. free tier terms have not been verified yet. Check the official source link above before committing.
                        </span>
                      ) : (
                        <span>
                          {" — "}From source evidence (license, public Space/model, or published pricing); confirm current terms at the official source.
                        </span>
                      )}
                    </>
                  )}
                </dd>
              </div>

              {contextLabel && entity.contextLength && (
                <div className={styles.factRow}>
                  <dt>Context window</dt>
                  <dd>
                    <strong>{contextLabel} context</strong>
                    {" — "}
                    {entity.contextLength.toLocaleString("en-US")} tokens published by OpenRouter.
                  </dd>
                </div>
              )}

              <div className={styles.factRow}>
                <dt>License & open-source status</dt>
                <dd>
                  {entity.radarItem?.license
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
                  {entity.enrichment?.hardwareNotes ??
                    (entity.modelSource === "openrouter"
                      ? "Managed API model — inference runs on OpenRouter and provider infrastructure."
                      : "Not listed in snapshot — check README or pricing docs for VRAM/CPU requirements.")}
                </dd>
              </div>

              <div className={styles.factRow}>
                <dt>Observed activity & signals</dt>
                <dd>
                  {signalParts.length > 0 ? signalParts.join(" · ") : "Listed in discovery snapshot"}
                  {updatedLabel ? ` · Last updated ${updatedLabel}` : ""}
                </dd>
              </div>

              <div className={styles.factRow}>
                <dt>Something wrong?</dt>
                <dd>
                  <a
                    className={styles.provenanceLink}
                    href={`https://github.com/sunilkarki98/ai-tech-radar/issues/new?title=${encodeURIComponent(`Report listing: ${entity.title}`)}&body=${encodeURIComponent(`Listing: ${entity.title}\nProfile: ${siteUrl}/tools/${entity.slug}\nSource: ${entity.sourceHref}\n\nWhat looks wrong (spam, wrong cost/license, fake growth, other)?\n`)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Report this listing ↗
                  </a>{" "}
                  — spam, wrong cost, or suspicious growth. Reports help keep rankings honest.
                </dd>
              </div>
            </dl>
          </section>
        </div>

        {badgeSlug && badgeEmbed && (
          <section className={styles.sectionBlock} aria-label="Featured on AI Tech Radar badge">
            <div className={styles.sectionHeader}>
              <h2>Featured on AI Tech Radar</h2>
              <p>Maintaining this project? Add the live badge to your README.</p>
            </div>
            <div className={styles.badgeEmbed}>
              {/* Plain img: the badge is a dynamic SVG from our own API route. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/badge/${encodeURIComponent(badgeSlug)}`}
                alt={`AI Tech Radar badge for ${entity.title}`}
                height={20}
              />
              <div className={styles.badgeSnippet}>
                <code>{badgeEmbed.markdown}</code>
                <CopyTextButton text={badgeEmbed.markdown} label="Copy Markdown" ariaLabel="Copy Markdown badge snippet" onCopy={() => trackEvent("badge_embed_copy", { slug: badgeSlug, format: "markdown" })} />
              </div>
              <div className={styles.badgeSnippet}>
                <code>{badgeEmbed.html}</code>
                <CopyTextButton text={badgeEmbed.html} label="Copy HTML" ariaLabel="Copy HTML badge snippet" onCopy={() => trackEvent("badge_embed_copy", { slug: badgeSlug, format: "html" })} />
              </div>
            </div>
          </section>
        )}

        {matchingTasks.length > 0 && (
          <section className={styles.sectionBlock} aria-label="Best AI tools by task">
            <div className={styles.sectionHeader}>
              <h2>Recommended for</h2>
              <p>Task guides where this tool is a strong match, ranked by real signals.</p>
            </div>
            <p>
              {matchingTasks.map((task, index) => (
                <span key={task.id}>
                  {index > 0 ? " · " : ""}
                  <Link href={`/tasks/${task.id}`}>
                    Best AI tools for {task.label.toLowerCase()}
                  </Link>
                </span>
              ))}
            </p>
          </section>
        )}

        {alternatives.length > 0 && (
          <section className={styles.sectionBlock} aria-label="Free and similar alternatives">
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
                  icon: <SourceLinkIcon url={alt.sourceHref} />,
                  label: hasBrandSourceIcon(alt.sourceHref) ? "" : "Open",
                  href: alt.sourceHref,
                  external: true,
                  ariaLabel: `Open ${alt.title} externally`,
                });

                const altIcon = (
                  <ProjectIdentityIcon
                    size={48}
                    name={alt.title}
                    url={alt.sourceHref}
                    iconUrl={alt.iconUrl ?? alt.tool?.icon_url}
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

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { ShareButton } from "@/components/ui/share-actions";
import { CategoryHubSaveButton } from "@/components/seo/category-hub-save-button";
import { buildItemList, jsonLdScriptAttributes } from "@/lib/breadcrumb-schema";
import { CATEGORIES } from "@/lib/categories";
import { buildCatalogEntities, catalogEntityToSavedModel, type CatalogEntity } from "@/lib/entities";
import { formatCompactCount } from "@/lib/format";
import { getRadarReport } from "@/lib/radar";
import {
  getCategoryEntities,
  getCategoryHubs,
  LEGACY_CATEGORY_SLUGS,
} from "@/lib/seo-hubs";
import { siteUrl } from "@/lib/site-url";
import { getToolsReport } from "@/lib/tool-discovery";
import styles from "@/components/seo/seo-hubs.module.css";

export const revalidate = 3600;

export async function generateStaticParams() {
  return CATEGORIES.map((category) => ({ slug: category.slug }));
}

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
};

async function loadCatalog(): Promise<CatalogEntity[]> {
  const [radarReport, toolsReport] = await Promise.all([
    getRadarReport(),
    getToolsReport(),
  ]);
  return buildCatalogEntities({
    tools: toolsReport?.items ?? [],
    items: radarReport?.items ?? [],
    modelTrends: radarReport?.trends?.model_trends?.models ?? [],
    openRouterTrends: radarReport?.trends?.openrouter_trends,
    includeCuratedApps: true,
  });
}

async function findCategory(slug: string) {
  const entities = await loadCatalog();
  const hub = getCategoryHubs(entities).find((entry) => entry.slug === slug);
  const members = getCategoryEntities(entities, slug);
  return hub && members ? { hub, members } : null;
}

function hubTitle(label: string): string {
  return `Best ${label} AI tools — free & open-source picks`;
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await findCategory(slug);
  if (!result) return { title: "Category not found" };

  const canonical = `/tools/category/${slug}`;
  const title = hubTitle(result.hub.label);
  return {
    title,
    description: result.hub.description,
    alternates: { canonical },
    openGraph: {
      title: `${title} — AI Tech Radar`,
      description: result.hub.description,
      type: "website",
      url: canonical,
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} — AI Tech Radar`,
      description: result.hub.description,
    },
  };
}

function kindLabel(entity: CatalogEntity): string {
  if (entity.kinds.includes("apps") && entity.kinds.includes("repos")) return "App · Open source";
  if (entity.kinds.includes("apps")) return "App";
  if (entity.kinds.includes("repos")) return "Repository";
  return "Model";
}

function signalLabel(entity: CatalogEntity): string | null {
  if (typeof entity.stars === "number") return `${formatCompactCount(entity.stars)} stars`;
  const downloads = entity.downloadsAllTime ?? entity.downloads;
  if (typeof downloads === "number") return `${formatCompactCount(downloads)} downloads`;
  if (typeof entity.likes === "number") return `${formatCompactCount(entity.likes)} likes`;
  if (typeof entity.points === "number") return `${formatCompactCount(entity.points)} points`;
  return null;
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const legacyTarget = LEGACY_CATEGORY_SLUGS[slug];
  if (legacyTarget) permanentRedirect(`/tools/category/${legacyTarget}`);

  const result = await findCategory(slug);
  if (!result) notFound();
  const { hub, members } = result;
  // Ranked list is capped so the hub stays scannable; the count line says
  // so honestly when the category is larger than the cap.
  const visibleMembers = members.slice(0, 50);

  const itemList = buildItemList(
    hubTitle(hub.label),
    `/tools/category/${slug}`,
    members.slice(0, 50).map((entity) => ({
      name: entity.title,
      href: `/tools/${entity.slug}`,
      description: entity.description,
    })),
    siteUrl,
    hub.description,
  );

  return (
    <main className="dashboard-shell" id="main-content" tabIndex={-1}>
      <SiteHeader variant="dashboard" activePage="explore" />
      {itemList && <script {...jsonLdScriptAttributes(itemList)} />}
      <div className={styles.main}>
        <div className={styles.breadcrumbs}>
          <Breadcrumbs items={[{ label: "Explore", href: "/explore" }, { label: hub.label }]} />
        </div>
        <header className={styles.header}>
          <h1>{hubTitle(hub.label)}</h1>
          <p className={styles.description}>{hub.description}</p>
          <div className={styles.headerActions}>
            <p className={styles.count}>
              {members.length > visibleMembers.length
                ? `Showing top ${visibleMembers.length} of ${members.length} tools`
                : `${members.length} tools`}{" "}
              · apps, repositories and models · ranked by real signals. Paid never buys
              position.
            </p>
            <ShareButton
              title={`${hubTitle(hub.label)} — AI Tech Radar`}
              text={hub.description}
              url={`/tools/category/${slug}`}
            />
          </div>
        </header>
        {members.length > 0 ? (
          <ol className={styles.list}>
            {visibleMembers.map((entity, index) => {
              const signal = signalLabel(entity);
              return (
                <li className={`${styles.item} ${styles.itemRanked}`} key={entity.id}>
                  <span className={styles.rank} aria-hidden="true">
                    {index + 1}
                  </span>
                  <ProjectIdentityIcon
                    size={36}
                    name={entity.title}
                    url={entity.sourceHref}
                    iconUrl={entity.iconUrl}
                    kind={entity.kinds.includes("repos") ? "repository" : entity.kinds.includes("apps") ? "app" : "generic"}
                    category={entity.category}
                  />
                  <div className={styles.identity}>
                    <h2>
                      <Link href={`/tools/${entity.slug}`}>{entity.title}</Link>
                    </h2>
                    <p>{entity.description}</p>
                    <span className={styles.sourceLink}>
                      {kindLabel(entity)}
                      {entity.costTier !== "unknown" ? ` · ${entity.costLabel}` : ""}
                      {signal ? ` · ${signal}` : ""}
                    </span>
                  </div>
                  <div className={styles.save}>
                    <CategoryHubSaveButton
                      title={entity.title}
                      kinds={entity.kinds}
                      tool={entity.tool}
                      radarItem={entity.radarItem}
                      model={catalogEntityToSavedModel(entity)}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className={styles.description}>
            Still watching — no strong {hub.label.toLowerCase()} tools in the catalog yet.
            Rather show nothing than recommend the wrong tool.{" "}
            <Link href="/explore">Browse everything on the radar</Link>.
          </p>
        )}
      </div>
      <SiteFooter />
    </main>
  );
}

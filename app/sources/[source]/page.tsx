import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SeoHubToolList } from "@/components/seo/seo-hub-tool-list";
import { getEligibleToolSources, getSourceTools } from "@/lib/seo-hubs";
import { getToolsReport } from "@/lib/tool-discovery";
import styles from "@/components/seo/seo-hubs.module.css";

export const revalidate = 3600;

export async function generateStaticParams() {
  const report = await getToolsReport();
  return getEligibleToolSources(report?.items ?? []).map((source) => ({
    source: source.slug,
  }));
}

type SourcePageProps = {
  params: Promise<{ source: string }>;
};

async function findSource(sourceSlug: string) {
  const report = await getToolsReport();
  if (!report) return null;
  const source = getEligibleToolSources(report?.items ?? []).find((entry) => entry.slug === sourceSlug);
  const tools = getSourceTools(report.items, sourceSlug);
  return source && tools ? { source, tools } : null;
}

export async function generateMetadata({ params }: SourcePageProps): Promise<Metadata> {
  const { source: slug } = await params;
  const result = await findSource(slug);
  if (!result) return { title: "Source not found" };

  const canonical = `/sources/${slug}`;
  const title = `${result.source.label} discoveries`;
  const description = result.source.description;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title: `${title} — AI Tech Radar`, description, type: "website", url: canonical },
  };
}

export default async function SourcePage({ params }: SourcePageProps) {
  const { source: slug } = await params;
  const result = await findSource(slug);
  if (!result) notFound();

  return (
    <main className="dashboard-shell" id="main-content" tabIndex={-1}>
      <SiteHeader variant="dashboard" activePage="explore" />
      <div className={styles.main}>
        <div className={styles.breadcrumbs}>
          <Breadcrumbs items={[{ label: "Sources", href: "/sources" }, { label: result.source.label }]} />
        </div>
        <header className={styles.header}>
          <h1>{result.source.label} discoveries</h1>
          <p className={styles.description}>{result.source.description}</p>
          <p className={styles.count}>{result.source.itemCount} tools</p>
        </header>
        <SeoHubToolList tools={result.tools} sourceType={result.source.sourceType} />
      </div>
    </main>
  );
}

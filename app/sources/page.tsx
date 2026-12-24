import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { getEligibleToolSources } from "@/lib/seo-hubs";
import { getToolsReport } from "@/lib/tool-discovery";
import styles from "@/components/seo/seo-hubs.module.css";
import Link from "next/link";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Discovery Sources",
  description: "Browse AI tools and projects by the public sources where they were discovered.",
  alternates: { canonical: "/sources" },
  openGraph: {
    title: "Discovery Sources — AI Tech Radar",
    description: "Browse AI tools and projects by their public discovery sources.",
    type: "website",
    url: "/sources",
  },
};

export default async function SourcesPage() {
  const report = await getToolsReport();
  const sources = getEligibleToolSources(report?.items ?? []);
  if (sources.length === 0) notFound();

  return (
    <main className="dashboard-shell" id="main-content" tabIndex={-1}>
      <SiteHeader variant="dashboard" activePage="explore" />
      <div className={styles.main}>
        <div className={styles.breadcrumbs}>
          <Breadcrumbs items={[{ label: "Explore", href: "/explore" }, { label: "Sources" }]} />
        </div>
        <header className={styles.header}>
          <h1>Browse by source</h1>
          <p className={styles.description}>Follow public records back to the places where projects were found.</p>
        </header>
        <ul className={styles.list}>
          {sources.map((source) => (
            <li className={styles.index} key={source.slug}>
              <Link href={`/sources/${source.slug}`}>{source.label}</Link>
              <span>{source.itemCount} tools</span>
              <p className={styles.indexDescription}>{source.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}

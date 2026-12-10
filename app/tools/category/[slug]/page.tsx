import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SeoHubToolList } from "@/components/seo/seo-hub-tool-list";
import { getCategoryTools, getEligibleToolCategories } from "@/lib/seo-hubs";
import { getToolsReport } from "@/lib/tool-discovery";
import styles from "@/components/seo/seo-hubs.module.css";

export const revalidate = 3600;

export async function generateStaticParams() {
  const report = await getToolsReport();
  return getEligibleToolCategories(report?.items ?? []).map((category) => ({
    slug: category.slug,
  }));
}

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
};

async function findCategory(slug: string) {
  const report = await getToolsReport();
  if (!report) return null;
  const categories = getEligibleToolCategories(report?.items ?? []);
  const category = categories.find((entry) => entry.slug === slug);
  const tools = getCategoryTools(report.items, slug);

  return category && tools ? { category, tools } : null;
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await findCategory(slug);
  if (!result) return { title: "Category not found" };

  const canonical = `/tools/category/${slug}`;
  return {
    title: result.category.label,
    description: result.category.description,
    alternates: { canonical },
    openGraph: {
      title: `${result.category.label} — AI Tech Radar`,
      description: result.category.description,
      type: "website",
      url: canonical,
    },
  };
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const result = await findCategory(slug);
  if (!result) notFound();

  return (
    <main className="dashboard-shell" id="main-content">
      <SiteHeader variant="dashboard" activePage="explore" />
      <div className={styles.main}>
        <div className={styles.breadcrumbs}>
          <Breadcrumbs items={[{ label: "Explore", href: "/explore" }, { label: result.category.label }]} />
        </div>
        <header className={styles.header}>
          <h1>{result.category.label}</h1>
          <p className={styles.description}>{result.category.description}</p>
          <p className={styles.count}>{result.category.itemCount} tools</p>
        </header>
        <SeoHubToolList tools={result.tools} />
      </div>
    </main>
  );
}

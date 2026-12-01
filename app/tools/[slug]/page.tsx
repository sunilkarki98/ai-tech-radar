import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Code2,
  ExternalLink,
  GitBranch,
  PackageCheck,
  ShieldCheck,
  Star,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { ProjectHistory } from "@/components/trends/project-history";
import { getProjectSlug } from "@/lib/project-slug";
import { getSecurityToolRole } from "@/lib/security-tool-role";
import { getProjectIdentity } from "@/lib/project-identity";
import { getRadarReport } from "@/lib/radar";

type ToolPageProps = {
  params: Promise<{ slug: string }>;
};

async function findTool(slug: string) {
  const report = await getRadarReport();
  return report?.items.find((item) => getProjectSlug(item.title) === slug) ?? null;
}

export async function generateMetadata({ params }: ToolPageProps): Promise<Metadata> {
  const { slug } = await params;
  const item = await findTool(slug);

  if (!item) {
    return { title: "Tool not found" };
  }

  return {
    title: item.title,
    description:
      item.readme_summary?.trim() ||
      item.description?.trim() ||
      `Explore ${item.title} on AI Tech Radar.`,
    alternates: { canonical: `/tools/${slug}` },
    openGraph: {
      title: `${item.title} — AI Tech Radar`,
      description:
        item.readme_summary?.trim() ||
        item.description?.trim() ||
        "Explore this open-source project on AI Tech Radar.",
      type: "article",
    },
  };
}

function formatCount(value?: number) {
  return typeof value === "number" ? new Intl.NumberFormat("en").format(value) : null;
}

function formatDate(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" });
}

export default async function ToolDetailsPage({ params }: ToolPageProps) {
  const { slug } = await params;
  const [item, report] = await Promise.all([findTool(slug), getRadarReport()]);

  if (!item) notFound();

  const isSecurityTool = Boolean(item.security_ecosystem);
  const identity = getProjectIdentity(item);
  const role = getSecurityToolRole(item) ?? identity?.role ?? null;
  const overview =
    item.readme_summary?.trim() ||
    item.description?.trim() ||
    "The source has not provided a project overview yet. Open the original repository to inspect its documentation.";
  const topics = (item.topics ?? item.tags ?? []).slice(0, 14);
  const evidence = (item.signals ?? [])
    .filter((entry) => !entry.startsWith("Primary source:"))
    .slice(0, 5);
  const updated = formatDate(item.updated ?? item.pushed_at);
  const released = formatDate(item.latest_release_published_at);

  const facts = [
    item.language && item.language !== "Not listed"
      ? { label: "Main language", value: item.language, icon: Code2 }
      : null,
    item.license
      ? { label: "License", value: item.license, icon: PackageCheck }
      : { label: "License", value: "Not listed — verify before reuse", icon: PackageCheck },
    typeof item.stars === "number"
      ? { label: "GitHub stars", value: formatCount(item.stars) ?? "—", icon: Star }
      : null,
    typeof item.forks === "number"
      ? { label: "Forks", value: formatCount(item.forks) ?? "—", icon: GitBranch }
      : null,
    updated ? { label: "Last repository update", value: updated, icon: CalendarDays } : null,
    item.latest_release_tag
      ? { label: "Latest published release", value: item.latest_release_tag, icon: BookOpen }
      : null,
  ].filter((fact): fact is NonNullable<typeof fact> => Boolean(fact));

  return (
    <main className="dashboard-shell tool-detail-shell">
      <SiteHeader variant="dashboard" />

      <div className="tool-detail-main">
        <Link className="tool-detail-back" href="/dashboard">
          <ArrowLeft size={15} /> Back to discoveries
        </Link>

        <header className="tool-detail-hero">
          <div className="breadcrumb">
            <span>AI TECH RADAR</span><span>/</span>
            <strong>{isSecurityTool ? "SECURITY TOOLS" : "PROJECT DETAILS"}</strong>
          </div>
          <div className="tool-detail-labels">
            <span className="tool-detail-category">{isSecurityTool ? item.security_type : item.category}</span>
            {role && <span className="tool-detail-role">{role}</span>}
            {typeof item.score === "number" && (
              <span className="tool-detail-signal">Radar signal {item.score}/{report?.score_max ?? 65}</span>
            )}
          </div>
          <h1>{item.title}</h1>
          <p>{overview}</p>
          <div className="tool-detail-actions">
            <a className="button-primary" href={item.url} target="_blank" rel="noreferrer">
              Open original repository <ArrowUpRight size={15} />
            </a>
            {item.homepage && (
              <a className="button-secondary" href={item.homepage} target="_blank" rel="noreferrer">
                Project website <ExternalLink size={14} />
              </a>
            )}
            {item.latest_release_url && (
              <a className="button-secondary" href={item.latest_release_url} target="_blank" rel="noreferrer">
                Latest release <ArrowUpRight size={14} />
              </a>
            )}
          </div>
        </header>

        <div className="tool-detail-grid">
          <div className="tool-detail-main-column">
            <section className="tool-detail-panel">
              <div className="section-kicker">PROJECT OVERVIEW</div>
              <h2>What this project does</h2>
              <p>{overview}</p>
              {item.description && item.readme_summary && item.description.trim() !== item.readme_summary.trim() && (
                <div className="tool-detail-source-description">
                  <span>Source description</span>
                  <p>{item.description}</p>
                </div>
              )}
            </section>

            <ProjectHistory url={item.url} trends={report?.trends ?? null} />

            {identity && (
              <section className="tool-detail-panel tool-detail-identity">
                <div className="section-kicker">PROJECT IDENTITY</div>
                <h2>What this project is useful for</h2>
                <ul className="tool-detail-use-cases">
                  {identity.useCases.map((useCase) => (
                    <li key={useCase}>{useCase}</li>
                  ))}
                </ul>
                <div className="tool-detail-classification-evidence">
                  <strong>Classification clues from the source</strong>
                  <div>
                    {identity.evidence.map((term) => <span key={term}>{term}</span>)}
                  </div>
                </div>
                <p className="tool-detail-note">
                  This is an automatic discovery aid based on the project title, description, README excerpt, topics or collector-validated agent category. Check the original documentation to confirm the exact capabilities.
                </p>
              </section>
            )}

            {topics.length > 0 && (
              <section className="tool-detail-panel">
                <div className="section-kicker">TECHNOLOGY & TOPICS</div>
                <h2>What it is associated with</h2>
                <div className="tool-detail-topics">
                  {topics.map((topic) => <span key={topic}>{topic}</span>)}
                </div>
              </section>
            )}

            {evidence.length > 0 && (
              <section className="tool-detail-panel">
                <div className="section-kicker">COLLECTED SIGNALS</div>
                <h2>Why it appears in the radar</h2>
                <ul className="tool-detail-evidence">
                  {evidence.map((entry, index) => <li key={`${item.url}-signal-${index}`}>{entry}</li>)}
                </ul>
                <p className="tool-detail-note">
                  Radar signals help with discovery and sorting. They are not a quality, security or safety certification.
                </p>
              </section>
            )}
          </div>

          <aside className="tool-detail-side">
            <section className="tool-detail-panel tool-detail-facts">
              <div className="section-kicker">PROJECT SNAPSHOT</div>
              <h2>Technical details</h2>
              {facts.map((fact) => {
                const Icon = fact.icon;
                return (
                  <div className="tool-detail-fact" key={fact.label}>
                    <span><Icon size={15} /> {fact.label}</span>
                    <strong>{fact.value}</strong>
                  </div>
                );
              })}
              {released && (
                <div className="tool-detail-fact">
                  <span><CalendarDays size={15} /> Release published</span>
                  <strong>{released}</strong>
                </div>
              )}
            </section>

            {isSecurityTool && (
              <section className="tool-detail-safety">
                <ShieldCheck size={19} />
                <div>
                  <strong>Authorized use only</strong>
                  <p>Only test systems you own or have explicit permission to assess. Check the tool’s scope, documentation and license before using it.</p>
                </div>
              </section>
            )}

            <section className="tool-detail-panel tool-detail-checklist">
              <div className="section-kicker">BEFORE YOU ADOPT IT</div>
              <h2>What to verify</h2>
              <ul>
                <li>Read the original documentation and setup instructions.</li>
                <li>Check license terms and whether the project is actively maintained.</li>
                <li>Review permissions, integrations and the data it can access.</li>
                {isSecurityTool && <li>Confirm the authorized scope before running any active scan.</li>}
              </ul>
            </section>
          </aside>
        </div>

        <footer className="tool-detail-footer">
          <Link href="/dashboard"><ArrowLeft size={14} /> Back to discoveries</Link>
          <span>Collected {report?.date ?? "—"} · Verify details with the original source.</span>
        </footer>
      </div>
    </main>
  );
}

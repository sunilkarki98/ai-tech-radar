import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Code2,
  ExternalLink,
  GitBranch,
  Layers,
  PackageCheck,
  ShieldCheck,
  Star,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { BadgeEmbed } from "@/components/tools/badge-embed";
import { WatchlistToggleButton } from "@/components/tools/watchlist-toggle-button";
import { ProjectHistory } from "@/components/trends/project-history";
import { formatCount, formatDisplayDate, stripDecorativeEmoji } from "@/lib/format";
import { getCategoryTone } from "@/lib/category-theme";
import { getProjectIdentity } from "@/lib/project-identity";
import { getProjectSlug } from "@/lib/project-slug";
import { getRadarReport } from "@/lib/radar";
import { getSecurityToolRole } from "@/lib/security-tool-role";
import { normalizeMetaDescription } from "@/lib/seo-metadata";
import { siteUrl } from "@/lib/site-url";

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

  const description = normalizeMetaDescription(
    item.readme_summary || item.description,
    `Explore ${item.title} on AI Tech Radar.`,
  );

  return {
    title: item.title,
    description,
    alternates: { canonical: `/tools/${slug}` },
    openGraph: {
      title: `${item.title} — AI Tech Radar`,
      description,
      type: "article",
      url: `/tools/${slug}`,
    },
  };
}

export default async function ToolDetailsPage({ params }: ToolPageProps) {
  const { slug } = await params;
  const [item, report] = await Promise.all([findTool(slug), getRadarReport()]);

  if (!item) notFound();

  const isSecurityTool = Boolean(item.security_ecosystem);
  const securityRole = getSecurityToolRole(item);
  const projectIdentity = getProjectIdentity(item);
  const role = securityRole ?? projectIdentity?.role ?? null;
  const relatedRepositories = item.duplicate_review?.related_repositories ?? [];
  const readmeSummary = stripDecorativeEmoji(item.readme_summary);
  const sourceDescription = stripDecorativeEmoji(item.description);
  const heroSummary =
    sourceDescription ||
    readmeSummary ||
    "The source has not provided a project overview yet. Open the original repository to inspect its documentation.";
  const hasDistinctReadme =
    Boolean(readmeSummary) &&
    Boolean(sourceDescription) &&
    readmeSummary.toLowerCase() !== sourceDescription.toLowerCase();
  const topics = (item.topics ?? item.tags ?? []).slice(0, 14);
  const evidence = (item.signals ?? [])
    .filter((entry) => !entry.startsWith("Primary source:"))
    .slice(0, 5);
  const updated = formatDisplayDate(item.updated ?? item.pushed_at);
  const released = formatDisplayDate(item.latest_release_published_at);
  const collected = formatDisplayDate(report?.date);
  const isGithubRepo =
    item.url.includes("github.com/") || Boolean(item.external_url?.includes("github.com/"));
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
    item.maintenance_status
      ? {
          label: "Maintenance activity",
          value:
            typeof item.maintenance_days === "number"
              ? `${item.maintenance_status} (${item.maintenance_days}d since push)`
              : item.maintenance_status,
          icon: Activity,
        }
      : null,
    item.latest_release_tag
      ? { label: "Latest published release", value: item.latest_release_tag, icon: BookOpen }
      : null,
  ].filter((fact): fact is NonNullable<typeof fact> => Boolean(fact));

  return (
    <main className="dashboard-shell tool-detail-shell" id="main-content">
      <SiteHeader variant="dashboard" activePage="explore" />

      <div className="tool-detail-main">
        <Link className="tool-detail-back" href="/explore">
          <ArrowLeft size={15} aria-hidden="true" /> Back to Explore
        </Link>

        <header className="tool-detail-hero">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/explore">Explore</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{isSecurityTool ? "Agent security" : "Project details"}</span>
          </nav>
          <div className="tool-detail-labels">
            <span
              className="tool-detail-category"
              data-tone={getCategoryTone(isSecurityTool ? item.security_type ?? item.category : item.category)}
            >
              {isSecurityTool ? item.security_type : item.category}
            </span>
            {role && <span className="tool-detail-role">{role}</span>}
            {typeof item.score === "number" && (
              <span className="tool-detail-signal">
                Radar signal {item.score}/{report?.score_max ?? 65}
              </span>
            )}
          </div>
          <div className="tool-detail-title">
            <ProjectIdentityIcon
              size={40}
              name={item.title}
              url={item.url}
              kind={item.url.includes("github.com/") ? "repository" : "generic"}
              category={item.category}
              language={item.language}
              sdk={item.sdk}
              agentEcosystem={item.agent_ecosystem}
              agentType={item.agent_type}
            />
            <h1>{stripDecorativeEmoji(item.title) || item.title}</h1>
          </div>
          <p>{heroSummary}</p>
          <div className="tool-detail-actions">
            <a className="button-primary" href={item.url} target="_blank" rel="noreferrer">
              Open original repository <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <WatchlistToggleButton item={item} />
            {item.homepage && (
              <a className="button-secondary" href={item.homepage} target="_blank" rel="noreferrer">
                Project website <ExternalLink size={14} aria-hidden="true" />
              </a>
            )}
            {item.latest_release_url && (
              <a className="button-secondary" href={item.latest_release_url} target="_blank" rel="noreferrer">
                Latest release <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            )}
          </div>
        </header>

        <div className="tool-detail-grid">
          <div className="tool-detail-main-column">
            {projectIdentity && (
              <section className="tool-detail-panel" aria-labelledby="project-role-heading">
                <h2 id="project-role-heading">
                  <Layers size={17} aria-hidden="true" /> What you can build with it
                </h2>
                <p>
                  <strong>{projectIdentity.role}.</strong>{" "}
                  Matched from repository metadata ({projectIdentity.evidence.join(" · ")}).
                </p>
                {projectIdentity.useCases.length > 0 && (
                  <ul className="tool-detail-evidence tool-detail-usecases">
                    {projectIdentity.useCases.map((useCase) => (
                      <li key={useCase}>{useCase}</li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {hasDistinctReadme && (
              <section className="tool-detail-panel">
                <h2>What this project does</h2>
                <p>{readmeSummary}</p>
              </section>
            )}

            {topics.length > 0 && (
              <details className="tool-detail-disclosure">
                <summary>Technology and topics</summary>
                <div className="tool-detail-disclosure-content">
                <h2>Technology and topics</h2>
                <div className="tool-detail-topics">
                  {topics.map((topic) => (
                    <span key={topic}>{topic}</span>
                  ))}
                </div>
              
                </div>
              </details>
            )}

            {evidence.length > 0 && (
              <details className="tool-detail-disclosure">
                <summary>Radar signals and evidence</summary>
                <div className="tool-detail-disclosure-content">
                <h2>Why it appears in the radar</h2>
                <ul className="tool-detail-evidence">
                  {evidence.map((entry, index) => (
                    <li key={`${item.url}-signal-${index}`}>{stripDecorativeEmoji(entry)}</li>
                  ))}
                </ul>
                <p className="tool-detail-note">
                  Radar signals help with discovery and sorting. They are not a quality, security, or safety certification.
                </p>
              
                </div>
              </details>
            )}

            {relatedRepositories.length > 0 && (
              <section className="tool-detail-panel" aria-labelledby="similar-repos-heading">
                <h2 id="similar-repos-heading">Similar repositories flagged for review</h2>
                <p>{item.duplicate_review?.reason}</p>
                <ul className="tool-detail-evidence tool-detail-usecases">
                  {relatedRepositories.map((repository) => {
                    const safeRepository = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository);
                    return (
                      <li key={repository}>
                        {safeRepository ? (
                          <a href={`https://github.com/${repository}`} target="_blank" rel="noreferrer">
                            {repository}
                          </a>
                        ) : (
                          repository
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <details className="tool-detail-disclosure">
                <summary>Before you adopt this project</summary>
                <div className="tool-detail-disclosure-content">
              <h2>Before you adopt it</h2>
              <ul>
                <li>Read the original documentation and setup instructions.</li>
                <li>Check license terms and whether the project is actively maintained.</li>
                <li>Review permissions, integrations, and the data it can access.</li>
                {isSecurityTool && (
                  <li>Confirm authorized scope before running any active scan.</li>
                )}
              </ul>
            
                </div>
              </details>

            <ProjectHistory url={item.url} trends={report?.trends ?? null} />
          </div>

          <aside className="tool-detail-side">
            <section className="tool-detail-panel tool-detail-facts">
              <h2>Technical details</h2>
              {facts.map((fact) => {
                const Icon = fact.icon;
                return (
                  <div className="tool-detail-fact" key={fact.label}>
                    <span>
                      <Icon size={15} fill={Icon === Star ? "currentColor" : "none"} aria-hidden="true" /> {fact.label}
                    </span>
                    <strong>{fact.value}</strong>
                  </div>
                );
              })}
              {released && (
                <div className="tool-detail-fact">
                  <span>
                    <CalendarDays size={15} aria-hidden="true" /> Release published
                  </span>
                  <strong>{released}</strong>
                </div>
              )}
            </section>

            {isGithubRepo && (
              <BadgeEmbed slug={slug} title={item.title} siteUrl={siteUrl} />
            )}

            {isSecurityTool && (
              <section className="tool-detail-safety">
                <ShieldCheck size={19} aria-hidden="true" />
                <div>
                  <strong>Authorized use only</strong>
                  <p>
                    Only test systems you own or have explicit permission to assess. Check the tool’s scope, documentation, and license before using it.
                  </p>
                </div>
              </section>
            )}
          </aside>
        </div>

        <footer className="tool-detail-footer">
          <Link href="/explore">
            <ArrowLeft size={14} aria-hidden="true" /> Back to discoveries
          </Link>
          <span>Collected {collected ?? "—"} — Verify details with the original source.</span>
        </footer>
      </div>
    </main>
  );
}

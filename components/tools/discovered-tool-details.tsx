import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  ExternalLink,
  GitBranch,
  Github,
  Heart,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { WatchlistToggleButton } from "@/components/tools/watchlist-toggle-button";
import { ProjectHistory } from "@/components/trends/project-history";
import { formatCount, formatDisplayDate } from "@/lib/format";
import { getCategoryTone } from "@/lib/category-theme";
import type { DiscoveredTool, RadarTrendsReport, ToolDiscoverySourceType } from "@/types/radar";

const SOURCE_TYPE_LABELS: Record<ToolDiscoverySourceType, string> = {
  github: "GitHub repository",
  hacker_news: "Hacker News Show HN",
  huggingface: "Hugging Face Space",
  product_hunt: "Product Hunt launch",
  web: "Web app / changelog",
};

export function DiscoveredToolDetails({
  tool,
  trends = null,
  radarSlug = null,
  verificationNote,
}: {
  tool: DiscoveredTool;
  trends?: RadarTrendsReport | null;
  radarSlug?: string | null;
  verificationNote: string;
}) {
  const githubUrl =
    tool.source_urls?.find((url) => url.includes("github.com/")) ?? null;
  const hackerNewsUrl =
    tool.discovery_sources.find((source) => source.type === "hacker_news")?.url ?? null;
  const huggingfaceUrl =
    tool.discovery_sources.find((source) => source.type === "huggingface")?.url ?? null;
  const productHuntUrl =
    tool.discovery_sources.find((source) => source.type === "product_hunt")?.url ?? null;
  const isRepositoryUrl = tool.url.includes("github.com/");
  const isHuggingFaceUrl = tool.url.includes("huggingface.co/spaces/");
  const isProductHuntUrl = tool.url.includes("producthunt.com/");
  const topics = tool.signals?.topics ?? [];
  const facts = [
    typeof tool.signals?.stars === "number"
      ? { label: "GitHub stars", value: formatCount(tool.signals.stars), icon: Star }
      : null,
    typeof tool.signals?.forks === "number"
      ? { label: "GitHub forks", value: formatCount(tool.signals.forks), icon: GitBranch }
      : null,
    typeof tool.signals?.points === "number"
      ? { label: "Hacker News points", value: formatCount(tool.signals.points), icon: MessageSquare }
      : null,
    typeof tool.signals?.comments === "number"
      ? { label: "Hacker News comments", value: formatCount(tool.signals.comments), icon: MessageSquare }
      : null,
    typeof tool.signals?.likes === "number"
      ? { label: "Hugging Face likes", value: formatCount(tool.signals.likes), icon: Heart }
      : null,
    tool.signals?.updated_at
      ? { label: "Last repository activity", value: formatDisplayDate(tool.signals.updated_at), icon: CalendarDays }
      : null,
    tool.published_at
      ? { label: "Launch discussion published", value: formatDisplayDate(tool.published_at), icon: CalendarDays }
      : null,
    tool.repository_created_at
      ? { label: "Repository created", value: formatDisplayDate(tool.repository_created_at), icon: CalendarDays }
      : null,
  ].filter((fact): fact is NonNullable<typeof fact> => Boolean(fact));

  return (
    <main className="dashboard-shell tool-detail-shell" id="main-content">
      <SiteHeader variant="dashboard" />
      <div className="tool-detail-main">
        <Link className="tool-detail-back" href="/tools">
          <ArrowLeft size={15} aria-hidden="true" /> Back to tools
        </Link>

        <header className="tool-detail-hero">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/tools">Tools &amp; apps</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">App &amp; tool profile</span>
          </nav>
          <div className="tool-detail-labels">
            {tool.categories.map((category) => (
              <span className="tool-detail-category" data-tone={getCategoryTone(category)} key={category}>{category}</span>
            ))}
            <span className="tool-detail-role">Source verified</span>
          </div>
          <h1>{tool.name}</h1>
          <p>{tool.description}</p>
          <div className="tool-detail-actions">
            <a className="button-primary" href={tool.url} target="_blank" rel="noreferrer">
              {isRepositoryUrl
                ? "Open GitHub repository"
                : isHuggingFaceUrl
                  ? "Open Hugging Face Space"
                  : isProductHuntUrl
                    ? "Open on Product Hunt"
                    : "Visit tool website"}
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <WatchlistToggleButton tool={tool} />
            {radarSlug && (
              <Link className="button-secondary" href={`/tools/${radarSlug}`}>
                Open-Source Radar profile <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            )}
            {githubUrl && githubUrl !== tool.url && (
              <a className="button-secondary" href={githubUrl} target="_blank" rel="noreferrer">
                GitHub source <Github size={14} aria-hidden="true" />
              </a>
            )}
            {hackerNewsUrl && (
              <a className="button-secondary" href={hackerNewsUrl} target="_blank" rel="noreferrer">
                Show HN discussion <ExternalLink size={14} aria-hidden="true" />
              </a>
            )}
            {productHuntUrl && productHuntUrl !== tool.url && (
              <a className="button-secondary" href={productHuntUrl} target="_blank" rel="noreferrer">
                Product Hunt launch <ExternalLink size={14} aria-hidden="true" />
              </a>
            )}
            {huggingfaceUrl && huggingfaceUrl !== tool.url && (
              <a className="button-secondary" href={huggingfaceUrl} target="_blank" rel="noreferrer">
                Hugging Face Space <Sparkles size={14} aria-hidden="true" />
              </a>
            )}
          </div>
        </header>

        <div className="tool-detail-grid">
          <div className="tool-detail-main-column">
            <section className="tool-detail-panel">
              <h2>What it does</h2>
              <p>{tool.description}</p>
              {topics.length > 0 && (
                <div className="tool-detail-topics tool-discovered-topics">
                  {topics.map((topic) => <span key={topic}>{topic}</span>)}
                </div>
              )}
            </section>

            <section className="tool-detail-panel">
              <h2>Discovery sources</h2>
              <div className="tool-discovery-sources">
                {tool.discovery_sources.map((source, index) => (
                  <div className="tool-discovery-source-row" key={source.type + "-" + (source.url ?? String(index))}>
                    <span>{SOURCE_TYPE_LABELS[source.type] ?? "Public discovery source"}</span>
                    {source.url ? (
                      <a href={source.url} target="_blank" rel="noreferrer">
                        Open original source <ArrowUpRight size={13} aria-hidden="true" />
                      </a>
                    ) : (
                      <span>Source URL unavailable</span>
                    )}
                    {source.published_at && (
                      <time dateTime={source.published_at}>
                        Published {formatDisplayDate(source.published_at)}
                      </time>
                    )}
                    {source.repository_created_at && (
                      <time dateTime={source.repository_created_at}>
                        Repository created {formatDisplayDate(source.repository_created_at)}
                      </time>
                    )}
                  </div>
                ))}
              </div>
              <p className="tool-detail-note">
                Dates distinguish launch discussion publication from repository creation. A repository&apos;s age is not presented as the date this radar first discovered it.
              </p>
            </section>

            <section className="tool-detail-panel">
              <h2>Before adopting it</h2>
              <ul className="tool-detail-evidence">
                <li>Read the official documentation and confirm the tool solves your actual use case.</li>
                <li>Check pricing, license terms and whether required features are available on your plan.</li>
                <li>Review permissions, integrations, data access and security practices before connecting it to your systems.</li>
              </ul>
            </section>

            {githubUrl && <ProjectHistory url={githubUrl} trends={trends} />}
          </div>

          <aside className="tool-detail-side">
            <section className="tool-detail-panel tool-detail-facts">
              <h2>Public signals</h2>
              {facts.length > 0 ? facts.map((fact) => {
                const Icon = fact.icon;
                return (
                  <div className="tool-detail-fact" key={fact.label}>
                    <span><Icon size={15} fill={Icon === Star ? "currentColor" : "none"} aria-hidden="true" /> {fact.label}</span>
                    <strong>{fact.value ?? "—"}</strong>
                  </div>
                );
              }) : <p>No comparable public metrics were supplied by the discovery sources.</p>}
            </section>
            <section className="tool-detail-panel">
              <h2>Verification status</h2>
              <div className="tool-detail-verification">
                <ShieldCheck size={18} aria-hidden="true" />
                <div>
                  <strong>{tool.verification.method === "public_product_page_http" ? "Public page reachable" : "Public repository found"}</strong>
                  <p>{verificationNote}</p>
                  <time dateTime={tool.verification.verified_at}>
                    Checked {formatDisplayDate(tool.verification.verified_at)}
                  </time>
                </div>
              </div>
            </section>
            <section className="tool-detail-panel">
              <h2>Explore more</h2>
              <Link className="tool-discovery-back-link" href="/tools">
                Browse all discovered tools <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              {githubUrl && (
                <a className="tool-discovery-back-link" href={githubUrl} target="_blank" rel="noreferrer">
                  Open the repository <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              )}
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}

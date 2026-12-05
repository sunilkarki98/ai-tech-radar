import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  ExternalLink,
  Mail,
  Radio,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { HeroRadarPreview } from "@/components/landing/hero-radar-preview";
import { HeroLaunchRadar } from "@/components/landing/hero-launch-radar";
import type { HeroShippedFeed } from "@/lib/hero-launches";
import type { RadarItem } from "@/types/radar";
import { useState } from "react";
import type { HeroAudience } from "@/lib/radar-categories";
import { formatDisplayDate } from "@/lib/format";
import type { FrontPageHighlights } from "@/lib/front-page";

const audiences = [
  {
    id: "developers",
    title: "Developers",
    question: "Find tools you could actually use.",
    description:
      "Inspect language, license, recent commits, and published releases before adopting a dependency or MCP integration.",
    cta: "Open developer view",
  },
  {
    id: "founders",
    title: "Startup founders",
    question: "Spot capabilities worth validating.",
    description:
      "Notice emerging workflows, Show HN launches, and problem spaces. Treat signals as research leads, not demand proof.",
    cta: "Open founder view",
  },
  {
    id: "creators",
    title: "Technology creators",
    question: "Find your next research topic.",
    description:
      "Compare releases, discussions, and interactive Spaces you can verify firsthand before publishing.",
    cta: "Open creator view",
  },
  {
    id: "researchers",
    title: "Researchers",
    question: "Track papers, models, and benchmarks.",
    description:
      "Follow Hugging Face Daily Papers, linked code repositories, and evaluation harnesses with daily snapshot history.",
    cta: "Open researcher view",
  },
  {
    id: "designers",
    title: "UI/UX designers",
    question: "Explore UI builders and generative media.",
    description:
      "Surface verified Figma integrations, prototyping studios, 3D/canvas tools, and visual AI workflows.",
    cta: "Open designer view",
  },
  {
    id: "marketers",
    title: "Marketers",
    question: "Spot content, SEO, and growth tools.",
    description:
      "Find AI products built for landing pages, copywriting, outreach, and growth workflows without backend noise.",
    cta: "Open marketer view",
  },
] as const;

const sources = [
  {
    name: "GitHub",
    description: "Open-source AI repositories, agent ecosystem tools, release history, license metadata, and daily star velocity.",
  },
  {
    name: "Hacker News",
    description: "Show HN product launches and technical AI discussions cross-linked directly to their source repositories.",
  },
  {
    name: "Hugging Face",
    description: "Interactive AI Spaces you can open immediately alongside Hugging Face Daily Papers and model demos.",
  },
] as const;

export function LandingPage({
  highlights,
  shippedFeed,
  radarItems = [],
}: {
  highlights?: FrontPageHighlights;
  shippedFeed?: HeroShippedFeed;
  radarItems?: RadarItem[];
}) {
  const [activeAudience, setActiveAudience] = useState<HeroAudience>("developers");
  const audienceTabs: { id: HeroAudience; label: string }[] = [
    { id: "developers", label: "Developers" },
    { id: "marketers", label: "Marketing" },
    { id: "founders", label: "Founders" },
    { id: "creators", label: "Creators" },
    { id: "researchers", label: "Researchers" },
    { id: "designers", label: "Designers" },
    { id: "hackers", label: "Hackers" },
  ];
  const updatedLabel = formatDisplayDate(highlights?.updatedDate);

  return (
    <main className="marketing-shell" id="main-content">
      <SiteHeader variant="marketing" />

      <section className="landing-hero">
        <header className="hero-masthead">
          <div className="hero-masthead-topline">
            <span>
              {updatedLabel ? `Daily Edition · ${updatedLabel}` : "Daily Field Edition"} · Public Observatory
            </span>
            <span>
              {highlights
                ? `${highlights.totalApps} live apps · ${highlights.totalRepos} repos & papers · Zero sign-up`
                : "Free · Zero sign-up required"}
            </span>
          </div>
          <div className="hero-masthead-headline-row">
            <h1>See what’s emerging. Understand what matters.</h1>
            <p className="hero-masthead-sub">
              Discover emerging AI products, useful open-source projects, and important technology shifts. Follow the signals, explore what’s gaining momentum, and investigate the original sources.
            </p>
          </div>
        </header>

        <div
          className="hero-audience-tabs"
          role="tablist"
          aria-label="Filter both hero panels by audience"
          style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}
        >
          {audienceTabs.map((tab) => {
            const active = activeAudience === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveAudience(tab.id)}
                style={{
                  minHeight: 36,
                  padding: "7px 12px",
                  border: `1px solid ${active ? "var(--accent-border)" : "var(--line)"}`,
                  borderRadius: "var(--radius-control)",
                  background: active ? "var(--accent-soft)" : "var(--surface-subtle)",
                  color: active ? "var(--accent-dark)" : "var(--ink)",
                  font: "inherit",
                  fontSize: 13,
                  fontWeight: active ? 700 : 600,
                  cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="hero-broadsheet-grid">
          {shippedFeed ? (
            <HeroLaunchRadar feed={shippedFeed} radarItems={radarItems} activeAudience={activeAudience} />
          ) : null}

          <HeroRadarPreview feed={shippedFeed} activeAudience={activeAudience} />
        </div>
      </section>

      <section className="purpose-strip" aria-label="Core purpose">
        <strong>One place to spot what’s new. The sources to verify what matters.</strong>
        <p>
          Follow launches, compare emerging projects, and inspect public evidence before deciding what deserves your attention.
        </p>
      </section>

      <section className="audience-section" id="who-its-for">
        <div className="section-heading">
          <h2>Explore through the lens of your work.</h2>
          <p>Whether you build, research, create, design, or grow a business, find relevant signals without losing access to the original sources.</p>
        </div>
        <div className="audience-list">
          {audiences.map((item) => (
            <article className="audience-row" key={item.id}>
              <div className="audience-row-title">
                <h3>{item.title}</h3>
                <strong>{item.question}</strong>
              </div>
              <p>{item.description}</p>
              <div className="audience-row-links">
                <Link className="text-link" href={`/tools?audience=${item.id}`}>
                  Live apps <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
                <Link className="text-link" href={`/dashboard?audience=${item.id}`}>
                  {item.cta} <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="process-section" id="how-it-works">
        <div className="process-intro">
          <h2>From discovery to informed decisions.</h2>
          <p>
            We collect public signals and connect them to the repositories, discussions, papers, and live demos where you can verify them.
          </p>
          <div className="process-intro-links">
            <Link className="text-link" href="/dashboard">
              Open Open-Source Radar <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <Link className="text-link" href="/tools">
              Browse Live Apps &amp; Demos <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <ol className="process-steps">
          <li className="process-step">
            <h3>Separate live apps from code &amp; papers</h3>
            <p>Browse verified browser-runnable products in Live Apps &amp; Demos, and open-source repositories, agent tooling, and HF papers in Open-Source Radar.</p>
          </li>
          <li className="process-step">
            <h3>Track real momentum &amp; verifiable metadata</h3>
            <p>Inspect license status, release recency, cross-source mentions, and daily snapshot star velocity right on each card.</p>
          </li>
          <li className="process-step">
            <h3>Filter by role, compare, or subscribe</h3>
            <p>Switch perspectives, compare up to four projects side by side, keep a local shortlist, or follow updates via RSS.</p>
          </li>
        </ol>
      </section>

      <section className="sources-section">
        <div className="section-heading">
          <h2>Built from public information.</h2>
          <p>Every entry links back to its original source so you can verify claims directly.</p>
        </div>
        <div className="source-band">
          {sources.map((source) => (
            <article className="source-item" key={source.name}>
              <h3>{source.name}</h3>
              <p>{source.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="honesty-section">
        <div className="honesty-icon" aria-hidden="true">
          <BookOpenCheck size={19} />
        </div>
        <div>
          <h2>A signal is not a recommendation.</h2>
          <p>
            Stars and discussion volume do not prove software quality, security, or customer demand. Use the radar to surface leads, then inspect the repository, license, and code yourself.
          </p>
        </div>
      </section>

      <section className="final-cta">
        <div>
          <h2>See what is worth exploring today.</h2>
          <p>Try verified live apps &amp; demos, explore open-source breakouts, or inspect daily star velocity.</p>
        </div>
        <div className="landing-actions">
          <Link className="button-primary" href="/tools">
            Live Apps &amp; Demos <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link className="button-secondary" href="/dashboard">
            Open-Source Radar
          </Link>
        </div>
      </section>

      <footer className="marketing-footer">
        <Link className="footer-brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            <Radio size={15} />
          </span>
          AI Tech Radar
        </Link>
        <span>Public technology discovery with verifiable source context.</span>
        <div className="marketing-footer-links">
          <a href="mailto:cosmicsoul1998@gmail.com">
            <Mail size={14} aria-hidden="true" /> cosmicsoul1998@gmail.com
          </a>
          <a href="/rss.xml">RSS Feed</a>
          <a href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">
            Open-source repository <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>
      </footer>
    </main>
  );
}

import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  ExternalLink,
  Radio,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { HeroRadarPreview } from "@/components/landing/hero-radar-preview";

const audiences = [
  {
    id: "developers",
    title: "Developers",
    question: "Find tools you could actually use.",
    description:
      "Inspect language, license, recent commits, and published releases before adopting a dependency.",
    cta: "Open developer view",
  },
  {
    id: "founders",
    title: "Startup founders",
    question: "Spot capabilities worth validating.",
    description:
      "Notice emerging workflows and problem spaces. Treat signals as research leads, not demand proof.",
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
] as const;

const sources = [
  {
    name: "GitHub",
    description: "Open-source repositories, release history, license metadata, and recent push activity.",
  },
  {
    name: "Hacker News",
    description: "Technical launches and practitioner discussions linked directly to their threads.",
  },
  {
    name: "Hugging Face",
    description: "Interactive AI Spaces and model demos you can open and test immediately.",
  },
] as const;

export function LandingPage() {
  return (
    <main className="marketing-shell" id="main-content">
      <SiteHeader variant="marketing" />

      <section className="landing-hero">
        <div className="landing-hero-copy">
          <h1>Tech worth a closer look.</h1>
          <p className="landing-lede">
            AI Tech Radar collects open-source AI tools, technical discussions, and working demos in one workspace. Inspect the source evidence first, then decide what deserves your time.
          </p>
          <div className="landing-actions">
            <Link className="button-primary" href="/dashboard">
              Explore discoveries <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <a className="button-secondary" href="#how-it-works">
              How it works
            </a>
          </div>
          <p className="landing-trust-line">
            <span>Public sources</span>
            <span>Original links preserved</span>
            <span>Free, no account required</span>
          </p>
        </div>

        <HeroRadarPreview />
      </section>

      <section className="purpose-strip" aria-label="Core purpose">
        <strong>Spend less time hunting across feeds. More time verifying what matters.</strong>
        <p>
          One shared discovery workspace with role-based evidence for developers, founders, and technology creators.
        </p>
      </section>

      <section className="audience-section" id="who-its-for">
        <div className="section-heading">
          <h2>One radar, three ways to use it.</h2>
          <p>The underlying sources stay identical. Switch the lens to match what you need to verify.</p>
        </div>
        <div className="audience-list">
          {audiences.map((item) => (
            <article className="audience-row" key={item.id}>
              <div className="audience-row-title">
                <h3>{item.title}</h3>
                <strong>{item.question}</strong>
              </div>
              <p>{item.description}</p>
              <Link className="text-link" href={`/dashboard?audience=${item.id}`}>
                {item.cta} <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="process-section" id="how-it-works">
        <div className="process-intro">
          <h2>Discover, check, decide.</h2>
          <p>
            Public signals are gathered daily with direct links back to each repository, discussion, or demo.
          </p>
          <Link className="text-link" href="/dashboard">
            Open the discovery workspace <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <ol className="process-steps">
          <li className="process-step">
            <h3>Collect public launches and repositories</h3>
            <p>Gather active projects, releases, discussions, and live demos from public feeds.</p>
          </li>
          <li className="process-step">
            <h3>Surface verifiable project metadata</h3>
            <p>Show license status, release tags, recent activity, stars, and source links upfront.</p>
          </li>
          <li className="process-step">
            <h3>Review through your perspective</h3>
            <p>Filter by role or ecosystem, save projects to your local watchlist, and inspect the source.</p>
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
          <p>Open the feed, filter by role or topic, and follow the original source.</p>
        </div>
        <Link className="button-primary" href="/dashboard">
          Explore the radar <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>

      <footer className="marketing-footer">
        <Link className="footer-brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            <Radio size={15} />
          </span>
          AI Tech Radar
        </Link>
        <span>Public technology discovery with verifiable source context.</span>
        <a href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">
          Open-source repository <ExternalLink size={14} aria-hidden="true" />
        </a>
      </footer>
    </main>
  );
}

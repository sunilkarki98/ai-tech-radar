import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  Code2,
  ExternalLink,
  GitBranch,
  Lightbulb,
  MessageSquare,
  Radio,
  Video,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";

const audiences = [
  {
    icon: Code2,
    title: "Developers",
    question: "Find tools you could actually use.",
    description: "Explore libraries, frameworks, AI models and open-source projects. Check their activity, license and releases before adopting them.",
  },
  {
    icon: Lightbulb,
    title: "Startup founders",
    question: "Spot ideas worth validating.",
    description: "Notice new capabilities and problem spaces. Treat them as research leads, not proof that customers will pay.",
  },
  {
    icon: Video,
    title: "Technology creators",
    question: "Find your next research topic.",
    description: "Discover projects, demos, releases and discussions you can investigate before making content.",
  },
];

const sources = [
  { icon: GitBranch, name: "GitHub", description: "Open-source projects, activity and releases." },
  { icon: MessageSquare, name: "Hacker News", description: "Technical discussions and community-shared launches." },
  { icon: Radio, name: "Hugging Face", description: "AI demos and interactive Spaces." },
];

export function LandingPage() {
  return (
    <main className="marketing-shell">
      <SiteHeader variant="marketing" />

      <section className="landing-hero">
        <div className="landing-hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> TECHNOLOGY DISCOVERY, WITH CONTEXT</div>
          <h1>Find technology worth <span>a closer look.</span></h1>
          <p className="landing-lede">
            AI Tech Radar collects useful AI tools, open-source projects, technical discussions and working demos in one place. Discover them, understand the available evidence, then decide what deserves your time.
          </p>
          <div className="landing-actions">
            <Link className="button-primary" href="/dashboard">Explore discoveries <ArrowRight size={16} /></Link>
            <a className="button-secondary" href="#how-it-works">How it works</a>
          </div>
          <div className="landing-trust-line">
            <span><Radio size={14} /> Public sources</span>
            <span><BookOpenCheck size={14} /> Original links</span>
            <span>Free to explore</span>
          </div>
        </div>

        <aside className="hero-visual" aria-label="What you can discover">
          <div className="hero-visual-heading">
            <strong>Inside the radar</strong>
            <span>3 PUBLIC SOURCES</span>
          </div>
          <div className="preview-row">
            <span className="preview-icon"><GitBranch size={18} /></span>
            <div><strong>Open-source projects</strong><p>Libraries, frameworks, models and developer tools.</p></div>
          </div>
          <div className="preview-row">
            <span className="preview-icon"><MessageSquare size={18} /></span>
            <div><strong>Technical discussions</strong><p>What builders are sharing and discussing.</p></div>
          </div>
          <div className="preview-row">
            <span className="preview-icon"><Radio size={18} /></span>
            <div><strong>AI demos and releases</strong><p>Things you can open, inspect and try.</p></div>
          </div>
          <p className="preview-note">A research starting point—not a leaderboard or an automated recommendation.</p>
        </aside>
      </section>

      <section className="purpose-strip">
        <div><span className="purpose-label">THE PURPOSE</span><strong>Spend less time hunting. More time understanding what matters.</strong></div>
        <p>One shared discovery feed, with useful context for developers, founders and technology creators.</p>
      </section>

      <section className="audience-section" id="who-its-for">
        <div className="section-heading">
          <div className="section-kicker">WHO IT HELPS</div>
          <h2>One radar. Three ways to use it.</h2>
          <p>The sources stay the same. Choose the perspective that matches what you are trying to do.</p>
        </div>
        <div className="audience-grid">
          {audiences.map(({ icon: Icon, title, question, description }) => (
            <article className="audience-card" key={title}>
              <div className="audience-icon"><Icon size={19} /></div>
              <h3>{title}</h3>
              <strong>{question}</strong>
              <p>{description}</p>
              <Link className="text-link" href="/dashboard">Explore discoveries <ArrowUpRight size={14} /></Link>
            </article>
          ))}
        </div>
      </section>

      <section className="process-section" id="how-it-works">
        <div className="process-intro">
          <div className="section-kicker">HOW IT WORKS</div>
          <h2>Discover. Check. Decide.</h2>
          <p>We collect public signals and keep the source links visible. You inspect the evidence and make the call.</p>
          <Link className="text-link" href="/dashboard">Open the discovery workspace <ArrowUpRight size={14} /></Link>
        </div>
        <div className="process-steps">
          <article className="process-step"><span className="step-number">01</span><div><h3>Collect</h3><p>Find projects, releases, discussions and demos from public sources.</p></div></article>
          <article className="process-step"><span className="step-number">02</span><div><h3>Add context</h3><p>Show available facts such as activity, license, stars and release details.</p></div></article>
          <article className="process-step"><span className="step-number">03</span><div><h3>Explore and verify</h3><p>Choose a perspective, open the original source and decide what to investigate.</p></div></article>
        </div>
      </section>

      <section className="sources-section">
        <div className="section-heading">
          <div className="section-kicker">DATA SOURCES</div>
          <h2>Built from public information.</h2>
          <p>Every discovery links back to where it came from.</p>
        </div>
        <div className="source-grid">
          {sources.map(({ icon: Icon, name, description }) => (
            <article className="source-card" key={name}><Icon size={19} /><div><h3>{name}</h3><p>{description}</p></div></article>
          ))}
        </div>
      </section>

      <section className="honesty-section">
        <div className="honesty-icon"><BookOpenCheck size={19} /></div>
        <div><div className="section-kicker">IMPORTANT</div><h2>A signal is not a recommendation.</h2><p>Stars and discussion activity do not prove software quality, security or customer demand. Use the radar to find leads, then check the project, test the demo and validate the problem yourself.</p></div>
      </section>

      <section className="final-cta">
        <div><div className="section-kicker">READY TO EXPLORE?</div><h2>See what is worth a closer look.</h2><p>Open the feed. Search. Follow the original source.</p></div>
        <Link className="button-primary" href="/dashboard">Explore the radar <ArrowRight size={16} /></Link>
      </section>

      <footer className="marketing-footer">
        <Link className="footer-brand" href="/"><span className="brand-mark"><Radio size={15} /></span>AI Tech Radar</Link>
        <span>Technology discovery with context.</span>
        <a href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">Open-source project <ExternalLink size={13} /></a>
      </footer>
    </main>
  );
}
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  Code2,
  Compass,
  ExternalLink,
  GitBranch,
  Lightbulb,
  MessageSquare,
  Radio,
  SearchCheck,
  Sparkles,
  Video,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";

const audiences = [
  {
    icon: Code2,
    title: "Developers",
    question: "Could I use this in a real project?",
    description:
      "Explore libraries, frameworks, models and open-source tools. Check language, licensing, maintenance activity and releases before adopting anything.",
  },
  {
    icon: Lightbulb,
    title: "Startup founders",
    question: "Could this point to an opportunity?",
    description:
      "Notice emerging capabilities and adjacent problem spaces. Use technology signals as research leads—not as proof that customers want a product.",
  },
  {
    icon: Video,
    title: "Technology creators",
    question: "Is this worth researching or explaining?",
    description:
      "Find original projects, release information, discussions and demos that you can inspect and test before publishing.",
  },
];

const sources = [
  {
    icon: GitBranch,
    name: "GitHub",
    description: "Repositories, project activity, licenses, stars, forks and published releases.",
  },
  {
    icon: MessageSquare,
    name: "Hacker News",
    description: "Community discussions and links to new tools, ideas and technical launches.",
  },
  {
    icon: Sparkles,
    name: "Hugging Face",
    description: "AI demos and Spaces discovered through task-related tags.",
  },
];

const steps = [
  {
    number: "01",
    title: "Collect public signals",
    description:
      "The collector checks public technology sources for projects, releases, discussions and demos.",
  },
  {
    number: "02",
    title: "Add useful context",
    description:
      "Each discovery keeps its original link and available facts, such as activity, license, release date and community discussion.",
  },
  {
    number: "03",
    title: "Explore through your lens",
    description:
      "Switch between developer, founder and creator perspectives to see which evidence is relevant to your next question.",
  },
  {
    number: "04",
    title: "Verify before acting",
    description:
      "Open the original source. The radar helps you decide what to investigate; it does not make the decision for you.",
  },
];

export function LandingPage() {
  return (
    <main className="marketing-shell">
      <SiteHeader variant="marketing" />

      <section className="landing-hero">
        <div className="landing-hero-copy">
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            TECHNOLOGY DISCOVERY, WITH CONTEXT
          </div>
          <h1>
            Know what&apos;s emerging.
            <span>Understand why it matters.</span>
          </h1>
          <p className="landing-lede">
            AI Tech Radar brings useful AI tools, open-source projects,
            technical discussions and working demos into one place—so you can
            find what deserves a closer look.
          </p>
          <div className="landing-actions">
            <Link className="button-primary" href="/dashboard">
              Explore discoveries <ArrowRight size={17} />
            </Link>
            <a className="button-secondary" href="#how-it-works">
              See how it works
            </a>
          </div>
          <div className="landing-trust-line">
            <span><Radio size={14} /> Automated public-source collection</span>
            <span><BookOpenCheck size={14} /> Original sources kept visible</span>
            <span><Compass size={14} /> Free to explore</span>
          </div>
        </div>

        <div className="hero-visual" aria-label="A simple illustration of the discovery process">
          <div className="visual-topline">
            <span>THE RADAR</span>
            <span><span className="visual-live-dot" /> SOURCE-LED</span>
          </div>
          <div className="radar-orbit radar-orbit-one" />
          <div className="radar-orbit radar-orbit-two" />
          <div className="radar-orbit radar-orbit-three" />
          <div className="radar-core"><Radio size={28} strokeWidth={1.6} /></div>
          <span className="radar-point point-one" />
          <span className="radar-point point-two" />
          <span className="radar-point point-three" />
          <div className="visual-label visual-label-top">
            <GitBranch size={14} /> OPEN-SOURCE PROJECTS
          </div>
          <div className="visual-label visual-label-right">
            <MessageSquare size={14} /> TECH DISCUSSIONS
          </div>
          <div className="visual-label visual-label-bottom">
            <Sparkles size={14} /> AI DEMOS & RELEASES
          </div>
          <div className="visual-footnote">
            <span>Discover</span><i /><span>Understand</span><i /><span>Verify</span>
          </div>
        </div>
      </section>

      <section className="purpose-strip" aria-label="What AI Tech Radar is">
        <div>
          <span className="purpose-label">WHAT IT IS</span>
          <strong>A research starting point for technology worth exploring.</strong>
        </div>
        <p>
          Not another popularity leaderboard. Not an AI-generated verdict.
          A structured way to discover projects and inspect the evidence behind them.
        </p>
      </section>

      <section className="audience-section" id="who-its-for">
        <div className="section-heading">
          <div className="section-kicker">BUILT AROUND YOUR NEXT QUESTION</div>
          <h2>One radar. Three perspectives.</h2>
          <p>
            The discoveries come from one shared engine. The perspective changes
            what you should pay attention to.
          </p>
        </div>
        <div className="audience-grid">
          {audiences.map((audience) => {
            const Icon = audience.icon;
            return (
              <article className="audience-card" key={audience.title}>
                <div className="audience-icon"><Icon size={20} strokeWidth={1.7} /></div>
                <h3>{audience.title}</h3>
                <strong>{audience.question}</strong>
                <p>{audience.description}</p>
                <Link href="/dashboard" className="text-link">
                  Explore with this perspective <ArrowUpRight size={15} />
                </Link>
              </article>
            );
          })}
        </div>
      </section>

      <section className="process-section" id="how-it-works">
        <div className="process-intro">
          <div className="section-kicker">HOW IT WORKS</div>
          <h2>From scattered signals to a useful shortlist.</h2>
          <p>
            The job is not to tell you what to think. It is to make it easier
            to spot something interesting, understand what is known, and follow
            the evidence yourself.
          </p>
          <Link className="text-link" href="/dashboard">
            Open the discovery workspace <ArrowUpRight size={15} />
          </Link>
        </div>
        <div className="process-steps">
          {steps.map((step) => (
            <article className="process-step" key={step.number}>
              <span className="step-number">{step.number}</span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="sources-section">
        <div className="section-heading">
          <div className="section-kicker">WHERE DISCOVERIES COME FROM</div>
          <h2>Public signals. Original sources.</h2>
          <p>Every result links back to the platform where it was found.</p>
        </div>
        <div className="source-grid">
          {sources.map((source) => {
            const Icon = source.icon;
            return (
              <article className="source-card" key={source.name}>
                <Icon size={19} />
                <div>
                  <h3>{source.name}</h3>
                  <p>{source.description}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="honesty-section">
        <div className="honesty-icon"><SearchCheck size={21} /></div>
        <div>
          <div className="section-kicker">A NOTE ON TRUST</div>
          <h2>A signal is not a recommendation.</h2>
          <p>
            Stars and discussion activity do not prove software quality,
            security, customer demand or market opportunity. Scores are only
            sorting hints. Check the license, test the demo, inspect the release
            and validate the problem before making a decision.
          </p>
        </div>
      </section>

      <section className="final-cta">
        <div>
          <div className="section-kicker">START EXPLORING</div>
          <h2>Find your next thing worth looking into.</h2>
          <p>Open the radar, choose your perspective and follow the source.</p>
        </div>
        <Link className="button-primary" href="/dashboard">
          Go to the radar <ArrowRight size={17} />
        </Link>
      </section>

      <footer className="marketing-footer">
        <Link className="footer-brand" href="/">
          <span className="brand-mark"><Radio size={16} /></span>
          AI Tech Radar
        </Link>
        <span>Discover technology with curiosity and evidence.</span>
        <a href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">
          View the open-source project <ExternalLink size={13} />
        </a>
      </footer>
    </main>
  );
}
import Link from "next/link";
import { ArrowUpRight, Github, Radar } from "lucide-react";

type SiteHeaderProps = {
  variant?: "marketing" | "dashboard";
};

export function SiteHeader({ variant = "marketing" }: SiteHeaderProps) {
  const isDashboard = variant === "dashboard";

  return (
    <header className="site-header">
      <Link className="brand" href="/" aria-label="AI Tech Radar home">
        <span className="brand-mark" aria-hidden="true">
          <Radar size={19} strokeWidth={1.8} />
        </span>
        <span className="brand-name">
          AI Tech <span>Radar</span>
        </span>
      </Link>

      {isDashboard ? (
        <nav className="header-nav" aria-label="Dashboard navigation">
          <span className="header-location">Discovery workspace</span>
          <Link className="header-text-link" href="/tools">Tools directory</Link>
          <Link className="header-text-link" href="/">About the radar</Link>
          <Link className="header-text-link" href="/trends">Historical trends</Link>
          <a
            className="github-link"
            href="https://github.com/sunilkarki98/ai-tech-radar"
            target="_blank"
            rel="noreferrer"
          >
            <Github size={15} aria-hidden="true" />
            <span>Source code</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </nav>
      ) : (
        <nav className="header-nav" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#who-its-for">Who it helps</a>
          <Link className="header-text-link" href="/tools">Tools directory</Link>
          <Link className="header-text-link" href="/trends">Project trends</Link>
          <a
            className="github-link"
            href="https://github.com/sunilkarki98/ai-tech-radar"
            target="_blank"
            rel="noreferrer"
          >
            <Github size={15} aria-hidden="true" />
            <span>Open source</span>
          </a>
          <Link className="header-cta" href="/dashboard">
            Explore radar <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </nav>
      )}
    </header>
  );
}

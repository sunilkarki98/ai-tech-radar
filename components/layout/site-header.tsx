"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Github, Radar } from "lucide-react";

type SiteHeaderProps = {
  variant?: "marketing" | "dashboard";
};

export function SiteHeader({ variant = "marketing" }: SiteHeaderProps) {
  const isDashboard = variant === "dashboard";
  const pathname = usePathname() ?? "";

  const isExplore =
    pathname.startsWith("/dashboard") ||
    (pathname.startsWith("/tools/") && !pathname.startsWith("/tools/discovered"));
  const isTools = pathname === "/tools" || pathname.startsWith("/tools/discovered");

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
        <nav className="header-nav" aria-label="Primary navigation">
          <Link
            className={`header-text-link ${isTools ? "is-active" : ""}`}
            href="/tools"
            aria-current={isTools ? "page" : undefined}
          >
            Live Apps &amp; Demos
          </Link>
          <Link
            className={`header-text-link ${isExplore ? "is-active" : ""}`}
            href="/dashboard"
            aria-current={isExplore ? "page" : undefined}
          >
            Open-Source Radar
          </Link>
          <Link className="header-text-link header-secondary-link" href="/">
            About
          </Link>
          <a
            className="github-link"
            href="https://github.com/sunilkarki98/ai-tech-radar"
            target="_blank"
            rel="noreferrer"
          >
            <Github size={15} aria-hidden="true" />
            <span>GitHub</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </nav>
      ) : (
        <nav className="header-nav" aria-label="Main navigation">
          <a className="header-secondary-link" href="#trending-apps">
            Apps &amp; SaaS
          </a>
          <a className="header-secondary-link" href="#trending-repos">
            Open Source
          </a>
          <Link className="header-text-link" href="/dashboard">
            Open-Source Radar
          </Link>
          <a
            className="github-link"
            href="https://github.com/sunilkarki98/ai-tech-radar"
            target="_blank"
            rel="noreferrer"
          >
            <Github size={15} aria-hidden="true" />
            <span>GitHub</span>
          </a>
          <Link className="header-cta" href="/tools">
            Live Apps &amp; Demos <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </nav>
      )}
    </header>
  );
}

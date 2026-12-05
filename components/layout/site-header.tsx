"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Github, Radar } from "lucide-react";
import type { AudienceFilter } from "@/types/radar";

type SiteHeaderProps = {
  variant?: "marketing" | "dashboard";
  audience?: AudienceFilter;
};

export function SiteHeader({ variant = "marketing", audience = "all" }: SiteHeaderProps) {
  const isMarketing = variant === "marketing";
  const pathname = usePathname() ?? "";

  const isHome = pathname === "/";
  const isNews = pathname.startsWith("/news");
  const isExplore =
    pathname.startsWith("/dashboard") ||
    (pathname.startsWith("/tools/") && !pathname.startsWith("/tools/discovered"));
  const isTools = pathname === "/tools" || pathname.startsWith("/tools/discovered");

  const audienceSuffix = audience && audience !== "all" ? `?audience=${audience}` : "";
  const toolsHref = `/tools${audienceSuffix}`;
  const dashboardHref = `/dashboard${audienceSuffix}`;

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

      <nav className="header-nav" aria-label="Primary navigation">
        <Link
          className={`header-text-link header-secondary-link ${isHome ? "is-active" : ""}`}
          href="/"
          aria-current={isHome ? "page" : undefined}
        >
          Overview
        </Link>
        <Link
          className={`${isMarketing ? "header-cta" : "header-text-link"} ${!isMarketing && isTools ? "is-active" : ""}`}
          href={toolsHref}
          aria-current={isTools ? "page" : undefined}
        >
          <span>Live Apps &amp; Demos</span>
          {isMarketing && <ArrowUpRight size={14} aria-hidden="true" />}
        </Link>
        <Link
          className={`header-text-link ${isExplore ? "is-active" : ""}`}
          href={dashboardHref}
          aria-current={isExplore ? "page" : undefined}
        >
          Open-Source Radar
        </Link>
        <Link
          className={`header-text-link ${isNews ? "is-active" : ""}`}
          href="/news"
          aria-current={isNews ? "page" : undefined}
        >
          News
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
    </header>
  );
}

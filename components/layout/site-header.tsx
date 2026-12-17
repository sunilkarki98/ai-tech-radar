"use client";

import Link from "next/link";
import type { AudienceFilter } from "@/types/radar";

export type ActiveSitePage = "explore" | "trending" | "workflows" | "news" | "watchlist";

type SiteHeaderProps = {
  variant?: "marketing" | "dashboard";
  audience?: AudienceFilter;
  activePage?: ActiveSitePage | null;
};

export function SiteHeader({ variant = "marketing", activePage }: SiteHeaderProps) {
  const currentPage = activePage !== undefined ? activePage : variant === "marketing" ? undefined : "explore";
  const isNews = currentPage === "news";
  const isWatchlist = currentPage === "watchlist";
  const isExplore = currentPage === "explore";
  const isTrending = currentPage === "trending";

  return (
    <header className="site-header">
      <Link className="brand" href="/" aria-label="AI Tech Radar home">
        <span className="brand-name">
          AI Tech <span>Radar</span>
        </span>
      </Link>

      <nav className="header-nav" aria-label="Primary navigation">
        <Link
          className={`header-text-link ${isExplore ? "is-active" : ""}`}
          href="/explore"
          aria-current={isExplore ? "page" : undefined}
        >
          Explore
        </Link>
        <Link
          className={`header-text-link ${isTrending ? "is-active" : ""}`}
          href="/trending"
          aria-current={isTrending ? "page" : undefined}
        >
          Trending
        </Link>
        <Link
          className={`header-text-link ${isNews ? "is-active" : ""}`}
          href="/news"
          aria-current={isNews ? "page" : undefined}
        >
          News
        </Link>
        <Link
          className={`header-text-link ${isWatchlist ? "is-active" : ""}`}
          href="/watchlist"
          aria-current={isWatchlist ? "page" : undefined}
        >
          Toolkit
        </Link>
      </nav>
    </header>
  );
}

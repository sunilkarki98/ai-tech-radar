import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Radio, Search } from "lucide-react";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page is not on the radar. Search AI tools, repos, and models, or browse Explore and Trending.",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="error-page" id="main-content" tabIndex={-1}>
      <div className="error-card">
        <span className="error-kicker not-found-kicker">
          <Radio size={14} aria-hidden="true" /> 404 — off the radar
        </span>
        <h1>This page is not on the radar.</h1>
        <p>
          The link may be old, or the tool may have rotated out of the daily catalog.
          Try searching for it, or start from one of these:
        </p>
        <form action="/explore" method="GET" className="not-found-search" role="search" aria-label="Search AI Tech Radar">
          <label className="not-found-search-field">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Search apps, repos, and models</span>
            <input type="search" name="q" placeholder="Search apps, repos, and models…" />
          </label>
          <button type="submit" className="button-primary">
            Search <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </form>
        <div className="not-found-links">
          <Link className="button-secondary" href="/">Home</Link>
          <Link className="button-secondary" href="/explore">Explore</Link>
          <Link className="button-secondary" href="/trending">Trending</Link>
        </div>
      </div>
    </main>
  );
}

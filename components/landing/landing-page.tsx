"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ExternalLink,
  Mail,
  Radio,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import type { HeroShippedFeed } from "@/lib/hero-launches";
import type { NewsArticle, RadarItem } from "@/types/radar";
import { HeroBroadsheet } from "@/components/landing/hero-broadsheet";
import { formatDisplayDate } from "@/lib/format";
import type { FrontPageHighlights } from "@/lib/front-page";
import type { HeroAudience } from "@/lib/radar-categories";
import { trackRadarEvent } from "@/lib/analytics";

export function LandingPage({
  highlights,
  shippedFeed,
  radarItems = [],
  newsItems = [],
  newsGeneratedAt = null,
}: {
  highlights?: FrontPageHighlights;
  shippedFeed?: HeroShippedFeed;
  radarItems?: RadarItem[];
  newsItems?: NewsArticle[];
  newsGeneratedAt?: string | null;
}) {
  const [activeAudience, setActiveAudience] = useState<HeroAudience>("developers");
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
            <h1>Find AI tools and projects worth a closer look.</h1>
            <p className="hero-masthead-sub">
              Browse newly collected apps, open-source projects, research papers, and technology discussions. Check activity signals and original sources, then save projects to follow.
            </p>
          </div>
        </header>

        <div id="radar-explorer">
          <HeroBroadsheet
            shippedFeed={shippedFeed}
            radarItems={radarItems}
            newsItems={newsItems}
            newsGeneratedAt={newsGeneratedAt}
            activeAudience={activeAudience}
            onAudienceChange={(audience) => {
              trackRadarEvent("filter_audience", { audience, placement: "homepage" });
              setActiveAudience(audience);
            }}
          />
        </div>
      </section>

      <section className="landing-guide" aria-label="Explore and verify">
        <p className="landing-guide-promise">
          <strong>Discover new work. Check the original sources before deciding what to use.</strong>
          <span>Activity signals show momentum, not quality.</span>
        </p>
        <nav className="landing-guide-links" aria-label="Explore AI Tech Radar">
          <Link className="text-link" href="/explore?type=repos">
            Repositories <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
          <Link className="text-link" href="/explore?type=apps">
            Apps &amp; demos <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
          <Link className="text-link" href="/methodology">
            Sources &amp; scoring <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </nav>
        <p className="landing-guide-sources">
          Sources include GitHub, Hacker News, Hugging Face, and daily papers.
        </p>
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

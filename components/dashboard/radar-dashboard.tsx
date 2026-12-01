"use client";

import {
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Code2,
  Compass,
  Lightbulb,
  Search,
  SlidersHorizontal,
  Video,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import Link from "next/link";
import { DiscoveryCard } from "@/components/discoveries/discovery-card";
import { SiteHeader } from "@/components/layout/site-header";
import type { AudienceFilter, RadarItem, RadarReport } from "@/types/radar";

interface RadarDashboardProps {
  initialReport: RadarReport | null;
}

const audienceOptions: {
  id: AudienceFilter;
  label: string;
  shortLabel: string;
  description: string;
  icon: typeof Code2;
}[] = [
  {
    id: "all",
    label: "All discoveries",
    shortLabel: "Everything",
    description:
      "A combined feed of projects, releases, technical discussions and AI demos. Use a perspective to focus the evidence.",
    icon: Compass,
  },
  {
    id: "developers",
    label: "For developers",
    shortLabel: "Developers",
    description:
      "Focus on implementation clues: language, license, maintenance activity, open issues and published releases.",
    icon: Code2,
  },
  {
    id: "founders",
    label: "For startup founders",
    shortLabel: "Founders",
    description:
      "Explore technology themes, project positioning and community attention as research leads—not proof of demand.",
    icon: Lightbulb,
  },
  {
    id: "creators",
    label: "For tech creators",
    shortLabel: "Creators",
    description:
      "Find original project pages, demos, release notes and discussions to inspect before planning coverage.",
    icon: Video,
  },
];

type SortOption = "signal" | "recent" | "engagement" | "name";

function sortValue(item: RadarItem, sort: SortOption) {
  if (sort === "recent") {
    return Date.parse(item.updated ?? item.pushed_at ?? item.published_at ?? "") || 0;
  }
  if (sort === "engagement") {
    return item.stars ?? item.points ?? item.likes ?? 0;
  }
  return item.score ?? -1;
}

function searchableText(item: RadarItem) {
  return [
    item.title,
    item.description,
    item.category,
    item.language,
    item.license,
    ...(item.topics ?? []),
    ...(item.tags ?? []),
    ...(item.audience_evidence?.developers ?? []),
    ...(item.audience_evidence?.founders ?? []),
    ...(item.audience_evidence?.creators ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function formatCount(value: number) {
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function RadarDashboard({ initialReport }: RadarDashboardProps) {
  const [audience, setAudience] = useState<AudienceFilter>("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<SortOption>("signal");

  const items = useMemo(() => initialReport?.items ?? [], [initialReport]);
  const categories = useMemo(
    () => [...new Set(items.map((item) => item.category).filter(Boolean))].sort(),
    [items],
  );

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const result = items.filter((item) => {
      const matchesCategory = category === "all" || item.category === category;
      const matchesQuery = !normalizedQuery || searchableText(item).includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    });

    return result.sort((a, b) => {
      if (sort === "name") return a.title.localeCompare(b.title);
      const first = sortValue(a, sort);
      const second = sortValue(b, sort);
      return second - first;
    });
  }, [items, category, query, sort]);

  const groupedItems = useMemo(() => {
    const groups = new Map<string, RadarItem[]>();
    for (const item of filteredItems) {
      const key = item.category || "Other discoveries";
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    return [...groups.entries()];
  }, [filteredItems]);

  const selectedAudience =
    audienceOptions.find((option) => option.id === audience) ?? audienceOptions[0];
  const SelectedIcon = selectedAudience.icon;
  const scoredCount = items.filter((item) => typeof item.score === "number").length;

  function resetFilters() {
    setQuery("");
    setCategory("all");
    setSort("signal");
  }

  return (
    <main className="dashboard-shell">
      <SiteHeader variant="dashboard" />

      <section className="workspace-heading">
        <div>
          <div className="breadcrumb">
            <span>AI TECH RADAR</span><span>/</span><strong>DISCOVERY WORKSPACE</strong>
          </div>
          <div className="section-kicker">THE DISCOVERY FEED</div>
          <h1>Explore what&apos;s happening in technology.</h1>
          <p className="workspace-lede">
            This is the working feed: AI-related open-source projects,
            published releases, technical discussions and demos collected from
            public sources. It helps you find leads to investigate—not ready-made
            recommendations.
          </p>
        </div>
        <div className="report-stamp">
          <span className="report-stamp-label">LATEST REPORT</span>
          <strong>{initialReport?.date ?? "Not available"}</strong>
          <span className="report-stamp-status">
            {initialReport
              ? initialReport.sources_unavailable.length === 0
                ? <><CheckCircle2 size={14} /> All configured sources responded</>
                : <>{initialReport.sources_unavailable.length} source(s) unavailable</>
              : "Report could not be loaded"}
          </span>
        </div>
      </section>

      <section className="dashboard-explainer" aria-label="How to use this workspace">
        <div className="explainer-intro">
          <span className="explainer-icon"><Compass size={18} /></span>
          <div>
            <strong>What am I looking at?</strong>
            <p>
              Each card is a discovery lead from a public source. The radar
              collects available facts and links; it does not verify quality,
              security, usefulness or market demand.
            </p>
          </div>
        </div>
        <div className="explainer-steps">
          <span><b>1</b> Choose a perspective</span>
          <ArrowRight size={14} />
          <span><b>2</b> Review the evidence</span>
          <ArrowRight size={14} />
          <span><b>3</b> Verify at the source</span>
        </div>
      </section>

      <section className="dashboard-stats" aria-label="Latest report summary">
        <div className="dashboard-stat">
          <span className="stat-label">Unique discoveries</span>
          <strong>{initialReport ? formatCount(initialReport.total) : "—"}</strong>
          <span className="stat-note">Across configured public sources</span>
        </div>
        <div className="dashboard-stat">
          <span className="stat-label">Discovery streams</span>
          <strong>{initialReport ? initialReport.sections.length : "—"}</strong>
          <span className="stat-note">Project, discussion and demo feeds</span>
        </div>
        <div className="dashboard-stat">
          <span className="stat-label">Repository signals</span>
          <strong>{initialReport ? formatCount(scoredCount) : "—"}</strong>
          <span className="stat-note">GitHub items with a sorting score</span>
        </div>
      </section>

      <section className="workspace-section" id="discoveries">
        <div className="workspace-section-heading">
          <div>
            <div className="section-kicker">MAKE THE FEED RELEVANT</div>
            <h2>What are you exploring for?</h2>
            <p>Select a lens to see the evidence that matters to your next step.</p>
          </div>
          <span className="workspace-count">
            {filteredItems.length} {filteredItems.length === 1 ? "result" : "results"}
          </span>
        </div>

        <div className="audience-tabs" role="group" aria-label="Discovery perspective">
          {audienceOptions.map((option) => {
            const Icon = option.icon;
            const selected = audience === option.id;
            return (
              <button
                key={option.id}
                type="button"
                className={`audience-tab ${selected ? "is-active" : ""}`}
                aria-pressed={selected}
                onClick={() => setAudience(option.id)}
              >
                <Icon size={17} strokeWidth={1.8} />
                <span>{option.shortLabel}</span>
              </button>
            );
          })}
        </div>

        <div className="selected-perspective">
          <span className="selected-perspective-icon"><SelectedIcon size={18} /></span>
          <div>
            <strong>{selectedAudience.label}</strong>
            <p>{selectedAudience.description}</p>
          </div>
        </div>

        <div className="filter-bar">
          <label className="dashboard-search">
            <Search size={17} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search projects, descriptions or topics"
              aria-label="Search discoveries"
            />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>
                <X size={15} />
              </button>
            )}
          </label>

          <label className="dashboard-select">
            <SlidersHorizontal size={15} />
            <select
              aria-label="Filter by discovery source"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="all">All discovery types</option>
              {categories.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>

          <label className="dashboard-select">
            <ArrowDownUp size={15} />
            <select
              aria-label="Sort discoveries"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortOption)}
            >
              <option value="signal">Radar signal</option>
              <option value="recent">Most recently updated</option>
              <option value="engagement">Community activity</option>
              <option value="name">Name A–Z</option>
            </select>
          </label>
        </div>

        {(query || category !== "all" || sort !== "signal") && (
          <div className="filter-summary">
            <span>Filters are applied to the same shared discovery feed.</span>
            <button type="button" onClick={resetFilters}>Clear filters <X size={13} /></button>
          </div>
        )}

        {!initialReport ? (
          <div className="dashboard-empty">
            <Search size={22} />
            <h3>The latest report is not available.</h3>
            <p>Try again later or inspect the public repository and its collection workflow.</p>
            <a href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">
              Open source repository <ArrowUpRight size={14} />
            </a>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="dashboard-empty">
            <Search size={22} />
            <h3>No discoveries match those filters.</h3>
            <p>Try a broader search or clear the filters to see the full feed.</p>
            <button type="button" onClick={resetFilters}>Show all discoveries</button>
          </div>
        ) : (
          <div className="discovery-groups">
            {groupedItems.map(([groupName, groupItems]) => (
              <section className="discovery-group" key={groupName}>
                <div className="discovery-group-heading">
                  <h3>{groupName}</h3>
                  <span>{groupItems.length} {groupItems.length === 1 ? "item" : "items"}</span>
                </div>
                <div className="discovery-grid">
                  {groupItems.map((item) => (
                    <DiscoveryCard
                      audience={audience}
                      item={item}
                      key={item.url}
                      scoreMax={initialReport.score_max}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      <section className="score-explanation">
        <div>
          <div className="section-kicker">UNDERSTANDING THE RADAR SIGNAL</div>
          <h2>Scores help sort. They do not judge.</h2>
          <p>
            GitHub repository scores combine activity, stars, forks and basic
            project completeness, with a penalty for archived or disabled
            repositories. They are only a way to prioritize what to inspect.
            Hacker News and Hugging Face items are shown with their available
            engagement or demo metadata instead.
          </p>
        </div>
        <div className="score-breakdown">
          <span><b>25</b> Recent activity</span>
          <span><b>20</b> Star adoption</span>
          <span><b>10</b> Fork activity</span>
          <span><b>10</b> Project details</span>
          <small>Maximum {initialReport?.score_max ?? 65} points before penalties</small>
        </div>
      </section>

      <footer className="dashboard-footer">
        <span>AI Tech Radar · Discovery workspace</span>
        <Link href="/">Back to what this project is <ArrowUpRight size={13} /></Link>
      </footer>
    </main>
  );
}
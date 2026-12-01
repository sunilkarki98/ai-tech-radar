"use client";

import { ArrowDownUp, ArrowUpRight, CheckCircle2, Code2, Compass, Lightbulb, Search, SlidersHorizontal, Video, X } from "lucide-react";
import { useMemo, useState } from "react";
import Link from "next/link";
import { DiscoveryCard } from "@/components/discoveries/discovery-card";
import { SiteHeader } from "@/components/layout/site-header";
import type { AudienceFilter, RadarItem, RadarReport } from "@/types/radar";
import { getCategoryTone } from "@/lib/category-theme";

interface RadarDashboardProps { initialReport: RadarReport | null; }

const audienceOptions: {
  id: AudienceFilter;
  label: string;
  shortLabel: string;
  description: string;
  icon: typeof Code2;
}[] = [
  { id: "all", label: "All discoveries", shortLabel: "All", description: "Everything collected from the public sources.", icon: Compass },
  { id: "developers", label: "For developers", shortLabel: "Developers", description: "Look at language, license, maintenance and releases before using a project.", icon: Code2 },
  { id: "founders", label: "For startup founders", shortLabel: "Founders", description: "Explore new capabilities and problem spaces. Validate demand separately.", icon: Lightbulb },
  { id: "creators", label: "For technology creators", shortLabel: "Creators", description: "Find projects, demos and discussions worth researching for content.", icon: Video },
];

type SortOption = "signal" | "recent" | "engagement" | "name";

function sortValue(item: RadarItem, sort: SortOption) {
  if (sort === "recent") return Date.parse(item.updated ?? item.pushed_at ?? item.published_at ?? "") || 0;
  if (sort === "engagement") return item.stars ?? item.points ?? item.likes ?? 0;
  return item.score ?? -1;
}

function searchableText(item: RadarItem) {
  return [item.title, item.description, item.readme_summary, item.category, item.language, item.license,
    ...(item.topics ?? []), ...(item.tags ?? []),
    ...(item.audience_evidence?.developers ?? []), ...(item.audience_evidence?.founders ?? []),
    ...(item.audience_evidence?.creators ?? [])].filter(Boolean).join(" ").toLowerCase();
}

function formatCount(value: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function RadarDashboard({ initialReport }: RadarDashboardProps) {
  const [audience, setAudience] = useState<AudienceFilter>("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<SortOption>("signal");

  const items = useMemo(() => initialReport?.items ?? [], [initialReport]);
  const categories = useMemo(() => [...new Set(items.map((item) => item.category).filter(Boolean))].sort(), [items]);

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCategory = category === "all" || item.category === category;
      const matchesQuery = !normalizedQuery || searchableText(item).includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    }).sort((a, b) => {
      if (sort === "name") return a.title.localeCompare(b.title);
      return sortValue(b, sort) - sortValue(a, sort);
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

  const selectedAudience = audienceOptions.find((option) => option.id === audience) ?? audienceOptions[0];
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
          <div className="breadcrumb"><span>AI TECH RADAR</span><span>/</span><strong>DISCOVERIES</strong></div>
          <div className="section-kicker">THE DISCOVERY FEED</div>
          <h1>Find something worth exploring.</h1>
          <p className="workspace-lede">Browse AI projects, open-source tools, technical discussions and demos. Search the feed, choose what matters to you, then open the original source to learn more.</p>
        </div>
        <div className="report-stamp">
          <span className="report-stamp-label">LATEST COLLECTION</span>
          <strong>{initialReport?.date ?? "Unavailable"}</strong>
          <span className="report-stamp-status">{initialReport ? initialReport.sources_unavailable.length === 0 ? <><CheckCircle2 size={13} /> Sources responded</> : <>{initialReport.sources_unavailable.length} source(s) unavailable</> : "Report could not be loaded"}</span>
        </div>
      </section>

      <section className="workspace-section" id="discoveries">
        <div className="workspace-section-heading">
          <div><div className="section-kicker">START HERE</div><h2>What are you looking for?</h2><p>Choose a perspective, or leave it on All to see everything.</p></div>
          <span className="workspace-count">{filteredItems.length} {filteredItems.length === 1 ? "result" : "results"}</span>
        </div>

        <div className="audience-tabs" role="group" aria-label="Discovery perspective">
          {audienceOptions.map((option) => {
            const Icon = option.icon;
            const selected = audience === option.id;
            return <button key={option.id} type="button" className={`audience-tab ${selected ? "is-active" : ""}`} data-audience={option.id} aria-pressed={selected} onClick={() => setAudience(option.id)}><Icon size={16} /><span>{option.shortLabel}</span></button>;
          })}
        </div>
        <div className="selected-perspective" data-audience={audience}><strong><SelectedIcon size={15} /> {selectedAudience.label}</strong><p>{selectedAudience.description}</p></div>

        <div className="filter-bar">
          <label className="dashboard-search"><Search size={17} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tools, projects or topics" aria-label="Search discoveries" />{query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={15} /></button>}</label>
          <label className="dashboard-select"><SlidersHorizontal size={15} /><select aria-label="Filter by source" value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">All sources</option>{categories.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
          <label className="dashboard-select"><ArrowDownUp size={15} /><select aria-label="Sort discoveries" value={sort} onChange={(event) => setSort(event.target.value as SortOption)}><option value="signal">Radar signal</option><option value="recent">Recently updated</option><option value="engagement">Community activity</option><option value="name">Name A–Z</option></select></label>
        </div>

        {(query || category !== "all" || sort !== "signal") && <div className="filter-summary"><span>Showing matching discoveries.</span><button type="button" onClick={resetFilters}>Clear filters <X size={13} /></button></div>}

        {!initialReport ? (
          <div className="dashboard-empty"><Search size={22} /><h3>The latest collection is unavailable.</h3><p>Please try again later, or view the public source repository.</p><a href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">Open source repository <ArrowUpRight size={14} /></a></div>
        ) : filteredItems.length === 0 ? (
          <div className="dashboard-empty"><Search size={22} /><h3>No matching discoveries.</h3><p>Try another search or clear the filters.</p><button type="button" onClick={resetFilters}>Show all discoveries</button></div>
        ) : (
          <div className="discovery-groups">
            {groupedItems.map(([groupName, groupItems]) => <section className="discovery-group" key={groupName} data-tone={getCategoryTone(groupName)}>
              <div className="discovery-group-heading"><h3>{groupName}</h3><span>{groupItems.length} {groupItems.length === 1 ? "item" : "items"}</span></div>
              <div className="discovery-grid">{groupItems.map((item) => <DiscoveryCard audience={audience} item={item} key={item.url} scoreMax={initialReport.score_max} />)}</div>
            </section>)}
          </div>
        )}
      </section>

      <section className="score-explanation">
        <div><div className="section-kicker">ABOUT THE SCORE</div><h2>A sorting hint, not a quality rating.</h2><p>GitHub scores combine recent activity, stars, forks and basic project details. They help order the feed; they do not measure safety, quality or usefulness. Other sources show their available engagement data.</p></div>
        <div className="score-breakdown"><span><b>25</b> Activity</span><span><b>20</b> Stars</span><span><b>10</b> Forks</span><span><b>10</b> Details</span><small>Maximum {initialReport?.score_max ?? 65} before penalties</small></div>
      </section>

      <footer className="dashboard-footer"><span>AI Tech Radar · Discovery workspace</span><Link href="/">What is AI Tech Radar? <ArrowUpRight size={13} /></Link></footer>
    </main>
  );
}
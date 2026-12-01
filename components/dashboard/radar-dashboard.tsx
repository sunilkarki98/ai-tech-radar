import {
  Activity,
  ArrowDownUp,
  ArrowUpRight,
  Code2,
  Compass,
  Lightbulb,
  Search,
  SlidersHorizontal,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { DiscoveryCard } from "@/components/discoveries/discovery-card";
import { SiteHeader } from "@/components/layout/site-header";
import type {
  AudienceFilter,
  AudienceKey,
  RadarItem,
  RadarReport,
} from "@/types/radar";

interface RadarDashboardProps {
  initialReport: RadarReport | null;
}

const audienceOptions: {
  id: AudienceFilter;
  label: string;
  description: string;
  icon: typeof Code2;
}[] = [
  {
    id: "all",
    label: "Everyone",
    description: "One discovery feed, three ways to evaluate it.",
    icon: Compass,
  },
  {
    id: "developers",
    label: "Developers",
    description: "Check the foundations before bringing a tool into a real application.",
    icon: Code2,
  },
  {
    id: "founders",
    label: "Startup founders",
    description: "Spot technologies and problem spaces worth investigating—not unproven market claims.",
    icon: Lightbulb,
  },
  {
    id: "creators",
    label: "Tech creators",
    description: "Find primary sources and useful research starting points for accurate coverage.",
    icon: Video,
  },
];

type SortOption = "signal" | "recent" | "adoption" | "alphabetical";

function sortValue(item: RadarItem, sort: SortOption) {
  if (sort === "recent") {
    return Date.parse(item.updated ?? item.pushed_at ?? item.published_at ?? "") || 0;
  }
  if (sort === "adoption") {
    return item.stars ?? item.points ?? item.likes ?? 0;
  }
  if (sort === "signal") {
    return item.score ?? -1;
  }
  return item.title.toLocaleLowerCase();
}

function formatCount(value: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function searchText(item: RadarItem) {
  return [
    item.title,
    item.description,
    item.category,
    item.language,
    item.license,
    ...(item.topics ?? []),
    ...(item.audience_evidence?.developers ?? []),
    ...(item.audience_evidence?.founders ?? []),
    ...(item.audience_evidence?.creators ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function RadarDashboard({ initialReport }: RadarDashboardProps) {
  const [audience, setAudience] = useState<AudienceFilter>("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<SortOption>("signal");

  const items = initialReport?.items ?? [];
  const categories = useMemo(
    () => [...new Set(items.map((item) => item.category).filter(Boolean))].sort(),
    [items],
  );

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    const filtered = items.filter((item) => {
      const matchesCategory = category === "all" || item.category === category;
      const matchesQuery = !normalizedQuery || searchText(item).includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    });

    return filtered.sort((a, b) => {
      if (sort === "alphabetical") {
        return a.title.localeCompare(b.title);
      }
      const first = sortValue(a, sort);
      const second = sortValue(b, sort);
      return typeof first === "number" && typeof second === "number"
        ? second - first
        : 0;
    });
  }, [items, category, query, sort]);

  const activeAudience = audienceOptions.find((option) => option.id === audience) ?? audienceOptions[0];
  const ActiveAudienceIcon = activeAudience.icon;
  const scoredCount = items.filter((item) => typeof item.score === "number").length;

  function clearFilters() {
    setQuery("");
    setCategory("all");
    setSort("signal");
  }

  return (
    <main className="app-shell">
      <SiteHeader />

      <section className="hero-section">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-pulse" /> Technology discovery, with context</div>
          <h1>Find what&apos;s worth<br /><span>paying attention to.</span></h1>
          <p className="hero-description">
            A continuously refreshed radar for useful AI tools, open-source
            projects and ideas taking shape across the developer ecosystem.
            Less noise. Better starting points.
          </p>
          <div className="hero-actions">
            <a className="primary-action" href="#discoveries">
              Explore discoveries <ArrowDownUp size={16} />
            </a>
            <span className="free-note"><Sparkles size={14} /> Free · Public sources · No account</span>
          </div>
        </div>

        <div className="hero-aside" aria-label="Product principles">
          <div className="aside-orbit"><span /><span /><span /></div>
          <p className="aside-kicker">The signal, not the noise</p>
          <p className="aside-statement">Discover first.<br />Verify at the source.</p>
          <div className="aside-rule" />
          <div className="aside-foot"><Activity size={14} /> Updated automatically</div>
        </div>
      </section>

      <section className="overview-grid" aria-label="Latest report overview">
        <div className="overview-card overview-primary">
          <span className="overview-label">Discoveries in this report</span>
          <strong>{initialReport ? formatCount(initialReport.total) : "—"}</strong>
          <span className="overview-caption">Unique items across all discovery streams</span>
        </div>
        <div className="overview-card">
          <span className="overview-label">Discovery streams</span>
          <strong>{initialReport ? initialReport.sections.length : "—"}</strong>
          <span className="overview-caption">GitHub · Hacker News · Hugging Face</span>
        </div>
        <div className="overview-card">
          <span className="overview-label">Report date</span>
          <strong className="date-value">{initialReport?.date ?? "Unavailable"}</strong>
          <span className="overview-caption">
            {initialReport
              ? initialReport.sources_unavailable.length === 0
                ? "All configured sources responded"
                : `${initialReport.sources_unavailable.length} source(s) unavailable`
              : "Latest report could not be loaded"}
          </span>
        </div>
      </section>

      <section className="discoveries-section" id="discoveries">
        <div className="section-intro">
          <div>
            <div className="section-kicker">The radar feed</div>
            <h2>Discoveries worth a closer look</h2>
            <p>Choose the perspective that matters to you. The underlying discoveries stay the same.</p>
          </div>
          <span className="updated-stamp">
            <span className="status-dot" />
            {initialReport ? `Collected ${initialReport.date}` : "Report unavailable"}
          </span>
        </div>

        <div className="audience-switcher" role="tablist" aria-label="Choose your perspective">
          {audienceOptions.map((option) => {
            const Icon = option.icon;
            const selected = audience === option.id;
            return (
              <button
                aria-selected={selected}
                className={`audience-tab ${selected ? "is-active" : ""}`}
                key={option.id}
                onClick={() => setAudience(option.id)}
                role="tab"
                type="button"
              >
                <Icon size={16} strokeWidth={1.8} />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>

        <div className="perspective-note" role="tabpanel">
          <div className="perspective-icon"><ActiveAudienceIcon size={18} /></div>
          <div>
            <strong>{activeAudience.label === "Everyone" ? "One shared discovery engine" : `A ${activeAudience.label.toLowerCase()} perspective`}</strong>
            <p>{activeAudience.description}</p>
          </div>
        </div>

        <div className="filter-toolbar">
          <label className="search-field">
            <Search size={17} />
            <input
              aria-label="Search discoveries"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search tools, projects, topics…"
              type="search"
              value={query}
            />
            {query && (
              <button aria-label="Clear search" className="clear-search" onClick={() => setQuery("")} type="button">
                <X size={15} />
              </button>
            )}
          </label>

          <label className="select-field">
            <SlidersHorizontal size={15} />
            <select aria-label="Filter by category" onChange={(event) => setCategory(event.target.value)} value={category}>
              <option value="all">All categories</option>
              {categories.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>

          <label className="select-field sort-field">
            <ArrowDownUp size={15} />
            <select aria-label="Sort discoveries" onChange={(event) => setSort(event.target.value as SortOption)} value={sort}>
              <option value="signal">Strongest radar signal</option>
              <option value="recent">Recently updated</option>
              <option value="adoption">Community engagement</option>
              <option value="alphabetical">Name A–Z</option>
            </select>
          </label>
        </div>

        <div className="results-heading">
          <span><strong>{filteredItems.length}</strong> {filteredItems.length === 1 ? "discovery" : "discoveries"}</span>
          {(query || category !== "all" || sort !== "signal") && (
            <button className="reset-filters" onClick={clearFilters} type="button">Reset filters <X size={13} /></button>
          )}
          <span className="results-count">
            {audience === "all" ? "Shared feed" : `Showing ${audience} evidence`}
          </span>
        </div>

        {!initialReport ? (
          <div className="empty-state">
            <div className="empty-icon"><Activity size={22} /></div>
            <h3>The latest report is unavailable</h3>
            <p>The dashboard could not reach the published collector report. Try again later or inspect the source repository.</p>
            <a href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">
              Open repository <ArrowUpRight size={15} />
            </a>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><Search size={22} /></div>
            <h3>No matching discoveries</h3>
            <p>Try another keyword or clear the category filter to widen your search.</p>
            <button className="reset-button" onClick={clearFilters} type="button">Clear filters</button>
          </div>
        ) : (
          <div className="discovery-grid">
            {filteredItems.map((item) => (
              <DiscoveryCard
                audience={audience}
                item={item}
                key={item.url}
                scoreMax={initialReport.score_max}
              />
            ))}
          </div>
        )}
      </section>

      <section className="methodology-section" id="methodology">
        <div className="method-copy">
          <div className="section-kicker">How to read the radar</div>
          <h2>A useful signal is<br /><span>the start of research.</span></h2>
          <p>
            Scores help sort GitHub repositories for inspection. They do not
            claim that a project is safe, high quality, commercially viable or
            right for your use case.
          </p>
        </div>
        <div className="method-details">
          <div className="method-detail">
            <span className="method-index">01</span>
            <div><strong>Activity</strong><p>How recently the repository was updated.</p></div>
            <span className="method-weight">25 pts</span>
          </div>
          <div className="method-detail">
            <span className="method-index">02</span>
            <div><strong>Adoption</strong><p>Community stars, with diminishing returns.</p></div>
            <span className="method-weight">20 pts</span>
          </div>
          <div className="method-detail">
            <span className="method-index">03</span>
            <div><strong>Fork activity</strong><p>A rough signal of hands-on interest.</p></div>
            <span className="method-weight">10 pts</span>
          </div>
          <div className="method-detail">
            <span className="method-index">04</span>
            <div><strong>Completeness</strong><p>Useful project details such as license and topics.</p></div>
            <span className="method-weight">10 pts</span>
          </div>
          <div className="method-footnote">
            <span>Maximum {initialReport?.score_max ?? 65} points</span>
            <span>Archived and disabled projects receive a penalty.</span>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <a className="footer-brand" href="#"><span className="brand-mark"><Compass size={16} /></span> AI Tech Radar</a>
        <p>Built for people who want to explore technology with curiosity and evidence.</p>
        <a className="footer-source" href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">
          Open-source project <ArrowUpRight size={14} />
        </a>
      </footer>
    </main>
  );
}

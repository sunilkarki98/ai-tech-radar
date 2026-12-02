"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Clock3,
  Github,
  MessageSquare,
  Search,
  Sparkles,
  Star,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { formatCompactCount, formatDisplayDate, formatShortDate } from "@/lib/format";
import { getCategoryTone } from "@/lib/category-theme";
import { getProjectSlug } from "@/lib/project-slug";
import type { DiscoveredTool, ToolDiscoveryReport } from "@/types/radar";

type SortMode = "signal" | "updated" | "launched" | "name";

function signalScore(tool: DiscoveredTool) {
  const signals = tool.signals;
  return (
    (signals?.stars ?? 0) +
    (signals?.points ?? 0) +
    3 * (signals?.comments ?? 0)
  );
}

function searchableText(tool: DiscoveredTool) {
  return [
    tool.name,
    tool.description,
    ...tool.categories,
    ...(tool.signals?.topics ?? []),
    ...tool.discovery_sources.map((source) => source.type),
  ].join(" ").toLowerCase();
}

function toolDate(tool: DiscoveredTool) {
  return (
    tool.signals?.updated_at ??
    tool.published_at ??
    tool.repository_created_at ??
    ""
  );
}

function dateRank(value?: string | null) {
  const parsed = Date.parse(value ?? "");
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sourceLabel(tool: DiscoveredTool) {
  const hasGithub = tool.discovery_sources.some((source) => source.type === "github");
  const hasHackerNews = tool.discovery_sources.some((source) => source.type === "hacker_news");
  if (hasGithub && hasHackerNews) return "GitHub + Show HN";
  if (hasHackerNews) return "Show HN";
  return "GitHub";
}

function verificationLabel(tool: DiscoveredTool) {
  return tool.verification.method === "public_product_page_http"
    ? "Public page reachable"
    : "Repository verified";
}

function externalSourceUrl(tool: DiscoveredTool) {
  return (
    tool.source_urls?.find((url) => url.includes("github.com/")) ??
    tool.discovery_sources.find((source) => source.type === "hacker_news")?.url ??
    tool.url
  );
}

export function ToolsDirectory({ report }: { report: ToolDiscoveryReport | null }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All tools");
  const [sort, setSort] = useState<SortMode>("signal");

  const categories = useMemo(
    () =>
      Array.from(new Set(report?.items.flatMap((tool) => tool.categories) ?? [])).sort(
        (a, b) => a.localeCompare(b),
      ),
    [report],
  );

  const visibleItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = (report?.items ?? []).filter((tool) => {
      const matchesCategory = category === "All tools" || tool.categories.includes(category);
      const matchesQuery = !normalizedQuery || searchableText(tool).includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    });

    return filtered.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "updated") return dateRank(toolDate(b)) - dateRank(toolDate(a));
      if (sort === "launched") {
        return dateRank(b.published_at) - dateRank(a.published_at);
      }
      return signalScore(b) - signalScore(a);
    });
  }, [category, query, report, sort]);

  const refreshed = report ? formatDisplayDate(report.generated_at) : null;
  const availableSources = report?.sources.filter((source) => source.status === "available").length ?? 0;

  return (
    <main className="dashboard-shell tools-directory-shell" id="main-content">
      <SiteHeader variant="dashboard" />
      <div className="tools-directory-main">
        <section className="tools-directory-hero" aria-labelledby="tools-title">
          <div className="tools-directory-copy">
            <div className="tools-eyebrow"><Sparkles size={14} aria-hidden="true" /> AUTOMATED TOOL DISCOVERY</div>
            <h1 id="tools-title">Find the tools behind the next wave of AI.</h1>
            <p>
              Explore agent frameworks, model APIs, inference engines, speech systems and developer infrastructure
              discovered from public repositories and launch discussions.
            </p>
            <div className="tools-hero-footnote">
              No manually seeded catalogue. Every entry links back to its discovery source.
            </div>
          </div>

          <div className="tools-directory-stats" aria-label="Discovery feed statistics">
            <div className="tools-stat">
              <strong>{report?.total ?? 0}</strong>
              <span>discovered tools</span>
            </div>
            <div className="tools-stat">
              <strong>{availableSources}</strong>
              <span>active sources</span>
            </div>
            <div className="tools-stat">
              <strong>{refreshed ?? "—"}</strong>
              <span>last feed refresh</span>
            </div>
          </div>
        </section>

        <section className="tools-explorer" aria-label="Search and filter tools">
          <div className="tools-explorer-top">
            <label className="tools-search">
              <Search size={18} aria-hidden="true" />
              <span className="sr-only">Search discovered tools</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search tools, capabilities, frameworks or topics"
              />
            </label>

            <label className="tools-sort">
              <span>Sort by</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as SortMode)}>
                <option value="signal">Source signals</option>
                <option value="updated">Recent activity</option>
                <option value="launched">Launch date</option>
                <option value="name">Name</option>
              </select>
            </label>
          </div>

          <div className="tools-category-filters" aria-label="Filter by category">
            <button
              className={category === "All tools" ? "is-active" : ""}
              type="button"
              onClick={() => setCategory("All tools")}
              aria-pressed={category === "All tools"}
            >
              All tools <span>{report?.total ?? 0}</span>
            </button>
            {categories.map((entry) => {
              const count = report?.items.filter((tool) => tool.categories.includes(entry)).length ?? 0;
              return (
                <button
                  key={entry}
                  className={category === entry ? "is-active" : ""}
                  type="button"
                  onClick={() => setCategory(entry)}
                  aria-pressed={category === entry}
                >
                  {entry} <span>{count}</span>
                </button>
              );
            })}
          </div>
        </section>

        {!report ? (
          <section className="tools-empty-state">
            <h2>Tool discovery is temporarily unavailable</h2>
            <p>The live report could not be loaded. Try again later or inspect the public source repository.</p>
            <a href="https://github.com/sunilkarki98/ai-tech-radar/tree/main/reports" target="_blank" rel="noreferrer">
              View source reports <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </section>
        ) : (
          <>
            <div className="tools-results-heading">
              <div>
                <strong>{visibleItems.length} {visibleItems.length === 1 ? "tool" : "tools"}</strong>
                <span>{category === "All tools" ? " across all categories" : " in " + category}</span>
              </div>
              <span>Ranked by public source signals, not payments.</span>
            </div>

            {visibleItems.length > 0 ? (
              <div className="tools-discovery-grid">
                {visibleItems.map((tool) => {
                  const primaryCategory = tool.categories[0] ?? "Developer tools";
                  const stars = tool.signals?.stars;
                  const points = tool.signals?.points;
                  const comments = tool.signals?.comments;
                  const updateDate = formatShortDate(tool.signals?.updated_at);
                  const launchDate = formatShortDate(tool.published_at);
                  const createdDate = formatShortDate(tool.repository_created_at);
                  const activityLabel = updateDate
                    ? "Updated " + updateDate
                    : launchDate
                      ? "Launched " + launchDate
                      : createdDate
                        ? "Repo created " + createdDate
                        : "Source checked";
                  const tone = getCategoryTone(primaryCategory);

                  return (
                    <article className="tool-discovery-card" key={tool.url}>
                      <div className="tool-card-topline">
                        <span className="tool-card-category" data-tone={tone}>{primaryCategory}</span>
                        <span className="tool-card-verification" title={verificationLabel(tool)}>
                          {verificationLabel(tool)}
                        </span>
                      </div>
                      <h2>
                        <Link href={"/tools/discovered/" + getProjectSlug(tool.name)}>{tool.name}</Link>
                      </h2>
                      <p className="tool-card-description">{tool.description}</p>
                      <div className="tool-card-signals">
                        {typeof stars === "number" && (
                          <span title={stars.toLocaleString() + " GitHub stars"}>
                            <Star size={14} aria-hidden="true" /> {formatCompactCount(stars)} stars
                          </span>
                        )}
                        {typeof points === "number" && (
                          <span title={points.toLocaleString() + " Hacker News points"}>
                            <MessageSquare size={14} aria-hidden="true" /> {formatCompactCount(points)} points
                          </span>
                        )}
                        {typeof comments === "number" && (
                          <span title={comments.toLocaleString() + " comments"}>
                            <MessageSquare size={14} aria-hidden="true" /> {formatCompactCount(comments)} comments
                          </span>
                        )}
                        <span><Clock3 size={14} aria-hidden="true" /> {activityLabel}</span>
                      </div>
                      <div className="tool-card-footer">
                        <span className="tool-card-source">
                          {tool.discovery_sources.some((source) => source.type === "github") && (
                            <span><Github size={13} aria-hidden="true" /> GitHub</span>
                          )}
                          {tool.discovery_sources.some((source) => source.type === "hacker_news") && (
                            <span><MessageSquare size={13} aria-hidden="true" /> Show HN</span>
                          )}
                          <span className="tool-source-label">{sourceLabel(tool)}</span>
                        </span>
                        <div className="tool-card-actions">
                          <Link href={"/tools/discovered/" + getProjectSlug(tool.name)}>Details</Link>
                          <a href={externalSourceUrl(tool)} target="_blank" rel="noreferrer" aria-label={"Open source for " + tool.name}>
                            <ArrowUpRight size={14} aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <section className="tools-empty-state">
                <h2>No tools match this search</h2>
                <p>Try another capability, topic or category.</p>
                <button type="button" onClick={() => { setQuery(""); setCategory("All tools"); }}>
                  Clear filters
                </button>
              </section>
            )}
          </>
        )}

        <p className="tools-discovery-disclaimer">
          A reachable page or public repository confirms a source exists; it is not a product endorsement,
          security review or quality certification. Check permissions, pricing and documentation before adopting a tool.
        </p>
      </div>
    </main>
  );
}

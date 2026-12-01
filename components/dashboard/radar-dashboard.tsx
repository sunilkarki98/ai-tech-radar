"use client";

import {
  ArrowDownUp,
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  Clock3,
  BellRing,
  Code2,
  Compass,
  Lightbulb,
  GitCompareArrows,
  Search,
  SlidersHorizontal,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import Link from "next/link";
import { DiscoveryCard } from "@/components/discoveries/discovery-card";
import { ProjectComparison } from "@/components/compare/project-comparison";
import { SiteHeader } from "@/components/layout/site-header";
import {
  matchesRadarInterests,
  RADAR_INTERESTS,
  usePersonalRadar,
  type RadarInterestId,
} from "@/hooks/use-personal-radar";
import type { AudienceFilter, RadarItem, RadarReport } from "@/types/radar";
import { getCategoryTone } from "@/lib/category-theme";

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
    shortLabel: "All",
    description: "Everything collected from the public sources.",
    icon: Compass,
  },
  {
    id: "developers",
    label: "For developers",
    shortLabel: "Developers",
    description: "Look at language, license, maintenance and releases before using a project.",
    icon: Code2,
  },
  {
    id: "founders",
    label: "For startup founders",
    shortLabel: "Founders",
    description: "Explore new capabilities and problem spaces. Validate demand separately.",
    icon: Lightbulb,
  },
  {
    id: "creators",
    label: "For technology creators",
    shortLabel: "Creators",
    description: "Find projects, demos and discussions worth researching for content.",
    icon: Video,
  },
];

type SortOption = "signal" | "recent" | "engagement" | "name";
type PersonalView = "discover" | "for-you" | "new" | "updates" | "saved";

const agentTypeLabels: Record<string, string> = {
  "Agent skills": "Agent Skills",
  "Agent frameworks": "Frameworks",
  "Agent tools & integrations": "Tools & integrations",
  "MCP servers & integrations": "MCP servers",
  "Agent memory & retrieval": "Memory & retrieval",
  "Agent evaluation & observability": "Evaluation & observability",
};

const MAX_COMPARE_ITEMS = 4;

const personalViews: {
  id: PersonalView;
  label: string;
  icon: typeof Compass;
}[] = [
  { id: "discover", label: "Discover", icon: Compass },
  { id: "for-you", label: "For you", icon: Sparkles },
  { id: "new", label: "New projects", icon: Clock3 },
  { id: "updates", label: "Project updates", icon: BellRing },
  { id: "saved", label: "Saved", icon: Bookmark },
];

function sortValue(item: RadarItem, sort: SortOption) {
  if (sort === "recent") {
    return Date.parse(item.updated ?? item.pushed_at ?? item.published_at ?? "") || 0;
  }
  if (sort === "engagement") return item.stars ?? item.points ?? item.likes ?? 0;
  return item.score ?? -1;
}

function searchableText(item: RadarItem) {
  return [
    item.title,
    item.description,
    item.readme_summary,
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

function formatLastVisit(value: string | null) {
  if (!value) return "We’ll compare future collections with this visit.";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Compared with your previous visit.";
  return `Last visit: ${date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  })}`;
}

export function RadarDashboard({ initialReport }: RadarDashboardProps) {
  const [audience, setAudience] = useState<AudienceFilter>("all");
  const [personalView, setPersonalView] = useState<PersonalView>("discover");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [agentType, setAgentType] = useState("all");
  const [securityType, setSecurityType] = useState("all");
  const [sort, setSort] = useState<SortOption>("signal");
  const [isInterestEditorOpen, setIsInterestEditorOpen] = useState(false);
  const [interestDraft, setInterestDraft] = useState<RadarInterestId[]>([]);
  const [compareUrls, setCompareUrls] = useState<string[]>([]);
  const [isComparisonOpen, setIsComparisonOpen] = useState(false);
  const [compareNotice, setCompareNotice] = useState("");

  const items = useMemo(() => initialReport?.items ?? [], [initialReport]);
  const {
    profile,
    isReady,
    previousVisitAt,
    saveInterests,
    toggleSaved,
    markNewItemsReviewed,
    markSavedUpdateReviewed,
    markSavedUpdatesReviewed,
  } = usePersonalRadar(items);

  const forYouItems = useMemo(() => {
    if (profile.interests.length === 0) return items;
    return items.filter((item) => matchesRadarInterests(item, profile.interests));
  }, [items, profile.interests]);

  const viewItems = useMemo(() => {
    if (personalView === "for-you") return forYouItems;
    if (personalView === "new") return profile.newItems;
    if (personalView === "updates") return [];
    if (personalView === "saved") return profile.savedItems;
    return items;
  }, [forYouItems, items, personalView, profile.newItems, profile.savedItems]);

  const categories = useMemo(
    () => [...new Set(viewItems.filter((item) => !item.agent_ecosystem && !item.security_ecosystem).map((item) => item.category).filter(Boolean))].sort(),
    [viewItems],
  );
  const selectedCompareItems = useMemo(
    () => compareUrls
      .map((url) => items.find((item) => item.url === url))
      .filter((item): item is RadarItem => Boolean(item)),
    [compareUrls, items],
  );
  const agentItems = useMemo(() => viewItems.filter((item) => item.agent_ecosystem), [viewItems]);
  const securityItems = useMemo(() => viewItems.filter((item) => item.security_ecosystem), [viewItems]);

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return viewItems
      .filter((item) => {
        const matchesCategory = category === "all" || item.category === category;
        const matchesAgentType = agentType === "all" || (item.agent_ecosystem && item.agent_type === agentType);
        const matchesSecurityType = securityType === "all" || (item.security_ecosystem && item.security_type === securityType);
        const matchesQuery = !normalizedQuery || searchableText(item).includes(normalizedQuery);
        return matchesCategory && matchesAgentType && matchesSecurityType && matchesQuery;
      })
      .sort((a, b) => {
        if (sort === "name") return a.title.localeCompare(b.title);
        return sortValue(b, sort) - sortValue(a, sort);
      });
  }, [viewItems, category, agentType, securityType, query, sort]);

  const groupedItems = useMemo(() => {
    const groups = new Map<string, RadarItem[]>();
    for (const item of filteredItems) {
      const key = item.security_ecosystem
        ? (item.security_type || "Security tools")
        : item.agent_ecosystem
          ? (item.agent_type || "Agent ecosystem")
          : (item.category || "Other discoveries");
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    return [...groups.entries()];
  }, [filteredItems]);

  const selectedAudience =
    audienceOptions.find((option) => option.id === audience) ?? audienceOptions[0];
  const SelectedIcon = selectedAudience.icon;
  const selectedInterestLabels = RADAR_INTERESTS
    .filter((interest) => profile.interests.includes(interest.id))
    .map((interest) => interest.label);

  function toggleCompare(item: RadarItem) {
    if (compareUrls.includes(item.url)) {
      setCompareUrls((current) => current.filter((url) => url !== item.url));
      setCompareNotice("");
      return;
    }

    if (compareUrls.length >= MAX_COMPARE_ITEMS) {
      setCompareNotice(`You can compare up to ${MAX_COMPARE_ITEMS} projects at a time. Remove one to add another.`);
      return;
    }

    setCompareUrls((current) => [...current, item.url]);
    setCompareNotice("");
  }

  function clearComparison() {
    setCompareUrls([]);
    setCompareNotice("");
    setIsComparisonOpen(false);
  }

  function resetFilters() {
    setQuery("");
    setCategory("all");
    setAgentType("all");
    setSecurityType("all");
    setSort("signal");
  }

  function changePersonalView(view: PersonalView) {
    setPersonalView(view);
    resetFilters();
  }

  function toggleInterest(id: RadarInterestId) {
    setInterestDraft((current) =>
      current.includes(id) ? current.filter((interest) => interest !== id) : [...current, id],
    );
  }

  function applyInterests() {
    saveInterests(interestDraft);
    setPersonalView("for-you");
    setIsInterestEditorOpen(false);
    resetFilters();
  }

  function useAllDiscoveries() {
    setInterestDraft([]);
    saveInterests([]);
    setPersonalView("discover");
    setIsInterestEditorOpen(false);
  }

  const emptyState = personalView === "new"
    ? {
        title: "No new projects to review.",
        description: "Newly discovered projects will appear here after a future collection.",
        action: "Browse discoveries",
      }
    : personalView === "updates"
      ? {
          title: "No saved-project changes yet.",
          description: "When a watched project publishes a new release or has new repository activity, it will appear here.",
          action: "View saved projects",
        }
      : personalView === "saved"
      ? {
          title: "Your watchlist starts here.",
          description: "Save projects you want to try, evaluate or keep an eye on. They’ll stay here on this browser.",
          action: "Find projects to save",
        }
      : personalView === "for-you" && profile.interests.length > 0
        ? {
            title: "No matches for these interests yet.",
            description: "Try adding another topic or explore the full discovery feed.",
            action: "Edit interests",
          }
        : {
            title: "No matching discoveries.",
            description: "Try another search or clear the filters.",
            action: "Show all discoveries",
          };

  return (
    <main className="dashboard-shell">
      <SiteHeader variant="dashboard" />

      <section className="workspace-heading">
        <div>
          <div className="breadcrumb">
            <span>AI TECH RADAR</span><span>/</span><strong>DISCOVERIES</strong>
          </div>
          <div className="section-kicker">THE DISCOVERY FEED</div>
          <h1>Find something worth exploring.</h1>
          <p className="workspace-lede">
            Browse AI projects, open-source tools, technical discussions and demos.
            Search the feed, choose what matters to you, then open the original source to learn more.
          </p>
        </div>
        <div className="report-stamp">
          <span className="report-stamp-label">LATEST COLLECTION</span>
          <strong>{initialReport?.date ?? "Unavailable"}</strong>
          <span className="report-stamp-status">
            {initialReport
              ? initialReport.sources_unavailable.length === 0
                ? <><CheckCircle2 size={13} /> Sources responded</>
                : <>{initialReport.sources_unavailable.length} source(s) unavailable</>
              : "Report could not be loaded"}
          </span>
        </div>
      </section>

      <section className="personal-radar">
        <div className="personal-radar-heading">
          <div>
            <div className="section-kicker">YOUR PERSONAL RADAR</div>
            <h2>Keep track of technology that matters to you.</h2>
            <p>Choose your interests, save useful projects and catch discoveries added since your last visit.</p>
          </div>
          <div className="personal-radar-stats" aria-label="Your radar summary">
            <div className="personal-stat-new">
              <strong>{isReady ? profile.newItems.length : "—"}</strong>
              <span>New to review</span>
            </div>
            <div className="personal-stat-saved">
              <strong>{isReady ? profile.savedItems.length : "—"}</strong>
              <span>Saved projects</span>
            </div>
          </div>
        </div>

        <div className="personal-radar-tabs" role="tablist" aria-label="Personal radar views">
          {personalViews.map((view) => {
            const Icon = view.icon;
            const count = view.id === "new"
              ? profile.newItems.length
              : view.id === "updates"
                ? profile.savedProjectUpdates.length
                : view.id === "saved"
                  ? profile.savedItems.length
                  : null;
            return (
              <button
                key={view.id}
                type="button"
                role="tab"
                aria-selected={personalView === view.id}
                className={`personal-radar-tab ${personalView === view.id ? "is-active" : ""}`}
                onClick={() => changePersonalView(view.id)}
                disabled={!isReady}
              >
                <Icon size={15} />
                <span>{view.label}</span>
                {count !== null && <span className="personal-tab-count">{count}</span>}
              </button>
            );
          })}
        </div>

        {isReady && (
          <div className="personal-radar-preferences">
            {profile.preferencesSet && !isInterestEditorOpen && (
              <div className="personal-preferences-summary">
                <div>
                  <strong>
                    {profile.interests.length > 0
                      ? `Following ${profile.interests.length} interests`
                      : "No specific interests selected"}
                  </strong>
                  <span>
                    {profile.interests.length > 0
                      ? selectedInterestLabels.join(" · ")
                      : "Your For you view includes all discoveries."}
                  </span>
                </div>
                <button
                  type="button"
                  className="edit-interests-button"
                  onClick={() => {
                    setInterestDraft(profile.interests);
                    setIsInterestEditorOpen(true);
                  }}
                >
                  Edit interests
                </button>
              </div>
            )}

            {(!profile.preferencesSet || isInterestEditorOpen) && (
              <div className="interest-editor">
                <div className="interest-editor-heading">
                  <div>
                    <strong>What do you want to keep up with?</strong>
                    <p>Select a few areas. We’ll bring matching discoveries into For you.</p>
                  </div>
                  <span>{interestDraft.length} selected</span>
                </div>
                <div className="interest-options">
                  {RADAR_INTERESTS.map((interest) => {
                    const selected = interestDraft.includes(interest.id);
                    return (
                      <button
                        key={interest.id}
                        type="button"
                        className={`interest-option ${selected ? "is-selected" : ""}`}
                        aria-pressed={selected}
                        onClick={() => toggleInterest(interest.id)}
                      >
                        <span className="interest-option-check">{selected && <Check size={13} />}</span>
                        <span className="interest-option-copy">
                          <strong>{interest.label}</strong>
                          <small>{interest.description}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="interest-editor-footer">
                  <span>Saved only in this browser. No account required.</span>
                  <div>
                    {profile.preferencesSet && (
                      <button
                        type="button"
                        className="interest-skip-button"
                        onClick={() => {
                          setInterestDraft(profile.interests);
                          setIsInterestEditorOpen(false);
                        }}
                      >
                        Cancel
                      </button>
                    )}
                    <button type="button" className="interest-skip-button" onClick={useAllDiscoveries}>
                      Use all discoveries
                    </button>
                    <button
                      type="button"
                      className="interest-save-button"
                      onClick={applyInterests}
                      disabled={interestDraft.length === 0}
                    >
                      Save interests <ArrowUpRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="workspace-section" id="discoveries">
        <div className="workspace-section-heading">
          <div>
            <div className="section-kicker">
              {personalView === "new" ? "NEW DISCOVERIES" : personalView === "updates" ? "CHANGES TO YOUR WATCHLIST" : personalView === "saved" ? "YOUR WATCHLIST" : personalView === "for-you" ? "MATCHED TO YOUR INTERESTS" : "START HERE"}
            </div>
            <h2>{personalView === "new" ? "New since your last visit" : personalView === "updates" ? "Changes to projects you follow" : personalView === "saved" ? "Projects you’re following" : personalView === "for-you" ? "Picked for your interests" : "What are you looking for?"}</h2>
            <p>
              {personalView === "new"
                ? formatLastVisit(previousVisitAt)
                : personalView === "updates"
                  ? "Shows published releases when release metadata is available, plus newer GitHub push activity. Star changes and metadata edits are ignored."
                  : personalView === "saved"
                    ? "Your saved projects stay on this browser, ready when you need them."
                  : personalView === "for-you"
                    ? profile.interests.length > 0
                      ? "Projects matching at least one of your selected interests."
                      : "Choose interests above to make this feed more relevant."
                    : "Choose a perspective, search the collection and explore the original sources."}
            </p>
          </div>
          <span className="workspace-count">
            {personalView === "updates"
              ? `${profile.savedProjectUpdates.length} ${profile.savedProjectUpdates.length === 1 ? "update" : "updates"}`
              : `${filteredItems.length} ${filteredItems.length === 1 ? "result" : "results"}`}
          </span>
        </div>

        {personalView !== "updates" && compareUrls.length > 0 && (
          <div className="comparison-selection-bar">
            <div className="comparison-selection-copy">
              <strong>{selectedCompareItems.length} of {MAX_COMPARE_ITEMS} projects selected</strong>
              <span>
                {selectedCompareItems.map((item) => item.title).join(" · ")}
              </span>
              {compareNotice && <span className="comparison-selection-notice" role="status">{compareNotice}</span>}
            </div>
            <div className="comparison-selection-actions">
              <button
                type="button"
                className="comparison-open-button"
                onClick={() => setIsComparisonOpen((open) => !open)}
                disabled={selectedCompareItems.length < 2}
              >
                <GitCompareArrows size={15} />
                {isComparisonOpen ? "Hide comparison" : selectedCompareItems.length < 2 ? "Select one more" : "Compare now"}
              </button>
              <button type="button" className="comparison-reset-button" onClick={clearComparison}>
                Clear
              </button>
            </div>
          </div>
        )}

        {personalView !== "updates" && isComparisonOpen && selectedCompareItems.length >= 2 && (
          <ProjectComparison
            items={selectedCompareItems}
            scoreMax={initialReport?.score_max ?? 65}
            onRemove={(url) => {
              setCompareUrls((current) => current.filter((entry) => entry !== url));
              setCompareNotice("");
            }}
            onClear={clearComparison}
            onClose={() => setIsComparisonOpen(false)}
          />
        )}

                {personalView === "new" && profile.newItems.length > 0 && (
          <div className="new-items-review-bar">
            <span><Sparkles size={15} /> These discoveries were not in your previous collection.</span>
            <button type="button" onClick={markNewItemsReviewed}>Mark all as reviewed <Check size={14} /></button>
          </div>
        )}

        {personalView === "updates" && (
          <section className="saved-updates-panel" aria-label="Saved project updates">
            {profile.savedProjectUpdates.length > 0 ? (
              <>
                <div className="saved-updates-toolbar">
                  <span>
                    <BellRing size={15} />
                    {profile.savedProjectUpdates.length} change{profile.savedProjectUpdates.length === 1 ? "" : "s"} found in your watchlist
                  </span>
                  <button type="button" onClick={markSavedUpdatesReviewed}>
                    Mark all reviewed <Check size={14} />
                  </button>
                </div>
                <div className="saved-updates-list">
                  {profile.savedProjectUpdates.map((update) => (
                    <article
                      className="saved-update-card"
                      data-kind={update.kind}
                      key={update.id}
                    >
                      <div className="saved-update-topline">
                        <span className={`saved-update-kind is-${update.kind}`}>
                          {update.kind === "release" ? "New published release" : "Repository activity"}
                        </span>
                        <time dateTime={update.occurredAt}>
                          {new Date(update.occurredAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </time>
                      </div>
                      <h3>
                        <a href={update.item.url} target="_blank" rel="noreferrer">
                          {update.item.title} <ArrowUpRight size={14} />
                        </a>
                      </h3>
                      <p>{update.message}</p>
                      <div className="saved-update-footer">
                        <span>{update.item.category}</span>
                        <div>
                          <a href={update.linkUrl} target="_blank" rel="noreferrer">
                            {update.kind === "release" ? "View release" : "View repository"}
                            <ArrowUpRight size={13} />
                          </a>
                          <button type="button" onClick={() => markSavedUpdateReviewed(update.id)}>
                            Dismiss
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            ) : (
              <div className="personal-empty-prompt saved-updates-empty">
                <CheckCircle2 size={18} />
                <div>
                  <strong>No changes to your saved projects yet.</strong>
                  <p>We’ll show published release changes when that metadata is available, or repository activity when GitHub reports a newer push.</p>
                </div>
                <button type="button" onClick={() => changePersonalView("saved")}>View watchlist</button>
              </div>
            )}
          </section>
        )}


        {personalView === "for-you" && profile.interests.length === 0 && (
          <div className="personal-empty-prompt">
            <Sparkles size={18} />
            <div>
              <strong>Make the feed yours.</strong>
              <p>Select topics such as AI agents, local LLMs or automation to see discoveries that match your interests.</p>
            </div>
            <button type="button" onClick={() => setIsInterestEditorOpen(true)}>Choose interests</button>
          </div>
        )}

        {personalView === "saved" && profile.savedItems.length === 0 && (
          <div className="personal-empty-prompt">
            <Bookmark size={18} />
            <div>
              <strong>Build a shortlist worth returning to.</strong>
              <p>Use Save on any discovery card. Your shortlist stays on this browser.</p>
            </div>
            <button type="button" onClick={() => changePersonalView("discover")}>Explore projects</button>
          </div>
        )}

        {personalView === "new" && profile.newItems.length === 0 && (
          <div className="personal-empty-prompt">
            <CheckCircle2 size={18} />
            <div>
              <strong>You’re up to date.</strong>
              <p>Newly discovered projects will appear here after a future collection.</p>
            </div>
            <button type="button" onClick={() => changePersonalView("discover")}>Browse all discoveries</button>
          </div>
        )}

        {personalView !== "updates" && (
          <>
                <div className="audience-tabs" role="group" aria-label="Discovery perspective">
          {audienceOptions.map((option) => {
            const Icon = option.icon;
            const selected = audience === option.id;
            return (
              <button
                key={option.id}
                type="button"
                className={`audience-tab ${selected ? "is-active" : ""}`}
                data-audience={option.id}
                aria-pressed={selected}
                onClick={() => setAudience(option.id)}
              >
                <Icon size={16} /><span>{option.shortLabel}</span>
              </button>
            );
          })}
        </div>
        <div className="selected-perspective" data-audience={audience}>
          <strong><SelectedIcon size={15} /> {selectedAudience.label}</strong>
          <p>{selectedAudience.description}</p>
        </div>
          </>
        )}

        {personalView !== "updates" && agentItems.length > 0 && <div className="agent-ecosystem-filters" aria-label="Agent ecosystem categories"><strong>Agent ecosystem</strong><button type="button" aria-pressed={agentType === "all"} onClick={() => { setAgentType("all"); setSecurityType("all"); }}>All ({agentItems.length})</button>{["Agent skills","Agent frameworks","Agent tools & integrations","MCP servers & integrations","Agent memory & retrieval","Agent evaluation & observability"].map((type) => <button key={type} type="button" aria-pressed={agentType === type} onClick={() => { setAgentType(type); setSecurityType("all"); setCategory("all"); }}>{agentTypeLabels[type] ?? type} ({agentItems.filter((item) => item.agent_type === type).length})</button>)}</div>}

        {personalView !== "updates" && securityItems.length > 0 && <div className="security-ecosystem-filters" aria-label="Security and ethical hacking categories"><strong>Security &amp; ethical hacking</strong><p>Open-source tools for authorized testing, defense, forensics and security research. Only assess systems you own or have permission to test.</p><button type="button" aria-pressed={securityType === "all"} onClick={() => { setSecurityType("all"); setAgentType("all"); setCategory("all"); }}>All ({securityItems.length})</button>{["Recon & OSINT","Network discovery & analysis","Wireless & device security","Web & API security","Penetration testing frameworks","Practice labs & sandboxes","Password & authentication auditing","Vulnerability assessment","Code & dependency security","Cloud & container security","Digital forensics & reverse engineering","Threat detection & monitoring"].map((type) => <button key={type} type="button" aria-pressed={securityType === type} onClick={() => { setSecurityType(type); setAgentType("all"); setCategory("all"); }}>{type} ({securityItems.filter((item) => item.security_type === type).length})</button>)}</div>}

        {personalView !== "updates" && <div className="filter-bar">
          <label className="dashboard-search">
            <Search size={17} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search tools, projects or topics"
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
            <select aria-label="Filter by source" value={category} onChange={(event) => { setCategory(event.target.value); setAgentType("all"); setSecurityType("all"); }}>
              <option value="all">All sources</option>
              {categories.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className="dashboard-select">
            <ArrowDownUp size={15} />
            <select aria-label="Sort discoveries" value={sort} onChange={(event) => setSort(event.target.value as SortOption)}>
              <option value="signal">Radar signal</option>
              <option value="recent">Recently updated</option>
              <option value="engagement">Community activity</option>
              <option value="name">Name A–Z</option>
            </select>
          </label>
        </div>}

        {(query || category !== "all" || agentType !== "all" || sort !== "signal") && (
          <div className="filter-summary">
            <span>Showing matching discoveries.</span>
            <button type="button" onClick={resetFilters}>Clear filters <X size={13} /></button>
          </div>
        )}

        {personalView === "updates" ? null : !initialReport && personalView !== "saved" ? (
          <div className="dashboard-empty">
            <Search size={22} />
            <h3>The latest collection is unavailable.</h3>
            <p>Please try again later, or view the public source repository.</p>
            <a href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">
              Open source repository <ArrowUpRight size={14} />
            </a>
          </div>
        ) : filteredItems.length === 0 &&
          ((personalView === "new" && profile.newItems.length === 0) ||
            (personalView === "saved" && profile.savedItems.length === 0)) ? null : filteredItems.length === 0 ? (
          <div className="dashboard-empty">
            <Search size={22} />
            <h3>{emptyState.title}</h3>
            <p>{emptyState.description}</p>
            <button
              type="button"
              onClick={() => {
                if (personalView === "for-you") setIsInterestEditorOpen(true);
                else changePersonalView("discover");
              }}
            >
              {emptyState.action}
            </button>
          </div>
        ) : (
          <div className="discovery-groups">
            {groupedItems.map(([groupName, groupItems]) => (
              <section className="discovery-group" key={groupName} data-tone={getCategoryTone(groupName)}>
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
                      scoreMax={initialReport?.score_max ?? 65}
                      isSaved={profile.savedItems.some((saved) => saved.url === item.url)}
                      onToggleSaved={() => toggleSaved(item)}
                      isCompared={compareUrls.includes(item.url)}
                      onToggleCompared={() => toggleCompare(item)}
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
          <div className="section-kicker">ABOUT THE SCORE</div>
          <h2>A sorting hint, not a quality rating.</h2>
          <p>
            GitHub scores combine recent activity, stars, forks and basic project details.
            They help order the feed; they do not measure safety, quality or usefulness.
            Other sources show their available engagement data.
          </p>
        </div>
        <div className="score-breakdown">
          <span><b>25</b> Activity</span>
          <span><b>20</b> Stars</span>
          <span><b>10</b> Forks</span>
          <span><b>10</b> Details</span>
          <small>Maximum {initialReport?.score_max ?? 65} before penalties</small>
        </div>
      </section>

      <footer className="dashboard-footer">
        <span>AI Tech Radar · Discovery workspace</span>
        <Link href="/">What is AI Tech Radar? <ArrowUpRight size={13} /></Link>
      </footer>
    </main>
  );
}

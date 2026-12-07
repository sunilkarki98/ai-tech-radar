# Move Audience Filters to Explore Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Move the seven homepage audience tabs to /explore and filter the unified catalog by audience.

**Architecture:** Reuse the existing hero audience matchers for the Explore catalog. Carry original tool and radar records through normalization so merged app/repository entries can match either source; add URL-backed audience state alongside the current type and search state. Render the homepage shipped feed with the all-audiences match.

**Tech Stack:** Next.js App Router, React, TypeScript, existing CSS modules.

**Spec:** docs/superpowers/specs/2026-12-07-move-audience-filters-to-explore-design.md

## Global Constraints

- Keep the existing /explore route and audience meanings.
- Do not add or change audience-matching rules.
- Keep papers and source links in the unified catalog.

## Review Focus

- Home has no audience tabs and its shipped list is not silently restricted to developers.
- Explore defaults to all audiences and combines audience, type, and search filters.
- A merged app/repository remains visible if either backing record matches the audience.
- Audience selection is reflected in the audience query parameter and survives other filter changes.
- The seven existing labels and matching semantics stay intact.

---

### Task 1: Move audience filtering to Explore

**Files:**
- Modify: lib/radar-categories.ts
- Modify: components/landing/landing-page.tsx
- Modify: components/landing/hero-broadsheet.tsx
- Modify: components/landing/hero-launch-radar.tsx
- Modify: components/explore/explore-page.tsx
- Modify: components/explore/explore-page.module.css

**Interfaces:**
- HeroAudienceFilter is all or a HeroAudience; the existing matching helpers accept this filter.
- Each ExploreEntry carries its original DiscoveredTool and/or RadarItem for audience matching.
- Explore audience state uses all, developers, marketers, founders, creators, researchers, designers, or hackers and composes with type and q in the URL.

- [x] Add HeroAudienceFilter and allow the existing matchers to accept all.
- [x] Remove Home audience state and tab controls; render all items in the shipped panel.
- [x] Add the audience filter group to /explore, retain source records in normalized entries, and match merged records against either source.
- [x] Include audience state when reading, updating, and clearing the Explore query string; update the empty-results guidance.
- [x] Review the diff to confirm the seven options moved, combined filters remain coherent, and unrelated pending changes are untouched.

## Self-review

- Spec coverage: Home tabs, unfiltered Home results, audience matching, default-all behavior, and URL state are all addressed in Task 1.
- Step scan: each step covers one boundary in the data flow or UI.
- Type consistency: HeroAudienceFilter is shared by Home matching and Explore filtering; normalized entries retain typed source records.
- Review focus: the five likely regressions are listed above.
- Proportion: one task covers a single filter move across its source, destination, and shared matcher type.

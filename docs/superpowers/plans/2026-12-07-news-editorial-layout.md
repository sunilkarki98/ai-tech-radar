# News Editorial Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Present `/news` as a simple, scannable editorial feed and clean the saved Watchlist view shown in the supplied screenshot.

**Architecture:** Keep the current server-fetched news report and client-side search/filter behavior. Remove radar dispatch data from this route, render full-width article rows, and progressively reveal the feed in batches of 20. Keep the saved profile model and behavior while hiding radar-only workspace content on the saved view and improving saved-app row layout.

**Tech Stack:** Next.js App Router, React, TypeScript, existing global CSS.

**Spec:** `docs/superpowers/specs/2026-12-07-news-editorial-layout-design.md`

## Global Constraints

- Keep existing category and publication filters, search, RSS, and source links.
- Do not change Explore, Trending, saved profile data, or data collection.
- Add no dependencies and no product-card story layout.

## Review Focus

- Changing any filter resets the visible story count to the first 20.
- An empty filtered result keeps the existing recovery action.
- Small viewports show one readable story column with reachable controls.
- The saved view does not show radar freshness/personalization/scoring content; its loading state must not claim the watchlist is empty.
- Saved app names and action links remain readable at desktop and mobile widths.

---

### Task 1: Refactor News into an editorial feed

**Files:**
- Modify: `app/news/page.tsx`
- Modify: `components/news/news-page.tsx`
- Modify: News styles in `app/globals.css`

**Interfaces:**
- Consumes: the existing `NewsReport` data from `getNewsReport()`.
- Produces: a News page with 20-item progressive rendering; no route or data-contract changes.

- [x] Remove the radar report/dispatch dependency from the News route and simplify its metadata/copy to describe news only.
- [x] Replace the dispatch and article-card grid with controls followed by one editorial list; keep search, category/source filters, RSS, and outbound links.
- [x] Add a “show more” control in batches of 20 and reset to the first batch when search or a filter changes.
- [x] Remove obsolete News card/dispatch styles and retain the responsive editorial-row styles.
- [x] Run `pnpm typecheck` and `pnpm exec eslint app/news/page.tsx components/news/news-page.tsx`.

### Task 2: Simplify the saved Watchlist view

**Files:**
- Modify: `components/dashboard/radar-dashboard.tsx`
- Modify: `components/dashboard/dashboard-workspace-nav.tsx`
- Modify: Watchlist styles in `app/globals.css`

**Interfaces:**
- Consumes: the existing `usePersonalRadar` profile and readiness state.
- Produces: a route-aware saved view without radar-only content or stored-data changes.

- [x] Hide radar collection freshness, personalization, and score explanation on the saved view; label the footer for the active view.
- [x] Show a loading label during local storage hydration and disable import/export/quick-add until ready; defer the empty state until ready.
- [x] Announce async errors, show no quick-add matches, add visible quick-search focus, and make saved app rows full width with wrapped text/actions.
- [x] Run `pnpm typecheck` and `pnpm exec eslint app/news/page.tsx components/news/news-page.tsx components/dashboard/radar-dashboard.tsx components/dashboard/dashboard-workspace-nav.tsx`.

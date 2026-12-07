# Discovery and Briefing Information Architecture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make Home, Explore, Briefing, and Watchlist distinct, coherent entry points while preserving existing advanced discovery workflows.

**Architecture:** Add one unified Explore view that normalizes existing app, repository, and paper records into a type-filtered list. Keep the existing specialized Tools and Radar workspaces reachable from Explore. Make Briefing a News/Events view, with an explicit empty state because no scheduled-event feed exists. Reuse the saved Radar view behind a dedicated Watchlist route.

**Tech Stack:** Next.js App Router, React client components, TypeScript, existing CSS modules and design tokens.

**Spec:** `docs/superpowers/specs/2026-12-06-discovery-briefing-information-architecture.md`

## Global Constraints

- Do not represent launches or repository releases as scheduled events.
- Keep the existing app and open-source workspaces available through Explore.
- Do not add dependencies or invent event records.
- Preserve the current site palette, typography, responsive layout, and focus styles.

## Review Focus

- A type filter or search term yields the right subset and remains in the URL.
- Items from the two source reports keep the correct canonical detail and original-source links.
- Empty or unavailable reports show useful empty states instead of a blank page.
- Briefing's Events view does not imply events exist when none are available.
- `/watchlist` initializes the existing saved view and keeps saved app/repository workflows.

---

### Task 1: Unified Explore view

**Files:**
- Create: `app/explore/page.tsx`
- Create: `components/explore/explore-page.tsx`
- Create: `components/explore/explore-page.module.css`
- Modify: `components/layout/site-header.tsx`

**Interfaces:**
- Consumes: `RadarReport`, `ToolDiscoveryReport`, `RadarItem`, `DiscoveredTool`.
- Produces: `/explore` with URL-backed `type=all|apps|repos|papers` and search query `q`.

- [ ] Fetch the two existing reports in `app/explore/page.tsx` and pass them to the client view.
- [ ] Normalize app/repository/paper entries with canonical detail links, type labels, source links, and available activity metadata.
- [ ] Implement URL-backed type filters and search with a compact, accessible result list and useful empty states.
- [ ] Add secondary links to the existing specialized app and open-source workspaces.
- [ ] Run TypeScript and focused ESLint checks; expected: exit code 0.

### Task 2: Home editorial front page

**Files:**
- Modify: `components/landing/hero-broadsheet.tsx`
- Modify: `components/landing/landing-page.tsx`
- Modify: `app/page.tsx` only if data props need adjustment.
- Create: `components/landing/home-briefing.module.css`

**Interfaces:**
- Consumes: existing shipped feed and news report.
- Produces: one mixed lead signal plus at most two compact updates, linked to Explore or Briefing.

- [ ] Replace the two competing homepage feeds and audience tabs with one merged, deduplicated briefing.
- [ ] Remove the homepage Upcoming control; there is no scheduled-event data source.
- [ ] Keep a concise product promise, clear Explore/Briefing routes, sources, and signal limitations; remove repeated explanatory CTAs.
- [ ] Run TypeScript and focused ESLint checks; expected: exit code 0.

### Task 3: Briefing News and Events views

**Files:**
- Modify: `app/news/page.tsx`
- Modify: `components/news/news-page.tsx`

**Interfaces:**
- Consumes: `NewsReport` only; scheduled-event data remains absent.
- Produces: URL-backed `tab=news|events`; News is article-only, Events shows a confirmed-data empty state.

- [ ] Remove the radar release dispatch from the News route and metadata.
- [ ] Add accessible News and Events tabs with URL state.
- [ ] Preserve the clean lead-story/list layout for News and show an honest Events empty state.
- [ ] Run TypeScript and focused ESLint checks; expected: exit code 0.

### Task 4: Navigation and Watchlist route

**Files:**
- Modify: `components/layout/site-header.tsx`
- Create: `app/watchlist/page.tsx`
- Modify: `components/dashboard/radar-dashboard.tsx`

**Interfaces:**
- Produces: top navigation Explore, Briefing, Watchlist; `/watchlist` starts the existing saved-items view.

- [ ] Update primary navigation labels, active states, and routes.
- [ ] Add `/watchlist` reusing the existing Radar data and saved view, with Watchlist-specific page heading.
- [ ] Keep existing `/tools`, `/open-source-radar`, and `/dashboard` URLs usable.
- [ ] Run TypeScript and focused ESLint checks; expected: exit code 0.

### Task 5: Final integration review

- [ ] Review the changed routes, links, empty states, and URL state against the spec.
- [ ] Run `pnpm exec tsc --noEmit` and focused ESLint checks; expected: exit code 0.
- [ ] Do not run the test suite unless the user requests tests.

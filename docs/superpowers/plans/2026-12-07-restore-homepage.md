# Restore Previous Homepage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore the previous editorial homepage while keeping Explore one click away in the current primary navigation.

**Architecture:** Restore the prior homepage data props and editorial layout from the last committed version. Bring back its audience-filtered launch and radar panels, retaining the approved 600 font weight for both selected and unselected audience labels. Leave the current site header and new destination routes intact.

**Tech Stack:** Next.js App Router, React, TypeScript, existing CSS and components.

**Spec:** `docs/superpowers/specs/2026-12-07-restore-homepage-design.md`

## Global Constraints

- Do not replace `/` with the Explore catalog or duplicate the full catalog on the homepage.
- Keep the current Explore, Briefing, and Watchlist navigation and routes.
- Use existing report data and components; add no dependencies.
- Preserve audience-label weight 600 for active and inactive tabs.

## Review Focus

- The home route supplies the previous highlights, radar items, shipped feed, and news items to the landing page.
- Audience tabs still filter both hero panels and render at weight 600 in either state.
- The process section and source notes return with their prior content hierarchy.
- Calls to action continue to reach `/tools` and `/dashboard`; Explore remains reachable from the current header.
- Briefing and Watchlist stay reachable from the current header.

---

### Task 1: Restore the editorial homepage

**Files:**
- Modify: `app/page.tsx`
- Modify: `components/landing/landing-page.tsx`
- Modify: `components/landing/hero-broadsheet.tsx`
- Modify: `components/landing/hero-radar-preview.tsx`

**Interfaces:**
- `app/page.tsx` consumes existing radar, tools, and news reports and supplies `FrontPageHighlights`, `HeroShippedFeed`, `RadarItem[]`, and `NewsArticle[]` to `LandingPage`.
- `LandingPage` owns the `HeroAudience` selection and passes it to `HeroBroadsheet` with its change callback.
- `HeroBroadsheet` filters the launch panel by audience and passes news items to the article-only preview.
- `HeroRadarPreview` receives `NewsArticle[]` and renders only same-day articles.

- [x] Restore the prior report and `selectFrontPageHighlights` data handoff in `app/page.tsx`.
- [x] Restore the prior editorial sections and direct workspace calls to action in `LandingPage`, retaining the current shared `SiteHeader` and Briefing route.
- [x] Restore the audience tabs and both hero panels in `HeroBroadsheet`; use `--text-label` and `--leading-label` for tab text, with weight `600` in both states.
- [x] Keep the homepage news preview article-only, remove the Upcoming control, and show an honest empty state when no same-day articles are available.
- [x] Review the diff to confirm the scoped homepage files and the current header/routes remain intact.

## Self-review

- Spec coverage: homepage content, one-click Explore access, existing destination routes, audience label typography, and a news-only homepage preview are addressed by Task 1.
- Step scan: each step restores one cohesive part of the existing homepage or reviews its scope.
- Type consistency: props match the previous `FrontPageHighlights`, `HeroShippedFeed`, `RadarItem[]`, `NewsArticle[]`, and `HeroAudience` interfaces; the preview consumes only `NewsArticle[]`.
- Review focus: the five likely regressions are listed above for the final diff review.
- Proportion: one task covers a coordinated three-file restoration with no new interfaces or dependencies.

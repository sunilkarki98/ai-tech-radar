# UI Clarity, Cohesive Palette & Clear Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove neon purple and harsh blue colors, eliminate tiny washed-out gray text across all pages, and replace cryptic navigation labels with clear, active-highlighted product navigation (`Explore projects`, `Tools & apps`, `Trending`).

**Architecture:** Update shared design tokens and global readability typography in `app/globals.css`, migrate `components/trends/project-history.module.css` and `radar-trends.module.css` onto global tokens with readable font floors, and convert `SiteHeader` into a client component with `usePathname()` active states and clear purpose-driven navigation reflected in page headings and breadcrumbs.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, CSS Modules + CSS custom properties.

**Spec:** [docs/superpowers/specs/2026-12-02-clarity-palette-navigation-design.md](../specs/2026-12-02-clarity-palette-navigation-design.md)

## Global Constraints

- Zero `#7c3aed`, `#6d28d9`, `#1d4ed8`, or `#0369a1` purple/cobalt/sky blues anywhere in `app/` or `components/`.
- Zero `9px`, `10px`, `11px`, or `12px` text in readable labels/descriptions/disclaimers (`13px` minimum everywhere, `14px+` for card prose and table body).
- Keep all routes (`/`, `/dashboard`, `/tools`, `/tools/[slug]`, `/tools/discovered/[slug]`, `/trends`) working cleanly without changing Python scripts or report files.

---

### Task 1: Unify Palette Tokens, Remove Purple/Cobalt Blue, and Enforce Readable Typography

**Files:**
- Modify: `app/globals.css`
- Modify: `components/trends/project-history.module.css`
- Modify: `components/trends/project-history.tsx`
- Modify: `components/trends/radar-trends.module.css`

- [ ] **Step 1:** Update `app/globals.css` root tokens (`--muted: #2c3832`, `--soft: #425148`, `--tone-established` and `--tone-demo` shifted away from harsh `#1d4ed8`/`#0369a1`), add `.header-nav a.is-active` styling, and raise sub-13px font sizes across cards, directory cards, comparison table, and footers to `13px–14.5px`.
- [ ] **Step 2:** Rewrite `components/trends/project-history.module.css` using `--accent`, `--accent-dark`, `--accent-soft`, `--accent-border`, `--ink`, `--muted`, `--soft`, `--line`, `--surface`, and `--page` with minimum `13px` labels/axis/disclaimers and `14px+` prose, and change `"HISTORICAL INTELLIGENCE"` in `project-history.tsx` to `"History over time"`.
- [ ] **Step 3:** Bump remaining sub-13px sizes in `components/trends/radar-trends.module.css` to `>= 13px` and use `--muted` for legible sublines and notes.
- [ ] **Step 4:** Verify zero matches for removed purple/cobalt hex codes or `<13px` font sizes in `app/` and `components/`.

---

### Task 2: Clear Purpose-Driven Navigation & Page Headers

**Files:**
- Modify: `components/layout/site-header.tsx`
- Modify: `components/dashboard/radar-dashboard.tsx`
- Modify: `components/tools/tools-directory.tsx`
- Modify: `components/tools/discovered-tool-details.tsx`
- Modify: `components/trends/radar-trends-page.tsx`
- Modify: `app/dashboard/page.tsx`
- Modify: `app/tools/page.tsx`
- Modify: `app/tools/[slug]/page.tsx`

- [ ] **Step 1:** Update `SiteHeader` (`"use client"`, `usePathname()`) to display clear links: `Explore projects` (`/dashboard`), `Tools & apps` (`/tools`), `Trending` (`/trends`), `About` (`/`), with active `is-active` / `aria-current="page"` state and mobile responsiveness.
- [ ] **Step 2:** Align workspace titles, sidebar link, breadcrumbs, and page metadata across `radar-dashboard.tsx`, `tools-directory.tsx`, `radar-trends-page.tsx`, `app/tools/[slug]/page.tsx`, `discovered-tool-details.tsx`, `app/dashboard/page.tsx`, and `app/tools/page.tsx` to match `Explore projects`, `Tools & apps`, and `Trending`.
- [ ] **Step 3:** Run full verification (`pnpm typecheck`, `pnpm lint`, `pnpm test:unit`, `python3 -m unittest discover -s tests -v`, `pnpm build`) and inspect live headless Chrome screenshots across `/dashboard`, `/tools`, `/trends`, and `/tools/n8n-io--n8n`.

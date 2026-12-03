# Clarity, Watchlist & All-Role Personalization Plan

> **For agentic workers:** Implementing directly (Native) task-by-task via TDD.

**Goal:** Align the landing page, `For you` preferences, unified Watchlist (on `/dashboard` and `/tools`), and plain-English category filters around the core workflow of tracking new role-matched tools and monitoring updates on projects users already rely on.

**Spec:** `docs/superpowers/specs/2026-12-03-clarity-watchlist-and-role-personalization-design.md`

## Tasks

### Task 1: All-Role Interests & Matching Logic (`lib/radar-interests.ts`, `hooks/use-personal-radar.ts`)
- **Tests (`tests/radar-interests.test.mjs`):** Verify `RADAR_INTERESTS` includes `marketing-growth`, `design-media`, `research-papers`, `ai-security` alongside all 8 existing IDs; verify `ROLE_DEFAULT_INTERESTS` maps every `AudienceFilter`; verify `matchesRadarInterests` and `matchesToolInterests` match Marketer, Designer, Researcher, and AI Security items cleanly.
- **Implement:** Create `lib/radar-interests.ts` (zero external runtime imports except `import type` from `../types/radar.ts`), re-export from `hooks/use-personal-radar.ts`, and extend `usePersonalRadar` with `savedTools` (`toggleSavedTool`) persisted cleanly in `localStorage`.

### Task 2: Unified Watchlist, Quick-Pin & Plain Labels on `/dashboard`
- **Modify:** `components/dashboard/dashboard-constants.ts`, `components/dashboard/dashboard-workspace-nav.tsx`, `components/dashboard/saved-updates-panel.tsx`, `components/dashboard/radar-dashboard.tsx`, `app/globals.css`.
- **Implement:**
  - Plain-English `SHORT_CATEGORY_NAMES` (`New this week`, `Early breakouts`, `Popular staples`, `Active updates`, etc.).
  - Unify `Saved` + `Updates` into `Watchlist` (`saved` tab showing updates + quick-add repo picker + watched projects); keep `?view=updates` / `?view=saved` resolving cleanly.
  - Hide `New` tab until `newItems.length > 0`.
  - Support `?setup=1` opening `InterestEditor` and fall back `For you` items cleanly to `ROLE_DEFAULT_INTERESTS[audience]` when `!preferencesSet`.

### Task 3: Save/Watchlist on `/tools` + Plain 5-Second Landing Hero (`/`)
- **Modify:** `components/tools/tools-directory.tsx`, `components/landing/landing-page.tsx`, `app/globals.css`.
- **Implement:**
  - Add bookmark/save toggles (`usePersonalRadar`) + `"Saved"` filter pill and `Product Hunt` icon badge on `/tools` cards.
  - Update landing hero copy and CTAs to plainly state the two core workflows (*discover role-tailored new AI tools & GitHub breakouts, and track updates on projects you use*) with direct links into `/dashboard?setup=1` and `/tools`.

### Task 4: Full Verification & Live UI Inspection
- Run `pnpm typecheck && pnpm lint && pnpm test:unit && pnpm build` + `inspect.mjs` across `/`, `/tools`, `/dashboard` (1440px, 768px, 390px) and verify clean screenshots & 0px overflow.

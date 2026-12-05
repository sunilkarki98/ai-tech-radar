# Design Spec: Live Historical Trends Explorer (`/trends`)

**Date:** 2026-12-02
**Status:** Approved

---

## Intent & Why

AI Tech Radar already collects daily GitHub snapshots into `reports/trends.json` (currently 243 tracked repositories across `2026-12-01` and `2026-12-02`, with 139 repositories showing real star changes). Today, `/trends` waits silently until a full 7-day window exists:
- The **"Gaining GitHub stars"** leaderboard renders an empty state even when real day-over-day growth exists.
- The **Tracked repositories** section renders all 243 rows in one unsearchable, unsortable alphabetical table where both delta columns read `"Building history"`.
- Every row hardcodes `/tools/${slug}`, which returns `404` for the 17 tracked repositories that rotated out of `reports/latest.json`.
- `radar-trends.module.css` uses hardcoded purple accents and uppercase kickers that clash with the rest of the green/stone workspace, and `<main>` lacks `id="main-content"`.

This design makes `/trends` immediately informative, searchable, safely linked, and visually cohesive while preserving strict data honesty and keeping the interface uncluttered.

---

## Goals, Non-Goals & Anti-Goals

### Goals
1. **Honest momentum on day 2+:** Surface the latest actual observed star change (`observations[0]` vs `observations[-1]`, or `change_7d` once >=7 days exist) clearly labeled with its true span (e.g., `1d observed · Dec 1 → Dec 2`), without extrapolating rates or faking 7-day/30-day numbers.
2. **Calm exploration without scrolling 243 rows:** Add search by repository name, a compact 3-way direction filter (`All`, `Gaining`, `Declining`), a sort selector (`Observed change`, `Total stars`, `Name`), and `Show 25 more` pagination (`PAGE_SIZE = 25`).
3. **Zero dead links:** Resolve every tracked repository link cleanly across three tiers:
   - Live Radar project (`/tools/[slug]` when present in `latest.json`)
   - Discovered Tool profile (`/tools/discovered/[slug]` when matched in `tools.json`)
   - External GitHub repository (`project.url`, marked clearly as an external link)
4. **Workspace visual consistency:** Migrate `radar-trends.module.css` from hardcoded purple values to global CSS design tokens (`--accent`, `--accent-soft`, `--surface`, `--page`, `--line`, `--ink`, `--muted`, `--soft`) and add `id="main-content"` to `<main>`.

### Non-Goals
- Modifying `scripts/build_trends.py`, `reports/trends.json` schema, or the daily GitHub Actions workflow.
- Touching Hugging Face discovery.
- Guessing or interpolating missing snapshot days.

### Anti-Goals (Must Avoid)
- **No crowded UI:** Do not cram multi-line sparklines, topic pills, category badges, or multi-row filter bars into table cells or headers.
- Keep the toolbar inside the **Tracked repositories** panel to a single compact row on desktop (search input, 3 direction pills, 1 sort dropdown) and keep the rising leaderboard capped at **8 rows** (`TOP_RISING_LIMIT = 8`).

---

## Approaches Considered

| Approach | Summary | Trade-off | Outcome |
|---|---|---|---|
| **1. Interactive Frontend Trends Explorer** | Compute honest observed-span changes in `lib/trends.ts`, resolve links in `app/trends/page.tsx`, make `RadarTrendsPage` searchable/paginated, unify CSS tokens. | Zero risk to collector scripts or JSON schemas; relies on existing fields in `trends.json` (no category filter for rotated repos). | **Selected** |
| **2. Collector Schema Expansion (`build_trends.py`)** | Extend `trends.json` schema with `change_latest` and repo metadata (`category`, `language`). | Allows category filtering on `/trends` for rotated repos, but alters collector output and increases `trends.json` payload size. | Rejected |
| **3. Minimal Link & Leaderboard Patch** | Fix 404 links and fill rising list without search/sort/pagination or visual alignment. | Leaves a static 243-row alphabetical dump with broken visual consistency. | Rejected |

---

## Architecture & Component Design

### Layout Sketch (Uncluttered Vertical Rhythm)
```text
[SiteHeader]
-----------------------------------------------------------------------
Historical trends
See what is changing, not just what is popular.
-----------------------------------------------------------------------
[ History Coverage Card ]  2 snapshot days · 243 repos · 7d ready · 30d ready
-----------------------------------------------------------------------
[ Gaining GitHub stars ]                         Badge: "1d+ observed"
  01  BaaRai/ARTEX            28,715 stars · Dec 1 → Dec 2      +233
  02  morluto/rea             486,243 stars · Dec 1 → Dec 2     +200
  ... (capped at 8 clean rows)
-----------------------------------------------------------------------
[ Tracked repositories ]                                  "243 tracked"
  [ Search repositories... ]  [All | Gaining | Declining]  [Sort: v]
  Showing 25 of 243 repositories
  Repository              | Latest stars | Observed change | 7-day | 30-day
  BaaRai/ARTEX            | 28,715       | +233 (1d)       | Building... | Building...
  ... (25 rows per page)
  [ Show 25 more ]  [ Show all (243) ]
-----------------------------------------------------------------------
[ Honest metrics disclaimer ]
```

### Data & Helpers
1. **`lib/trends.ts`**
   - Add `getObservedStarChange(project: RadarProjectTrend)` returning `{ delta: number; elapsedDays: number; fromDate: string; toDate: string; isSevenDayWindow: boolean } | null`:
     - Uses `project.change_7d` when `change_7d.stars` is non-null (`isSevenDayWindow = true`).
     - Otherwise, if `project.observations.length >= 2`, compares the earliest and latest observations that both have numeric `stars` counts (`isSevenDayWindow = false`).
     - Returns `null` when fewer than 2 star observations exist.
   - Add `resolveTrendDestination(project, targets)` helper for clean server-side mapping without passing large raw reports to the client.

2. **`app/trends/page.tsx` (Server Component)**
   - Fetch `getRadarReport()` and `getToolsReport()` in parallel.
   - Build a compact `linkTargets: Record<string, { href: string; external: boolean }>` map keyed by `canonicalGithubUrl(project.url)` (using `latest.json` slugs for `/tools/[slug]`, `tools.json` GitHub source URLs for `/tools/discovered/[slug]`, and `project.url` with `external: true` otherwise).
   - Pass `trends` and `linkTargets` to `<RadarTrendsPage />`.

3. **`components/trends/radar-trends-page.tsx` (`"use client"`)**
   - Top leaderboard (**Gaining GitHub stars**):
     - Ranks up to `8` repositories cleanly on an apples-to-apples window: once at least one project has a positive `change_7d?.stars` (`delta > 0`), rank **only** `7d+` projects and label the period badge `"7D+ window"`. Before any 7-day baseline exists (`snapshot_days < 8`), fall back to ranking positive `getObservedStarChange` deltas with badge `"Latest observed"` and explicit row subtitles (`compared with Dec 1 · 1d`).
     - Shows empty state only when `snapshot_days < 2` or no positive deltas exist.
   - Interactive **Tracked repositories** explorer:
     - Single compact toolbar: search input (`query`), segmented control (`All` / `Gaining` / `Declining`), and sort selector (`Observed change` / `Latest stars` / `Name A–Z`). Sorting by `Observed change` orders by numeric delta (`getObservedStarChange(p)?.delta`) with each cell displaying its exact span (`+150 (1d)` or `+420 (7d)`) so mixed-window projects remain immediately comparable without hiding shorter spans.
     - Keep 5 clean, uncrowded columns (`Repository`, `Latest stars`, `Observed change`, `7d / 30d`, `Last observed`), choosing compact formatting so rows stay airy on both desktop and mobile.
     - Pagination capped at `25` initially with `Show 25 more` / `Show all`.
   - External fallback links render `<a href={target.href} target="_blank" rel="noreferrer">` with an `ArrowUpRight` icon; internal links render Next `<Link href={target.href}>`.

### Decisions Made (For Your Review)
- **Apples-to-apples leaderboard:** Once 7-day comparisons exist, **"Gaining GitHub stars"** switches strictly to `7d+` repos rather than mixing 2-day and 7-day deltas on the same leaderboard; prior to day 7+, it ranks latest observed multi-day deltas clearly labeled by span.
- **5-column table layout:** Combining `7d` / `30d` or keeping 5 concise columns (`Repository`, `Latest stars`, `Observed change`, `7d / 30d`, `Last observed`) avoids horizontal crowding on desktop and mobile.
- **No category filter on rotated repos:** Preserved `build_trends.py` schema v1 untouched instead of backfilling categories into `trends.json`.

### Left to Builder
- Exact CSS spacing, hover states, and responsive stacking inside `radar-trends.module.css` using existing global CSS variables.
- Comprehensive unit test cases in `tests/trends.test.mjs` covering `getObservedStarChange` (0 obs, 1 obs, multi-day `<7d`, `>=7d`, negative deltas, missing star metrics), leaderboard window gating, and `resolveTrendDestination` (radar match, discovered-tool match, external GitHub fallback).

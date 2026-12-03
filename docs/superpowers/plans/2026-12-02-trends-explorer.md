# Live Historical Trends Explorer (`/trends`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `/trends` into a live, searchable, uncluttered momentum explorer backed by real snapshot changes (`reports/trends.json`), safe cross-route links across `latest.json` and `tools.json`, and the workspace's forest-green/stone design system.

**Architecture:** Extract pure, unit-tested trend calculation, leaderboard window-gating, link-resolution, and filtering/sorting helpers into `lib/trends.ts`. Keep `app/trends/page.tsx` as a lightweight Server Component that resolves destination links across `latest.json` and `tools.json` into a compact lookup map, and refactor `components/trends/radar-trends-page.tsx` + `radar-trends.module.css` into an airy, paginated client explorer without modifying Python collectors or JSON report schemas.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, CSS Modules + global CSS variables, Node `--experimental-strip-types` test runner.

**Spec:** [docs/superpowers/specs/2026-12-02-trends-explorer-design.md](../specs/2026-12-02-trends-explorer-design.md)

## Global Constraints

- Never modify `scripts/build_trends.py`, `reports/trends.json`, or Hugging Face discovery logic.
- Never fabricate missing snapshot days or extrapolate daily growth into fake 7-day or 30-day numbers.
- Keep the UI spacious and uncrowded: single compact control bar in Tracked repositories, max `8` rows in Gaining GitHub stars, `25` rows per page (`PAGE_SIZE = 25`) in the table, and `5` clean table columns (`Repository`, `Latest stars`, `Observed change`, `7d / 30d`, `Last observed`).
- Follow existing Node test module constraints: `lib/*.ts` modules imported by `tests/*.test.mjs` must only use type-only `@/` imports (`import type ...`) and zero runtime `.ts` extension relative imports so both `tsc --noEmit` and `node --experimental-strip-types` succeed.
- Preserve accessibility (`id="main-content"` skip target, keyboard focus, `aria-pressed`, `aria-hidden="true"` on decorative icons) and responsive layout (`<= 760px`, `<= 540px`).
- Do not run `git commit` automatically unless requested by the user.

## Review Focus

- Snapshot series with `stars: null` in intermediate or edge days: `getObservedStarChange` must ignore `null` entries rather than treating `null` as `0`, returning `null` when fewer than 2 numeric star observations exist.
- Repositories with negative deltas (`delta < 0`): preserved accurately in table metrics and matched by `Declining`, while excluded from Gaining GitHub stars.
- Mixed observation windows (`1d–6d` alongside `7d+`): once any project has a positive `change_7d?.stars`, Gaining GitHub stars ranks only `7d+` entries (`7D+ window`); before then, it ranks shorter observed spans (`Latest observed`).
- GitHub URL normalization differences (`.git`, trailing `/`, mixed case) in `resolveTrendDestination`: links must resolve cleanly to `/tools/[slug]`, `/tools/discovered/[slug]`, or external GitHub without creating 404s.
- Empty or unavailable states (`trends === null`, `snapshot_days < 2`, or filtered search with 0 matches): clean, recoverable UI without `NaN` or broken actions.

---

### Task 1: Pure Trend Calculation, Leaderboard Gating, Filtering, and Link Resolution

**Files:**
- Modify: `lib/trends.ts`
- Modify: `tests/trends.test.mjs`

**Interfaces:**
- Consumes: `RadarProjectTrend`, `RadarTrendsReport` from `@/types/radar`
- Produces in `lib/trends.ts`:
  - `export interface ObservedStarChange { delta: number; elapsedDays: number; fromDate: string; toDate: string; isSevenDayWindow: boolean }`
  - `export interface RisingTrendEntry { project: RadarProjectTrend; change: ObservedStarChange }`
  - `export interface RisingLeaderboardResult { windowMode: "7d" | "observed"; entries: RisingTrendEntry[] }`
  - `export interface TrendLinkTarget { href: string; external: boolean }`
  - `export type TrendDirection = "all" | "gaining" | "declining"`
  - `export type TrendSort = "observed" | "stars" | "name"`
  - `export function getObservedStarChange(project: RadarProjectTrend): ObservedStarChange | null`
  - `export function getRisingTrendEntries(projects: RadarProjectTrend[], limit?: number): RisingLeaderboardResult`
  - `export function resolveTrendDestination(url: string, title: string, radarSlugs: ReadonlySet<string>, discoveredByGithubUrl: ReadonlyMap<string, string>): TrendLinkTarget`
  - `export function filterAndSortTrends(projects: RadarProjectTrend[], options: { query: string; direction: TrendDirection; sort: TrendSort }): RadarProjectTrend[]`

- [ ] **Step 1: Write failing tests in `tests/trends.test.mjs` for `getObservedStarChange`, `getRisingTrendEntries`, `resolveTrendDestination`, and `filterAndSortTrends`**

  Cover:
  1. `getObservedStarChange` returns `change_7d` (`isSevenDayWindow: true`) when present, skips `stars: null` endpoints to find the earliest/latest numeric star observations (`isSevenDayWindow: false`), preserves negative deltas, and returns `null` when fewer than 2 numeric star counts exist.
  2. `getRisingTrendEntries` returns `{ windowMode: "observed", entries }` sorted descending when no project has `change_7d`, and switches strictly to `{ windowMode: "7d", entries }` excluding `<7d` projects as soon as any project has positive `change_7d?.stars`, capped at `limit`.
  3. `resolveTrendDestination` prefers `/tools/[slug]` when `radarSlugs` has the project slug, falls back to `/tools/discovered/[slug]` via `canonicalGithubUrl` lookup in `discoveredByGithubUrl`, and falls back to `{ href: projectUrl, external: true }` otherwise.
  4. `filterAndSortTrends` filters case-insensitively by repository name/title, separates `gaining` (`delta > 0`) vs `declining` (`delta < 0`), and sorts cleanly by `observed`, `stars`, and `name`.

- [ ] **Step 2: Run tests to verify failure**

  Run: `PATH=~/.nvm/versions/node/v22.22.3/bin:$PATH node --experimental-strip-types --test tests/trends.test.mjs`
  Expected: FAIL with missing export errors (`getObservedStarChange`, `getRisingTrendEntries`, etc.).

- [ ] **Step 3: Implement the four exported helpers and types in `lib/trends.ts`**

  Keep local slug/number helpers minimal inside `lib/trends.ts` (avoiding runtime relative `.ts` imports). Ensure `getObservedStarChange` computes exact day span with `elapsedDaysBetween`, `getRisingTrendEntries` separates 7d-positive candidates from observed-positive candidates cleanly, and `resolveTrendDestination` replicates `getProjectSlug` normalization (`title.trim().toLowerCase().split("/").join("--").replace(/[^a-z0-9-]+/g, "-").replace(/-{3,}/g, "--").replace(/^-+|-+$/g, "")`).

- [ ] **Step 4: Run tests to verify pass**

  Run: `PATH=~/.nvm/versions/node/v22.22.3/bin:$PATH pnpm typecheck && PATH=~/.nvm/versions/node/v22.22.3/bin:$PATH pnpm test:unit`
  Expected: PASS (0 TypeScript errors, all Node unit tests green).

---

### Task 2: Safe Cross-Report Link Resolution in `app/trends/page.tsx`

**Files:**
- Modify: `app/trends/page.tsx`

**Interfaces:**
- Consumes: `getRadarReport` (`@/lib/radar`), `getToolsReport` (`@/lib/tool-discovery`), `getProjectSlug` (`@/lib/project-slug`), `canonicalGithubUrl`, `resolveTrendDestination`, `TrendLinkTarget` (`@/lib/trends`)
- Produces: Passes `trends={report?.trends ?? null}` and `linkTargets: Record<string, TrendLinkTarget>` into `<RadarTrendsPage />`

- [ ] **Step 1: Verify how `app/trends/page.tsx` handles missing reports cleanly**

  Note: `app/trends/page.tsx` is a thin Next.js Server Component assembling props from loaders. Ensure `getRadarReport()` and `getToolsReport()` run via `Promise.all` and safely handle `report === null` or `toolsReport === null`.

- [ ] **Step 2: Implement server-side `linkTargets` resolution in `app/trends/page.tsx`**

  Build `radarSlugs = new Set((report?.items ?? []).map((item) => getProjectSlug(item.title)))` and `discoveredByGithubUrl` map from `toolsReport?.items` (checking `tool.url` and `tool.source_urls` via `canonicalGithubUrl`). Map each project in `report?.trends?.projects ?? []` using `resolveTrendDestination` keyed by `canonicalGithubUrl(project.url) ?? project.url`.

- [ ] **Step 3: Verify TypeScript compilation**

  Run: `PATH=~/.nvm/versions/node/v22.22.3/bin:$PATH pnpm typecheck`
  Expected: `tsc --noEmit` exits 0 (note: until Task 3 updates `RadarTrendsPage` props, complete Task 2 & Task 3 checks together if prop type changes — or update `TrendsPageProps` cleanly in Task 3 right before running `typecheck`).

---

### Task 3: Uncrowded Interactive Trends Explorer & Design Token Alignment

**Files:**
- Modify: `components/trends/radar-trends-page.tsx`
- Modify: `components/trends/radar-trends.module.css`

**Interfaces:**
- Consumes: `RadarProjectTrend`, `RadarTrendsReport` (`@/types/radar`), `formatCount`, `formatDisplayDate` (`@/lib/format`), `canonicalGithubUrl`, `filterAndSortTrends`, `getObservedStarChange`, `getRisingTrendEntries`, `TrendDirection`, `TrendLinkTarget`, `TrendSort` (`@/lib/trends`)
- Produces: Client-interactive `RadarTrendsPage({ trends, linkTargets }: TrendsPageProps)` component with `<main className="dashboard-shell" id="main-content">`

- [ ] **Step 1: Refactor `components/trends/radar-trends-page.tsx` as `"use client"` using shared libs**

  - Reuse `formatCount` and `formatDisplayDate` from `@/lib/format` (removing local duplicate formatters).
  - Add `<main className="dashboard-shell" id="main-content">` for skip-link accessibility, and replace uppercase breadcrumb/kicker text with calm sentence-case typography matching `/dashboard` and `/tools`.
  - Add `aria-hidden="true"` to decorative Lucide icons.
  - Render **Gaining GitHub stars** using `getRisingTrendEntries(projects, 8)`:
    - Badge shows `7D+ window` when `windowMode === "7d"`, or `Latest observed` when `windowMode === "observed"`.
    - Row subline states `123,456 stars · compared with Dec 1, 2026 (1d)` cleanly.
  - Render **Tracked repositories** with a single compact control bar (`Search repositories…` input with clear button, `All` / `Gaining` / `Declining` direction buttons with `aria-pressed`, `Sort` select for `Observed change`, `Latest stars`, `Name A–Z`), status line (`Showing X of Y repositories`), and `PAGE_SIZE = 25` pagination (`Show 25 more` + `Show all`).
  - Keep **5 clean table columns**: `Repository`, `Latest stars`, `Observed change` (e.g. `+233 (1d)`), `7d / 30d` (concise combined readout such as `+45 / —` or `Building history`), and `Last observed`.
  - Render `<Link href={target.href}>` for internal targets and `<a href={target.href} target="_blank" rel="noreferrer">` with `ArrowUpRight` for external GitHub fallbacks.

- [ ] **Step 2: Restyle `components/trends/radar-trends.module.css` with global design tokens and generous whitespace**

  - Replace all hardcoded purple hex values (`#6d28d9`, `#7c3aed`, `#6332c5`, `#f5f0ff`, `#ddd6fe`, etc.) with global tokens (`var(--accent)`, `var(--accent-dark)`, `var(--accent-soft)`, `var(--accent-border)`, `var(--surface)`, `var(--page)`, `var(--line)`, `var(--line-strong)`, `var(--ink)`, `var(--muted)`, `var(--soft)`).
  - Style the compact 1-row toolbar (`.explorerControls`, `.searchField`, `.directionGroup`, `.sortField`), pagination bar (`.paginationBar`), external link affordance, and responsive breakpoints (`<= 900px`, `<= 640px`) keeping generous padding and zero horizontal crowding.

- [ ] **Step 3: Run full validation suite & visual Chrome inspection**

  1. Run:
     `PATH=~/.nvm/versions/node/v22.22.3/bin:$PATH pnpm typecheck && PATH=~/.nvm/versions/node/v22.22.3/bin:$PATH pnpm lint && PATH=~/.nvm/versions/node/v22.22.3/bin:$PATH pnpm test:unit && python3 -m unittest discover -s tests -v && PATH=~/.nvm/versions/node/v22.22.3/bin:$PATH pnpm build && git checkout -- tsconfig.json && rm -f next-env.d.ts`
  2. Start built server on an ephemeral port and inspect `/trends` in headless Chrome (`1440px` desktop & `390px` mobile) via `~/.gemini/config/skills/design-taste-frontend/scripts/inspect.mjs`, plus test search/filter/pagination and verify clicking a rotated repo resolves without 404. View screenshots to confirm the UI looks spacious, clean, and uncrowded.

---

## Self-Review Check

- **Spec coverage:** Every spec item (observed-span calculation, `7d+` vs early fallback gating, safe 3-tier link resolution, search + 3-way filter + sort + 25/page pagination, 5-column uncrowded layout, `id="main-content"`, green/stone token alignment, unit tests) maps directly to Tasks 1–3.
- **Type consistency:** `ObservedStarChange`, `RisingLeaderboardResult`, `TrendLinkTarget`, `TrendDirection`, `TrendSort`, `getObservedStarChange`, `getRisingTrendEntries`, `resolveTrendDestination`, `filterAndSortTrends` match identically across Tasks 1, 2, and 3.
- **No placeholders:** Every interface, file path, test scenario, and validation command is concrete.

# Signal Quality Overhaul & Zero-Backend Distribution Loops Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform AI Tech Radar into a high-trust Open-Source AI & Agent Breakout Radar by fixing anti-spam/breakout ranking and Hacker News ingestion, removing non-AI Security and false-positive non-dev role filters, and adding zero-backend distribution loops (`/rss.xml`, `/api/badge/[slug]`, and `reports/latest-digest.md`).

**Architecture:** The TypeScript collection pipeline (`scripts/radar/*`) computes deterministic anti-spam penalties, breakout scores, cross-source convergence metadata, duplicate suppression, and `latest-digest.md`, publishing static JSON/Markdown snapshots to `reports/`. The Next.js 16 App Router layer (`lib/*`, `components/*`, `app/*`) consumes those reports with zero database/auth overhead—using `breakout_score` for default `"signal"` ranking, narrowing filters to verified AI categories and core engineering/creator/research roles, and exposing RSS 2.0 and SVG badge routes.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript (`strict: true`), Node.js 24 (`--experimental-strip-types`), built-in `node:test`, zero new npm dependencies.

**Spec:** [2026-12-03-signal-and-distribution-design.md](file:///home/cosmic-soul/Desktop/ai-tech-radar/docs/superpowers/specs/2026-12-03-signal-and-distribution-design.md)

## Global Constraints

- Zero new runtime npm dependencies in `package.json`.
- Deterministic, source-backed scoring only; every score adjustment and penalty must be visible in `signals` / `score_breakdown` without fabricating demand or extrapolating missing trend days.
- Next.js metadata and UI additions must use existing forest-green/stone CSS tokens (`app/globals.css`) with `>= 13px` readable metadata text.
- Verification gates: `tsc --noEmit`, `tsc -p tsconfig.scripts.json --noEmit`, `eslint .` (`0` errors, `0` warnings), `node --experimental-strip-types --test tests/*.test.mjs`, and `next build`.

## Review Focus

- **XML/SVG XSS & special characters in titles/descriptions:** Repository descriptions containing `&`, `<`, `>`, `"`, or control characters must be XML-escaped cleanly in `lib/rss.ts` and `lib/badge.ts` (pinned in Tasks 5 and 6).
- **Zero-snapshot / missing `trends.json` fallback on badges & breakout scoring:** When `reports/trends.json` is absent or a repo has `< 2` observations, `breakoutRankScore` and `/api/badge/[slug]` must degrade gracefully without throwing or inventing 7d deltas (pinned in Tasks 1 and 6).
- **Rotated-out repo README badges:** A repo in `reports/trends.json` that dropped out of `reports/latest.json` after 30 days must still return HTTP `200` on `/api/badge/[slug]` (pinned in Task 6).
- **URL query param & saved-role backwards compatibility:** Visitors opening stale URLs like `/dashboard?audience=marketers` or `/dashboard?source=Security+%26+Ethical+Hacking` must fall back safely to `"all"` instead of showing an empty broken screen (pinned in Task 3).
- **Hacker News Algolia partial failures & duplicate `objectID`s:** If one of the focused HN topic queries fails transiently while others succeed, `hackerNews()` must still return deduplicated hits from healthy queries rather than failing the whole section (pinned in Task 2).

---

### Task 1: Anti-Spam Penalty & Breakout Velocity Scoring

**Files:**
- Modify: `types/radar.ts:77-155`
- Modify: `scripts/radar/scoring.ts:9-46,180-222`
- Modify: `scripts/radar/report.ts:171-265`
- Test: `tests/collect.test.mjs`

**Interfaces:**
- Produces:
  - `ScoreBreakdown.spam_penalty?: number` in `scripts/radar/scoring.ts`
  - `repoSignalScore(item: RepoEvidenceInput, now?: Date)` applying `-20` when `stars >= 50 && forks === 0`
  - `breakoutRankScore(item: RadarCollectorItem, trendEntry?: RadarProjectTrend | null): number` exported from `scripts/radar/scoring.ts`
  - `RadarItem.breakout_score?: number | null` and `RadarItem.cross_source_signals?: string[]` in `types/radar.ts`

- [ ] **Step 1: Write failing tests in `tests/collect.test.mjs`**

Add unit tests covering:
1. `repoSignalScore` applies `"zero-fork star anomaly: -20"` when `stars: 250, forks: 0` (and does not apply it when `forks >= 1` or `stars < 50`).
2. `breakoutRankScore` ranks a 450-star active repo with a recent release + cross-source convergence (`Hacker News`) above a 250,000-star legacy repo with no recent release or convergence.
3. `breakoutRankScore` adds positive 7d trend velocity safely when a `RadarProjectTrend` with `change_7d.stars.delta > 0` is supplied, and returns a finite score when `trendEntry` is `null`.

- [ ] **Step 2: Run unit test to verify it fails**

Run: `node --experimental-strip-types --test tests/collect.test.mjs`
Expected: FAIL (`breakoutRankScore` not exported / zero-fork penalty assertion fails).

- [ ] **Step 3: Implement `spam_penalty` and `breakoutRankScore` in `scripts/radar/scoring.ts` and `types/radar.ts`**

- Update `RadarItem` in `types/radar.ts` with `breakout_score?: number | null` and `cross_source_signals?: string[]`.
- In `repoSignalScore` (`scripts/radar/scoring.ts`): add `spamPenalty = stars >= 50 && forks === 0 ? 20 : 0`, subtract it in `score = Math.max(0, activity + adoption + forkActivity + completeness - penalty - spamPenalty)`, record `spam_penalty: spamPenalty` when `> 0`, and push `"zero-fork star anomaly: -20"` to `signals`.
- Implement `breakoutRankScore(item, trendEntry)`:
  - Base from `item.score ?? 0`, subtracting `Math.max(0, Math.round((adoption - 12) * 1.2))` when `stars > 25_000` (curbs legacy mega-repo lock-in).
  - Add `+10` if `stars <= 5_000 && forks >= 1` (emerging traction), `+8` if `latest_release_age_days <= 14`, `+10` per `cross_source_signals` entry (capped at `+20`), and `+Math.min(15, Math.round(Math.log10(delta + 1) * 5))` for positive 7d star delta (or observed delta when 7d is `null`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test tests/collect.test.mjs`
Expected: PASS.

---

### Task 2: Fix Hacker News Multi-Query Ingestion, Cross-Source Convergence, Duplicate Collapse & Enrichment Budget

**Files:**
- Modify: `scripts/radar/sources.ts:383-441`
- Modify: `scripts/radar/report.ts:131-269`
- Test: `tests/collect.test.mjs`

**Interfaces:**
- Consumes: `breakoutRankScore` from `scripts/radar/scoring.ts`, `canonicalGithubUrl` from `scripts/build-trends.ts`
- Produces:
  - Multi-query `hackerNews(ctx)` querying `["AI", "LLM", "AI agent", "Model Context Protocol"]` deduplicated by `objectID`, tolerating single-query failures if at least one succeeds
  - `crossReferenceSources(allItems, hnItems, paperItems)` inside `scripts/radar/report.ts` populating `cross_source_signals`
  - Duplicate collapse keeping at most 1 canonical representative per `duplicate_review.group` inside `allItems` and `sections` (preserving full `duplicate_groups`)
  - Breakout-sorted enrichment budget (30 lookups prioritized for `stars <= 25_000` / emerging items before legacy giants)

- [ ] **Step 1: Write failing tests in `tests/collect.test.mjs`**

Add tests covering:
1. `hackerNews` executes focused topic queries, deduplicates overlapping `objectID` hits, filters low-signal stories (`points < 5 && comments < 2`), and succeeds even if 1 of 4 queries fails.
2. `generateRadarReport` collapses a 4-repo `Gemini-Config-Checker-` duplicate group down to **1** canonical item in `payload.items` and `payload.sections` while preserving all 4 names in `payload.duplicate_groups` and `related_repositories`.
3. `generateRadarReport` attaches `cross_source_signals: ["Hacker News", "Hugging Face Daily Papers"]` when a GitHub repo URL matches an HN story `external_url` and an HF paper `discussion_url` (`githubRepo`).
4. `generateRadarReport` allocates README/release enrichment lookups to emerging/breakout repos ahead of a 300k-star incumbent when total candidates exceed 30.

- [ ] **Step 2: Run unit test to verify it fails**

Run: `node --experimental-strip-types --test tests/collect.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Implement HN multi-query fix, cross-source linking, duplicate collapse, and breakout sorting in `sources.ts` and `report.ts`**

- In `scripts/radar/sources.ts`, update `hackerNews()` to query `["AI", "LLM", "AI agent", "Model Context Protocol"]` with `mapWithConcurrency(..., 4, ...)`, deduplicate by `objectID`, filter `points >= 5 || comments >= 2`, and throw only if *all* queries fail.
- In `scripts/radar/report.ts`:
  - Cross-reference canonical GitHub URLs from HN items and HF Daily Papers onto matching GitHub items (`cross_source_signals`).
  - Collapse duplicate groups after `findDuplicateGroups()` so only the highest-ranked representative per group stays in `allItems` and each section's `items` list (while `duplicate_groups` retains every cluster).
  - Read optional `reports/trends.json` safely (`loadTrendsMap`) if present, compute `item.breakout_score = breakoutRankScore(item, trendEntry)`, prioritize breakout/emerging candidates (`stars <= 25_000`) for the 30 enrichment lookups, and re-compute `breakout_score` + sort `top_discoveries` by `breakout_score` after release metadata is attached.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test tests/collect.test.mjs`
Expected: PASS.

---

### Task 3: Remove Non-AI Security Lane & False-Positive Role Filters

**Files:**
- Modify: `scripts/radar/sources.ts:124-139,647-711`
- Modify: `scripts/radar/classifiers.ts:32-45,112-161,197-249`
- Modify: `types/radar.ts:1-23`
- Modify: `lib/radar-categories.ts:1-308`
- Modify: `components/dashboard/dashboard-constants.ts:1-120`
- Modify: `components/dashboard/dashboard-sidebar.tsx:1-300`
- Modify: `components/dashboard/radar-dashboard.tsx:67-350`
- Modify: `components/discoveries/discovery-card.tsx:40-115`
- Modify: `components/tools/tools-directory.tsx:1-265`
- Modify: `tests/collect.test.mjs`, `tests/radar-categories.test.mjs`, `tests/project-identity.test.mjs`

**Interfaces:**
- Consumes: `AudienceFilter` (`"all" | "developers" | "founders" | "creators" | "researchers"`)
- Produces: Clean AI-only `SOURCES` in `scripts/radar/sources.ts`, narrowed `ExtendedAudienceKey = "researchers"` in `types/radar.ts`, and `ToolsDirectory` without `"Roles & use cases"` regex bar.

- [ ] **Step 1: Update unit tests first (`tests/radar-categories.test.mjs`, `tests/collect.test.mjs`, `tests/project-identity.test.mjs`)**

- Update `tests/radar-categories.test.mjs` to assert only `"researchers"` exists in `EXTENDED_ROLE_DEFINITIONS`, verify `matchesAudience` still differentiates `developers`, `founders`, `creators`, and `researchers`, and verify `audienceSignalValue` prioritizes `breakout_score` when present.
- Remove `securityTools` / `securityMaintenance` assertions in `tests/collect.test.mjs` and assert `SOURCES` contains no `"Security & Ethical Hacking"` source.

- [ ] **Step 2: Run tests to verify they fail against current code**

Run: `node --experimental-strip-types --test tests/radar-categories.test.mjs tests/collect.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Implement focused taxonomy cleanup across collector, lib, and UI**

- Remove `securityTools` from `SOURCES` in `scripts/radar/sources.ts` and drop `SECURITY_*` classifier dead code from `scripts/radar/classifiers.ts` (keep `lib/security-tool-role.ts` harmless or remove unused imports cleanly).
- Narrow `ExtendedAudienceKey = "researchers"` in `types/radar.ts` and `EXTENDED_ROLE_DEFINITIONS` in `lib/radar-categories.ts`.
- Update `audienceSignalValue` in `lib/radar-categories.ts` so default `"signal"` sorting orders GitHub items by `item.breakout_score ?? item.score ?? -1` (preserving audience boosts for creators/founders/researchers).
- Remove `SECURITY_CATEGORY` / `SECURITY_SUBCATEGORIES` sidebar controls and `securityType` / `maintenanceStatus` security-only filters from `DashboardSidebar` and `RadarDashboard`, ensuring unknown `?audience=` / `?source=` URL params fall back cleanly to `"all"`.
- Remove the `"Roles & use cases"` regex filter bar from `components/tools/tools-directory.tsx`.

- [ ] **Step 4: Run typecheck, lint, and tests to verify**

Run: `./node_modules/.bin/tsc --noEmit && ./node_modules/.bin/tsc -p tsconfig.scripts.json --noEmit && ./node_modules/.bin/eslint . && node --experimental-strip-types --test tests/*.test.mjs`
Expected: PASS (`0` errors, `0` warnings).

---

### Task 4: Automated Top-5 Breakout Digest (`reports/latest-digest.md`)

**Files:**
- Modify: `scripts/radar/report.ts:244-285`
- Test: `tests/collect.test.mjs`

**Interfaces:**
- Produces: `buildDigestMarkdown(payload): string` exported from `scripts/radar/report.ts`, written to `reports/latest-digest.md` by `writeRadarReports()`.

- [ ] **Step 1: Write failing test in `tests/collect.test.mjs`**

Add test asserting `buildDigestMarkdown` formats Top 5 breakout repositories (prioritizing `breakout_score`, omitting >25k incumbents unless cross-source), plus Top HF Demo, Top HF Paper, and Top HN Thread sections cleanly without undefined fields.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/collect.test.mjs`
Expected: FAIL (`buildDigestMarkdown` not exported).

- [ ] **Step 3: Implement `buildDigestMarkdown` and write `reports/latest-digest.md` in `scripts/radar/report.ts`**

- Implement `buildDigestMarkdown(payload)` and include `fs.writeFile(path.join(root, "latest-digest.md"), digestMarkdown, "utf8")` inside `writeRadarReports()`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --experimental-strip-types --test tests/collect.test.mjs`
Expected: PASS.

---

### Task 5: RSS 2.0 Distribution Feed (`/rss.xml`) & Metadata Discovery

**Files:**
- Create: `lib/rss.ts`
- Create: `app/rss.xml/route.ts`
- Modify: `app/layout.tsx:34-37`
- Create: `tests/rss.test.mjs`

**Interfaces:**
- Produces:
  - `buildRssFeedXml(report: RadarReport, options: { siteUrl: string; category?: string | null; lane?: string | null; limit?: number }): string` in `lib/rss.ts`
  - `GET /rss.xml` route handler in `app/rss.xml/route.ts` returning `application/rss+xml; charset=utf-8`

- [ ] **Step 1: Write failing tests in `tests/rss.test.mjs`**

Test XML escaping (`&`, `<`, `>`), `?lane=agents` and `?category=` filtering, breakout ordering, `pubDate` RFC-822 formatting, and empty-report graceful channel output.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/rss.test.mjs`
Expected: FAIL (`lib/rss.ts` missing).

- [ ] **Step 3: Implement `lib/rss.ts`, `app/rss.xml/route.ts`, and `alternates.types` in `app/layout.tsx`**

- Build pure XML serializer `buildRssFeedXml` in `lib/rss.ts` (top 30 items sorted by `breakout_score ?? score ?? -1`).
- Implement `app/rss.xml/route.ts` with `export const revalidate = 300`, `Cache-Control: public, s-maxage=300, stale-while-revalidate=600`.
- Add `"application/rss+xml": "/rss.xml"` to `metadata.alternates.types` in `app/layout.tsx`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test tests/rss.test.mjs`
Expected: PASS.

---

### Task 6: Embeddable Maintainer SVG Badge (`/api/badge/[slug]`) & Copy Snippet on `/tools/[slug]`

**Files:**
- Create: `lib/badge.ts`
- Create: `app/api/badge/[slug]/route.ts`
- Create: `components/tools/badge-embed.tsx`
- Modify: `app/tools/[slug]/page.tsx:259-295`
- Modify: `app/globals.css`
- Create: `tests/badge.test.mjs`

**Interfaces:**
- Consumes: `getRadarReport`, `getTrendsReport` (`lib/radar.ts`), `getProjectSlug` (`lib/project-slug.ts`), `getObservedStarChange` (`lib/trends.ts`)
- Produces:
  - `resolveBadgeModel(slug: string, report: RadarReport | null, trends: RadarTrendsReport | null)` and `renderBadgeSvg(model)` in `lib/badge.ts`
  - `GET /api/badge/[slug]` in `app/api/badge/[slug]/route.ts` returning `image/svg+xml` (`200` for live or rotated-out trends repo; `404` clean `"not tracked"` SVG when absent from both)
  - `<BadgeEmbed slug={slug} siteUrl={siteUrl} />` rendered in `/tools/[slug]` sidebar only when the project is a GitHub repository

- [ ] **Step 1: Write failing tests in `tests/badge.test.mjs`**

Test:
1. Active repo in `latest.json` renders score + 7d delta (or observed delta fallback when `change_7d` is `null`).
2. Rotated-out repo absent from `latest.json` but present in `trends.json` resolves as `found: true` (`200`) showing star count / observed delta.
3. Unknown slug resolves `found: false` (`404`) with `"not tracked"` SVG.
4. XML escaping prevents malformed SVG on special characters.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/badge.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Implement `lib/badge.ts`, `app/api/badge/[slug]/route.ts`, `components/tools/badge-embed.tsx`, and wire into `app/tools/[slug]/page.tsx`**

- Style SVG cleanly using `#1f2421` (label background) and `#1f5c40` (forest-green value background) with accessible `<title>` and width sizing.
- Add `<BadgeEmbed />` inside `app/tools/[slug]/page.tsx` aside panel **only when** `item.url` or `item.external_url` points to `github.com`, keeping metadata text `>= 13px` in `app/globals.css`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test tests/badge.test.mjs`
Expected: PASS.

---

### Task 7: Live Pipeline Validation & Full Verification Gate

**Files:**
- Modify: `reports/*` (regenerated by live collector scripts if network APIs succeed)
- Verify: All modified files

- [ ] **Step 1: Run full static & unit test checks**

Run: `./node_modules/.bin/tsc --noEmit && ./node_modules/.bin/tsc -p tsconfig.scripts.json --noEmit && ./node_modules/.bin/eslint . && node --experimental-strip-types --test tests/*.test.mjs`
Expected: Exit `0`, `0` ESLint warnings/errors, all tests passing.

- [ ] **Step 2: Run live collector scripts & inspect generated outputs**

Run: `node --experimental-strip-types scripts/collect.ts && node --experimental-strip-types scripts/discover-tools.ts && node --experimental-strip-types scripts/build-trends.ts`
Verify:
- `reports/latest.json` has `0` Security & Ethical Hacking items, `> 2` Hacker News items, `> 0` Hugging Face Daily Papers, `0` duplicate `Gemini-Config-Checker-` cluster clones in `items`, and `top_discoveries` led by breakout/emerging projects rather than 400k-star zombies.
- `reports/latest-digest.md` is generated and readable.

- [ ] **Step 3: Run production Next.js build**

Run: `./node_modules/.bin/next build`
Expected: Exit `0`, `/rss.xml` and `/api/badge/[slug]` listed in route output.

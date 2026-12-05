# Breakout-First Rising & Non-GitHub Discovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exclude mega-repos from leading Rising views so early/mid-size breakouts rank first, and strengthen Product Hunt, Hugging Face Spaces (`trendingScore`), and Show HN discovery in Live Apps & Demos (`/tools`).

**Architecture:**
1. Ranking updates in `lib/front-page.ts`, `components/dashboard/radar-dashboard.tsx`, and `components/tools/tools-directory.tsx` enforce a `25,000`-star ceiling and `Established AI projects` exclusion on Rising carousels, ranking breakouts by relative `%` star growth and promoting live SaaS/HF Space apps in `/tools` trending.
2. Collector updates in `scripts/discover-tools.ts`, `scripts/tools/filters.ts`, `types/radar.ts`, `lib/tool-discovery.ts`, `lib/radar-categories.ts`, `lib/tech-icon-kind.ts`, and `components/tools/*` add zero-key Product Hunt Atom feed ingestion, `sort=trendingScore` Hugging Face Spaces discovery, and balanced per-source candidate & verification quotas.

**Tech Stack:** Next.js 16 (App Router, TypeScript), Node 22 native test runner (`--experimental-strip-types`), ESLint, TSX.

**Spec:** `docs/superpowers/specs/2026-12-03-breakout-rising-and-non-github-discovery-design.md`

## Global Constraints
- `RISING_MAX_STARS = 25_000`; `Established AI projects` and repos with `stars > 25_000` are excluded from **Rising** carousels and never outrank true `<= 25_000`-star gainers in **Rising** sort modes.
- Zero external API secrets required (`product_hunt` uses public Atom feeds on `producthunt.com/feed`; never request or bypass `/r/p/...` HTTP `403` redirects).
- Every verified tool record must validate against `isDiscoveredTool()` in `lib/tool-discovery.ts` and preserve accurate source provenance.
- `lib/*.ts` imported by tests must avoid extensionless relative imports so `node --experimental-strip-types --test` runs cleanly.

## Review Focus
- **Empty non-mega Rising fallback:** If a partial report contains zero repos `<= 25,000` stars, `selectFrontPageHighlights` must degrade cleanly (`trendingRepos: []`) without throwing or fabricating numbers.
- **Small base-star explosion (`stars < 20`):** A `2`-star repo gaining `+10` stars (`+500%`) must not falsely beat a legitimate `300`-star repo gaining `+200` stars (`MIN_GROWTH_BASE_STARS = 20` guards `growthPercent`).
- **XML entity & CDATA decoding in Product Hunt Atom:** Encoded titles/links (`&amp;`, CDATA, multiline whitespace) in `<entry>` must decode cleanly without accepting non-HTTP URLs (`javascript:`, etc.).
- **Source flooding:** 100+ high-star GitHub candidates or 50 HN items must never crowd out `product_hunt` or `huggingface` within `MAX_CANDIDATES` (100) or `MAX_PAGE_VERIFICATIONS` (60).
- **Backward compatibility of cached `reports/tools.json`:** Existing snapshots without `product_hunt` entries continue to pass `validateToolsReport()`, and `DiscoveredToolDetails` / `ToolsDirectory` handle both `product_hunt` and legacy records seamlessly.

---

### Task 1: Breakout-First Rising Ranking & Carousels

**Files:**
- Modify: `lib/front-page.ts`
- Modify: `components/dashboard/radar-dashboard.tsx:258-288`
- Modify: `components/tools/tools-directory.tsx:137-200`
- Test: `tests/front-page.test.mjs`

**Interfaces:**
- Produces:
  - `export const RISING_MAX_STARS = 25_000` in `lib/front-page.ts`
  - `export function isRisingRepoCandidate(item: RadarItem): boolean` in `lib/front-page.ts`
  - `export function risingVelocityScore(stars: number | undefined, delta: number | null, growthPercent: number | null): number` in `lib/front-page.ts`
- Consumes: `readObservedTrend` / `buildTrendDeltaMap` (`deltaStars`, `growthPercent`), `MIN_GROWTH_BASE_STARS` (from `@/lib/trends`).

- [ ] **Step 1: Write failing unit tests in `tests/front-page.test.mjs`**

Add tests asserting:
1. `"selectFrontPageHighlights excludes Established AI projects and >25k-star mega-repos from trendingRepos"`:
   - `mega/established-480k` (`category: "Established AI projects"`, `stars: 487_000`, delta `+1300`, `+0.3%`) is excluded from `trendingRepos`.
   - `mega/large-50k` (`category: "New AI projects"`, `stars: 50_000`, delta `+900`, `+1.8%`) is excluded from `trendingRepos`.
   - `mid/breakout-1k` (`stars: 1000 -> 1300`, delta `+300`, `+30%`) ranks ahead of `large/slow-18k` (`stars: 18_000 -> 18_400`, delta `+400`, `+2.2%`) because `%` growth + early breakout score leads raw delta.
2. `"selectFrontPageHighlights ranks SaaS/Web App and HF Space tools ahead of mega-star GitHub repos in trendingApps"`:
   - Verified `product_hunt` / `hacker_news` (`points: 45`) and `huggingface` (`likes: 60`) beat a `200,000`-star legacy GitHub repo (`n8n`-style) in `trendingApps`.

- [ ] **Step 2: Run test to verify failure**

Run: `node --experimental-strip-types --test tests/front-page.test.mjs`
Expected: FAIL because `mega/established-480k` / `mega/large-50k` currently appear in `trendingRepos`.

- [ ] **Step 3: Implement breakout ranking in `lib/front-page.ts`**

- Export `RISING_MAX_STARS = 25_000`, `isRisingRepoCandidate(item: RadarItem): boolean` (returns `false` for `Established AI projects` and `(item.stars ?? 0) > RISING_MAX_STARS`, as well as HN paper/thread URLs), and `risingVelocityScore(stars, delta, growthPercent)`.
- Update `selectFrontPageHighlights` `repoCandidates` to filter with `isRisingRepoCandidate`, score using `growthPercent` (capped reasonably, e.g. `Math.min(growthPercent, 300) * 1.4`) + bounded delta (`Math.min(delta, 400) * 0.25`) + `breakout_score` + `isNewOrEmerging` boost.
- Update `appCandidates` in `selectFrontPageHighlights` so `product_hunt` / `hacker_news` (`SaaS / Web App`) and `huggingface` (`HF Space`) receive a platform bonus and repos with `(stars ?? 0) > RISING_MAX_STARS` do not get the `+1000` delta boost.

- [ ] **Step 4: Align `"rising"` sort in `components/dashboard/radar-dashboard.tsx` and `components/tools/tools-directory.tsx`**

- In `radar-dashboard.tsx`, for `sort === "rising"`, prioritize `stars <= RISING_MAX_STARS` gainers ranked by `risingVelocityScore` ahead of `> RISING_MAX_STARS` repos.
- In `tools-directory.tsx`, for `sort === "rising"`, rank non-mega gaining tools (`stars <= RISING_MAX_STARS` or active HN points / HF likes) ahead of mega-repos.

- [ ] **Step 5: Run test to verify pass**

Run: `node --experimental-strip-types --test tests/front-page.test.mjs`
Expected: PASS

---

### Task 2: Add `product_hunt` Source Schema, Filters, and UI Support

**Files:**
- Modify: `types/radar.ts:168-190`
- Modify: `lib/tool-discovery.ts:27-37`
- Modify: `lib/front-page.ts:221-230` (`resolveAppSurfaceLabel`)
- Modify: `lib/radar-categories.ts:292-350` (`matchesToolAudience`)
- Modify: `lib/tech-icon-kind.ts:28-53`
- Modify: `components/tools/tools-directory.tsx:41-96` (`SOURCE_FILTERS`, `sourceLabel`, `verificationLabel`)
- Modify: `components/tools/discovered-tool-details.tsx:21-26` (`SOURCE_TYPE_LABELS`)
- Test: `tests/tool-discovery.test.mjs`
- Test: `tests/radar-categories.test.mjs`
- Test: `tests/tech-icon.test.mjs`

**Interfaces:**
- Produces:
  - `ToolDiscoverySourceType = "github" | "hacker_news" | "huggingface" | "product_hunt"` in `types/radar.ts`
  - `isDiscoverySource()` accepting `"product_hunt"` in `lib/tool-discovery.ts`
  - `matchesToolAudience()` matching `product_hunt` tools across `founders`, `creators`, `designers`, and `marketers` (category/text-driven) while gating `developers` appropriately.

- [ ] **Step 1: Write failing tests in `tests/tool-discovery.test.mjs` and `tests/radar-categories.test.mjs`**

1. In `tests/tool-discovery.test.mjs`: assert `isDiscoveredTool()` accepts a `product_hunt` tool with `verification.method = "product_hunt_atom_feed"` and `discovery_sources: [{ type: "product_hunt", url: "https://www.producthunt.com/products/clipzo", published_at: "2026-12-03T00:00:00Z" }]`.
2. In `tests/radar-categories.test.mjs`: assert `matchesToolAudience()` classifies a `product_hunt` SaaS design tool under `"designers"` and `"founders"` and a `product_hunt` SEO/growth tool under `"marketers"` and `"founders"`.

- [ ] **Step 2: Run tests to verify failure**

Run: `node --experimental-strip-types --test tests/tool-discovery.test.mjs tests/radar-categories.test.mjs`
Expected: FAIL with `isDiscoveredTool(...) === false`.

- [ ] **Step 3: Implement schema, audience rules, icons, and UI labels**

- Update `types/radar.ts`: add `"product_hunt"` to `ToolDiscoverySourceType`.
- Update `lib/tool-discovery.ts`: allow `"product_hunt"` in `isDiscoverySource()`.
- Update `lib/front-page.ts`: map `product_hunt` -> `"SaaS / Web App"` in `resolveAppSurfaceLabel`.
- Update `lib/radar-categories.ts`: in `matchesToolAudience`, treat `verification.method === "product_hunt_atom_feed"` or `source.type === "product_hunt"` as public SaaS launches for `"founders"` (unless backend infra), and keep category/signal matching working for `"creators"`, `"designers"`, `"marketers"`.
- Update `lib/tech-icon-kind.ts`: handle `"product_hunt"` nicely alongside `"hackernews"` / category icons (e.g. falls through to `"design"` / `"marketing"` / `"media"` / `"agent"` category icons if present, otherwise `"hackernews"` or `"code"`).
- Update `components/tools/tools-directory.tsx`: add `{ id: "product_hunt", label: "Product Hunt" }` to `SOURCE_FILTERS`, map `"product_hunt"` -> `"Product Hunt"` in `sourceLabel()`, and `"product_hunt_atom_feed"` -> `"Product Hunt feed"` in `verificationLabel()`.
- Update `components/tools/discovered-tool-details.tsx`: add `product_hunt: "Product Hunt launch"` to `SOURCE_TYPE_LABELS` and surface a `"Product Hunt launch"` secondary button cleanly.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --experimental-strip-types --test tests/tool-discovery.test.mjs tests/radar-categories.test.mjs tests/tech-icon.test.mjs`
Expected: PASS

---

### Task 3: Strengthen Non-GitHub Tool Collectors & Quotas (`scripts/discover-tools.ts`, `scripts/tools/filters.ts`)

**Files:**
- Modify: `scripts/tools/filters.ts`
- Modify: `scripts/discover-tools.ts`
- Test: `tests/discover-tools.test.mjs`

**Interfaces:**
- Produces:
  - `export const PRODUCT_HUNT_FEEDS: readonly string[]` in `scripts/discover-tools.ts`
  - `export function parseProductHuntAtomFeed(xml: string): CandidateRecord[]` in `scripts/discover-tools.ts`
  - `export async function productHuntCandidates(now?: Date, deps?: ToolDiscoveryDependencies): Promise<[CandidateRecord[], string[]]>` in `scripts/discover-tools.ts`
  - Updated `discoverTools(options?: { ..., collectProductHunt?: typeof productHuntCandidates })` accepting optional `collectProductHunt` mock and verifying `product_hunt` candidates via `product_hunt_atom_feed` (never calling `/r/p/...` HTTP 403 redirects).

- [ ] **Step 1: Write failing unit tests in `tests/discover-tools.test.mjs`**

Add tests for:
1. `parseProductHuntAtomFeed` decodes Atom `<entry>` XML (including HTML entities like `&amp;`, tagline text, `<link rel="alternate" href="https://www.producthunt.com/products/clipzo" />`, ignores non-HTTP URLs, handles empty/malformed feed safely).
2. `huggingfaceSpaceCandidates` requests `sort=trendingScore` (preserving the 7-filter count assertion on existing test) and retains interactive design/image/video/speech Spaces even when descriptions omit literal `"image generation"` phrases.
3. `discoverTools` under a GitHub mega-star flood (`110` GitHub items with high stars) preserves balanced quotas for `product_hunt`, `hacker_news`, and `huggingface` items within `MAX_CANDIDATES` and `MAX_PAGE_VERIFICATIONS`, and accepts verified `product_hunt` launches cleanly without probing blocked redirects.

- [ ] **Step 2: Run test to verify failure**

Run: `node --experimental-strip-types --test tests/discover-tools.test.mjs`
Expected: FAIL (`parseProductHuntAtomFeed` / `productHuntCandidates` not defined).

- [ ] **Step 3: Implement non-GitHub collectors, expanded filters, and quotas**

- In `scripts/tools/filters.ts`:
  - Expand `TOOL_EVIDENCE_TERMS` for practical designer/marketer/creator capabilities (`"image editing"`, `"video editing"`, `"face swap"`, `"3d"`, `"text to image"`, `"image to video"`, `"brand"`, `"newsletter"`, `"analytics"`, `"presentation"`, `"slide"`, `"diagram"`).
  - Update `toolCategory()` so `"3d"`, `"face swap"`, `"outpaint"`, `"image editing"` map to `"Generative media"`, UI/design tools map to `"Design & UI/UX"`, and growth/brand/newsletter/analytics map to `"Marketing & growth"`.
  - Add `decodeXmlEntities(value: string)` helper if needed in `scripts/discover-tools.ts`.
- In `scripts/discover-tools.ts`:
  - Add `PRODUCT_HUNT_FEEDS`: `artificial-intelligence`, `design-tools`, `marketing`, `productivity`.
  - Add `fetchText` helper or `fetchPublicText` dependency to read Atom XML cleanly, implement `parseProductHuntAtomFeed()` + `productHuntCandidates()` respecting cutoff window (`30` days) and `EXCLUSION_TERMS`.
  - Update `HUGGING_FACE_FILTERS` (7 interactive filters: `"image-generation"`, `"image-editing"`, `"video-generation"`, `"text-to-speech"`, `"automatic-speech-recognition"`, `"3d"`, `"agents"`) and switch `sort` from `"lastModified"` to `"trendingScore"`; loosen `isToolCandidate` check for curated Hugging Face task-filter results to require `!EXCLUSION_TERMS` + `hasUsefulDescription()` (or non-empty capability description `>= 25` chars) + `likes >= 2` or capability match.
  - Update `selectTopCandidates` and `selectVerificationIndices` to enforce per-source reserved quotas (up to 25 each from `product_hunt`, `hacker_news`, and `huggingface` before filling remaining capacity with `github`) so GitHub star counts cannot drown out live apps & Spaces.
  - In `discoverTools()`: run `[runGithub, runHn, runHf, runPh]` in parallel; verify `product_hunt` items via `verification.method = "product_hunt_atom_feed"` directly (never requesting `/r/p/...`); if `huggingface` Space HTTP meta check fails/times out on edge challenges, fall back cleanly to `verification.method = "huggingface_space_api"` since metadata already came from Hugging Face API; include `"Product Hunt Atom Feeds"` in `report.sources`.

- [ ] **Step 4: Run unit tests to verify pass**

Run: `node --experimental-strip-types --test tests/discover-tools.test.mjs tests/front-page.test.mjs tests/tool-discovery.test.mjs tests/radar-categories.test.mjs`
Expected: PASS

---

### Task 4: Refresh Feed Data, Run Full Verification & Live UI Check

**Files:**
- Regenerate: `reports/tools.json` (and daily snapshot if appropriate)
- Verify: `reports/radar.json` (read-only check that Rising excludes mega-repos)

- [ ] **Step 1: Run `discover-tools` collector against live public APIs**

Run: `npx tsx scripts/discover-tools.ts` (with Node v22 in PATH) and inspect category/source counts in `reports/tools.json` (confirm `product_hunt`, `huggingface`, and `hacker_news` counts > 0 and Designer/Marketer counts improved).

- [ ] **Step 2: Run full project checks**

Run: `pnpm typecheck && pnpm lint && pnpm test:unit && pnpm build`
Expected: 0 TypeScript errors, 0 ESLint errors, all unit tests passing, Next.js build succeeding.

- [ ] **Step 3: Inspect live `/` and `/tools` UI**

Restart dev/preview server if needed and run `inspect.mjs` across `/`, `/tools`, and `/dashboard` to confirm non-GitHub apps and non-mega-repo breakouts lead Trending/Rising with zero horizontal overflow across desktop (`1440px`), tablet (`768px`), and mobile (`390px`).

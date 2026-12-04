# News Page, Hero App/Repo Preview & Description Upgrades Plan

**Goal:** Implement the standalone `/news` News & Blog page with `News` header navigation, upgrade `HeroRadarPreview` to showcase today's top app/tool alongside today's top breakout repo, and add Watchlist saving + cross-links across every project/app description page.

**Spec:** `docs/superpowers/specs/2026-12-04-news-page-and-rich-descriptions-design.md`

## Tasks

### Task 1: News Aggregator Schema, Parser & Dispatch Builder (`lib/news.ts`, `scripts/collect-news.ts`)
- **Test (`tests/news.test.mjs`):**
  - Parses RSS 2.0 (`<item>`) and Atom (`<entry>`) feeds cleanly (stripping HTML, decoding entities, validating `http`/`https` links only, rejecting non-HTTP URLs).
  - Deduplicates cross-posted articles by canonical URL and builds **Daily Radar Dispatch** bullets from `RadarReport` (`top_discoveries`, release tags, HF Daily Papers).
  - Validates snapshot schema (`validateNewsReport`) and degrades cleanly when external feeds fail.
- **Implement:** `types/radar.ts` (add `NewsArticle`, `NewsReport` types), `lib/news.ts` (RSS/Atom parser, HN story fetcher, Radar Dispatch builder, `getNewsReport()` with live/snapshot caching), and `scripts/collect-news.ts` (using `fetchPublicText` / `fetchPublicJson` from `./shared/http.ts`).

### Task 2: Standalone `/news` Page + `News` Header Nav Link (`SiteHeader`, `app/news/page.tsx`, `app/sitemap.ts`)
- **Modify:** `components/layout/site-header.tsx`, `app/sitemap.ts`, `app/globals.css`.
- **Create:** `components/news/news-page.tsx`, `app/news/page.tsx`.
- **Implement:** Clean editorial news/blog layout with standalone **Today's Radar Dispatch** card (linking directly into project `/tools/[slug]` pages), source/topic filter pills (`All`, `AI Labs`, `Engineering`, `Industry News`, `Community & Papers`), search bar, and responsive CSS with zero horizontal overflow.

### Task 3: Hero Preview Dual Repo + App Switcher & Description Page Watchlist Upgrades
- **Modify:** `components/landing/hero-radar-preview.tsx`, `components/landing/landing-page.tsx`, `app/tools/[slug]/page.tsx`, `components/tools/discovered-tool-details.tsx`, `app/tools/discovered/[slug]/page.tsx`, `components/dashboard/saved-updates-panel.tsx`, `app/globals.css`.
- **Create:** `components/tools/watchlist-toggle-button.tsx`.
- **Implement:**
  - `HeroRadarPreview` switcher (`Today's repo` | `Today's app & tool`) showing `featuredRepo` and `featuredApp` with direct links to their description pages (`/tools/[slug]` and `/tools/discovered/[slug]`).
  - `WatchlistToggleButton` (`Save to Watchlist` / `In Watchlist`) on both `/tools/[slug]` and `/tools/discovered/[slug]`, plus cross-linking matching GitHub repos from `/tools/discovered/[slug]` to `/tools/[slug]`.

### Task 4: Refresh `reports/news.json`, Run Full Verification & Live UI Inspection
- Run `node --experimental-strip-types scripts/collect-news.ts` to populate `reports/news.json`.
- Run `pnpm typecheck && pnpm lint && pnpm test:unit && pnpm build`.
- Inspect rendered screenshots of `/`, `/news`, `/tools/[slug]`, and `/tools/discovered/[slug]` across `1440px`, `768px`, and `390px`.

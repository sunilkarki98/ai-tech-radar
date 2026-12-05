# Breakout-First Rising Ranking & Strengthened Non-GitHub Tool Discovery

**Date:** 2026-12-03  
**Approach:** Approach A — Zero-key public feeds + Balanced Source Quotas + `25,000`-star Rising ceiling

## Why & Goals
- Stop established mega-repos (e.g., 200k–480k+ star projects like `morluto/rea`, `firecrawl`, `n8n`) from crowding out genuinely new small/mid-size breakouts in **Rising** carousels and **Rising** sort modes.
- Rebalance **Live Apps & Demos** (`/tools`) away from GitHub-heavy `Open-Source Apps` so visitors—including **Designers**, **Marketers**, and **Creators**—discover true browser-runnable apps, SaaS launches, and active **Hugging Face Spaces**.

## Non-Goals & Anti-Goals
- Do not require a `PRODUCT_HUNT_TOKEN` API key or scrape/bypass Product Hunt's `/r/p/...` HTTP `403` redirects.
- Do not fabricate metrics or inflate missing velocity counts.
- Do not add low-signal un-described draft HF Spaces back into the live feed.

## Design Decisions (Approved Approach A)

### 1. Breakout-Only Rising Ranking
- **Cap & category exclusion (`lib/front-page.ts`):**
  - `trendingRepos` excludes `Established AI projects` and any repository with `stars > 25_000`.
  - Ranks candidates by observed `%` star growth (`growthPercent`) combined with capped early-stage delta velocity and `breakout_score`, so a rising `300 -> 600` star repo (`+100%`) leads over an older `400k`-star repo gaining `+0.3%`.
  - `trendingApps` balances **SaaS / Web App** (Product Hunt & Show HN) and **HF Space** apps ahead of legacy high-star GitHub apps (de-weighting raw GitHub star volume for repos above `25,000` stars).
- **Dashboard & Tools "Rising" Sort (`components/dashboard/radar-dashboard.tsx`, `components/tools/tools-directory.tsx`):**
  - Sort **"Rising fastest (+stars)"** / **"Rising velocity (+stars)"** scores breakouts under `25,000` stars ahead of mega-repos, weighted by relative growth rate plus positive delta rather than raw star delta alone.

### 2. Strengthen Non-GitHub Tool Discovery (`scripts/discover-tools.ts`, `scripts/tools/filters.ts`)
- **Product Hunt Atom source (`product_hunt`):**
  - Fetch zero-key public Atom feeds:
    - `https://www.producthunt.com/feed?category=artificial-intelligence`
    - `https://www.producthunt.com/feed?category=design-tools`
    - `https://www.producthunt.com/feed?category=marketing`
    - `https://www.producthunt.com/feed?category=productivity`
  - Parse `<entry>` items (`title`, `<link rel="alternate" href="https://www.producthunt.com/products/...">`, `<published>`, description snippet) and classify category/audience roles. Verify using feed provenance (`verification.method = "product_hunt_atom_feed"`) without probing or bypassing `/r/p/...` redirects.
- **Hugging Face Spaces via `trendingScore` (`huggingfaceSpaceCandidates`):**
  - Replace `sort=lastModified` with `sort=trendingScore` (with `direction=-1`), focusing on active interactive app categories (`text-generation`, `image-generation`, `image-editing`, `text-to-speech`, `automatic-speech-recognition`, `video-generation`, `3d`, `agents`, `mcp`, `design`) and accepting Spaces returned by the Hugging Face API cleanly (`verification.method = "huggingface_space_api"` when HTML meta fetch is unavailable/partial).
- **Balanced Candidate Selection & Verification Budgets:**
  - Replace single raw-score greedy eviction in `selectTopCandidates()` / `selectVerificationIndices()` so **Product Hunt**, **Hacker News (Show HN)**, and **Hugging Face Spaces** each get guaranteed candidate & verification quotas alongside Open-Source Apps instead of being crowded out by mega-star GitHub repos.
- **Schema & UI Support (`types/radar.ts`, `lib/tool-discovery.ts`, `components/tools/tools-directory.tsx`, `components/tools/discovered-tool-details.tsx`, `lib/front-page.ts`, `lib/tech-icon-kind.ts`):**
  - Add `"product_hunt"` to `ToolDiscoverySourceType`, schema validator (`isDiscoverySource`), `SOURCE_FILTERS` (`SaaS & Product Hunt` / `Web Launches`), `sourceLabel()`, `verificationLabel()`, and detail views.

### 3. Verification
- Unit tests covering breakout ceiling (`> 25k` excluded from Rising), growth-percent ranking, Product Hunt Atom feed parsing, `product_hunt` schema validation, `trendingScore` HF Spaces collection, and balanced source quotas.
- Re-run `scripts/discover-tools.ts` (and `collect.ts` if needed) to refresh local `reports/tools.json`, plus full `pnpm typecheck && pnpm lint && pnpm test:unit && pnpm build` and live UI verification.

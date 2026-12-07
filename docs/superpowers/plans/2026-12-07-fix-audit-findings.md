# Plan: Fix the end-to-end audit findings

## Scope and constraints

- Keep Explore, Trending, and Watchlist as current destinations.
- Restore `/news` as Briefing and add it to primary navigation.
- Keep `/tools` and `/open-source-radar` consolidated into Explore; redirect `/dashboard` directly to Explore.
- Keep the editorial homepage and its article-only news preview. Restore its audience tabs with weight 600 for active and inactive labels.
- Make homepage news-day filtering and display deterministic in UTC.
- Include topics and tags in Explore search.
- Close watchlist URL-checker SSRF paths by rejecting non-public IPs and pinning DNS-resolved addresses for each request.
- Preserve all unrelated in-progress work. Add no dependencies.

## Task 1 — Restore the Briefing destination and route behavior

**Interfaces:** `app/news/page.tsx` consumes `NewsPageView`, `getNewsReport`, and `buildRadarDispatch`; `SiteHeader` owns the primary destination links; Next redirects route the legacy dashboard path.

1. Add a route test asserting `/dashboard` redirects directly to `/explore`.
2. Run it and confirm the current destination fails.
3. Restore the existing News page implementation from the committed version, add News navigation, and set the dashboard redirect destination to `/explore`.
4. Run the focused route test and the unit suite.

**Expected:** `/news` renders Briefing, `/dashboard` lands at `/explore`, `/tools` and `/open-source-radar` remain Explore redirects, and navigation keeps Explore, Trending, News, and Watchlist.

## Task 2 — Restore homepage audience tabs and stabilize its news clock

**Interfaces:** `LandingPage` passes the selected audience to `HeroBroadsheet`; `HeroLaunchRadar` already accepts the audience filter; `HeroRadarPreview` remains article-only.

1. Add UTC day-boundary tests for `isHeroTimestampToday`.
2. Run them and confirm a timestamp from the UTC day is misclassified in non-UTC zones.
3. Restore audience tabs, defaulting to Developers, and set active/inactive font weight to 600. Filter the shipped panel by the selected audience. Use UTC for homepage day matching and rendered article time.
4. Run focused tests and the unit suite.

**Expected:** audience selection updates the shipped panel, labels use weight 600, same-day article selection is timezone-stable, and no Upcoming control or event content appears in the news preview.

## Task 3 — Search Explore entries by topic and tag

**Interfaces:** Explore entries retain their source `RadarItem` or `DiscoveredTool`; a pure search-text helper will combine their searchable fields.

1. Add tests for radar topics/tags and app category/topic search.
2. Run them and confirm topic-only queries fail.
3. Add the helper and use it in Explore filtering.
4. Run focused tests and the unit suite.

**Expected:** queries match titles, descriptions, categories, topics, tags, languages, and discovered app topics.

## Task 4 — Harden watchlist URL fetching against SSRF

**Interfaces:** `safeFetch` in the API route must validate each redirect and use a vetted pinned address; `isSafePublicHttpUrl` remains the synchronous syntax/literal-IP guard used by parsing and route validation.

1. Add tests for IPv4-mapped IPv6, ULA/link-local IPv6 variants, reserved IPv4 ranges, and DNS answers containing private addresses.
2. Run them and confirm current validation accepts unsafe cases.
3. Reject non-global IPv4/IPv6 addresses, resolve domain names at connection time, reject any non-public DNS answer, pin the selected vetted address for the request, and repeat this for every redirect.
4. Run focused tests, the unit suite, typecheck, and lint.

**Expected:** unsafe literals and DNS targets are rejected before a connection; public destinations remain checkable; redirects are independently validated and pinned.

## Review focus

- DNS rebinding and IPv4-mapped, compressed, and embedded IPv6 forms.
- Every redirect hop is re-resolved, checked, and pinned.
- `/news` is distinct from Trending and the news preview remains article-only.
- `/dashboard` has one direct redirect to Explore; no removed workspace returns.
- Audience selection does not accidentally imply that the News panel is audience-filtered.
- Search does not stringify objects or miss array-valued topics/tags.

## Completion contract

Run each task's focused test and `pnpm test:unit`. For the SSRF task, also run `pnpm typecheck` and `pnpm lint`. Do not commit or modify unrelated dirty files.

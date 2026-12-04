# Standalone News Blog Page, Hero App/Repo Preview & Description Page Upgrades

**Date:** 2026-12-04  
**Goal:** Give every project/tool/app a richer standalone description + Watchlist workflow, surface today's top Live App alongside top Breakout Repo in the landing Hero card, and add a standalone `/news` blog/news page linked in the top header navigation.

## Key Decisions

1. **Standalone News & Blog Page (`/news`) + Header Nav Link (`SiteHeader`, `sitemap.ts`)**
   - Add `"News"` (`/news`) to [components/layout/site-header.tsx](file:///home/cosmic-soul/Desktop/ai-tech-radar/components/layout/site-header.tsx) across marketing and dashboard headers (highlighted with `is-active` on `/news` routes) and add `/news` to [app/sitemap.ts](file:///home/cosmic-soul/Desktop/ai-tech-radar/app/sitemap.ts).
   - Build [lib/news.ts](file:///home/cosmic-soul/Desktop/ai-tech-radar/lib/news.ts) + [scripts/collect-news.ts](file:///home/cosmic-soul/Desktop/ai-tech-radar/scripts/collect-news.ts) fetching zero-key public RSS/Atom/HN feeds:
     - OpenAI News (`https://openai.com/news/rss.xml`)
     - Hugging Face Blog (`https://huggingface.co/blog/feed.xml`)
     - TechCrunch AI (`https://techcrunch.com/category/artificial-intelligence/feed/`)
     - Simon Willison (`https://simonwillison.net/atom/everything/`)
     - Hacker News AI frontpage stories (`https://hn.algolia.com/api/v1/search_by_date?tags=story&query=AI`)
     - Plus **Today's Radar Dispatch** derived from `reports/latest.json` (top breakout releases & Hugging Face Daily Papers).
   - Save snapshot to [reports/news.json](file:///home/cosmic-soul/Desktop/ai-tech-radar/reports/news.json) and prefer fresher local or remote snapshot with live ISR fallback (`revalidate = 900`).
   - Standalone editorial blog layout at [app/news/page.tsx](file:///home/cosmic-soul/Desktop/ai-tech-radar/app/news/page.tsx) + [components/news/news-page.tsx](file:///home/cosmic-soul/Desktop/ai-tech-radar/components/news/news-page.tsx) featuring **Today's Radar Dispatch** hero brief, topic/source filters (`All`, `AI Labs`, `Engineering Blogs`, `Industry News`, `Community & Papers`), keyword search, clean article cards, and a reader drawer/modal or standalone reading mode with direct source links.

2. **Landing Hero Card: Today's Repo AND Today's App/Tool (`HeroRadarPreview`)**
   - Pass `featuredApp` (`highlights?.trendingApps?.[0]`) alongside `featured` (`highlights?.featuredRepo`) from `LandingPage` into `HeroRadarPreview`.
   - Add a 2-pill switcher at the top of `HeroRadarPreview` (`Breakout repo` | `Live app & tool`) so visitors can inspect today's #1 breakout repository OR today's #1 live app/tool right in the hero, complete with a direct **"View full page"** link (`/tools/[slug]` or `/tools/discovered/[slug]`).

3. **Upgrade Description Pages (`/tools/[slug]` & `/tools/discovered/[slug]`)**
   - Create reusable client Watchlist toggle button (`components/tools/watchlist-toggle-button.tsx`) backed by `usePersonalRadar([])` so visitors can click **Save to Watchlist** / **In Watchlist** directly on any repo or live-app description page.
   - Cross-link `/tools/discovered/[slug]` to its matching `/tools/[slug]` repo profile (when `githubUrl` matches a repo in `reports/latest.json`), add structured **Capabilities & Audience Fit** pills on `/tools/discovered/[slug]`, and ensure `SavedUpdatesPanel` cards also link to `/tools/[slug]` for full history/details.

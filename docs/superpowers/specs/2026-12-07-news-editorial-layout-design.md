# News Editorial Layout

## Intent

Make `/news` feel like a clean briefing that is easy to scan, rather than a product catalog made of cards.

## Goals

- Put news search and filters before the stories.
- Show articles as one editorial list with clear source, date, headline, and short summary.
- Show 20 stories initially and let readers reveal more.
- Keep category and publication filters, search, RSS, and article/discussion links.
- Keep `/news` focused on news; remove the radar release cards from this page.

## Non-goals and constraints

- Do not change Explore, Trending, navigation, saved data, or news collection behavior.
- Add no dependencies and no new card-based story treatment.
- Keep the existing responsive shell and theme.

## Approaches

- **Single editorial stream (chosen):** a compact masthead, controls, and full-width story rows. This directly fits a news briefing and removes repeated product-card chrome.
- **Featured story plus list:** gives one article extra weight, but adds hierarchy the current product does not need.
- **Keep card grid and reduce padding:** is a smaller code change, but preserves the catalog feel the user rejected.

## Scope

Update `components/news/news-page.tsx`, `app/news/page.tsx`, and News-specific styles in `app/globals.css`. Use the existing editorial row styles where possible. Show 20 results at a time and reset the visible limit when filters change.

## Watchlist screenshot follow-up

The saved view should omit radar-only freshness, personalization, and score explainer content. Saved app rows should use the available width without truncating names or colliding with actions. During local storage hydration, show a loading state and keep import/export/quick-add disabled. Announce errors and provide an explicit no-match message.

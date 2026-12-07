# Discovery and Briefing Information Architecture

## Goal

Give each top-level destination one clear visitor job and remove repeated full feeds across Home, app discovery, open-source discovery, and News.

## Approved structure

- **Home:** explain the product, show one lead signal and at most two compact updates, and route visitors to the full destinations.
- **Explore:** provide one searchable catalog with type filters for apps, repositories, and papers. Existing `/tools` and `/open-source-radar` workspaces remain reachable for their more advanced filters and workflows.
- **Briefing:** contain two views, News and Events. News contains articles and announcements. Events contains scheduled events with confirmed dates and links.
- **Watchlist:** open the existing saved-items view at a stable `/watchlist` URL.

## Content ownership

- A full app or repository record has one canonical detail destination.
- Home may preview an item, then link to its canonical destination.
- Repository releases remain part of repository discovery and project history.
- Product launches remain part of app discovery and app history.
- News articles remain in Briefing and may link to related apps or repositories.
- Launches and releases are not calendar events.
- No scheduled event feed exists yet. Events must show an honest empty state until confirmed event records are available.

## UX requirements

- Navigation labels are Explore, Briefing, and Watchlist.
- Home uses one editorial lead and compact rows, with no duplicate full directories or audience-tab feed controls.
- Explore's type filter is shareable through the URL and its results use one readable list hierarchy.
- Briefing's News and Events views are clearly selectable and preserve the selected view in the URL.
- Watchlist opens the current saved-items experience without losing its existing update and export workflows.
- Preserve the site's current palette, typography tokens, responsive behavior, and visible keyboard focus.

## Acceptance criteria

- Visitors can identify where to discover apps/projects, read articles, see scheduled events, and follow saved items.
- Homepage previews do not render full copies of the destination feeds.
- The homepage has no Upcoming control that implies scheduled data which is absent.
- No project release or launch is labeled as a scheduled event.
- Empty datasets and search results have useful, honest guidance.

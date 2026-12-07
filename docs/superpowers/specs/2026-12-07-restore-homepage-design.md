# Restore Previous Homepage Design

## Intent

The current compact homepage is less useful than the previously committed editorial homepage. Restore the earlier homepage experience while keeping discovery one click away from the primary navigation.

## Goals

- Restore the audience-filtered launch and radar panels, process explanation, source notes, and direct workspace calls to action from the previous homepage.
- Keep the current Explore, Briefing, and Watchlist navigation and routes, so visitors can open `/explore` directly from the homepage header.
- Preserve the audience-label weight of 600 for both active and inactive tabs.
- Keep the homepage news preview article-only; do not show an Upcoming control or label launches and repository releases as events.

## Non-goals and constraints

- Do not replace `/` with the Explore catalog or duplicate the full catalog on the homepage.
- Do not revert the new Explore, Briefing, or Watchlist pages or their navigation.
- Do not present launches or repository releases as calendar events; no confirmed event feed exists.
- Use existing report data and components; add no dependencies.

## Approaches

- **Restore the previous homepage and retain current navigation (chosen):** brings back the preferred editorial layout while preserving a direct Explore route in the header.
- **Make `/` the Explore catalog:** removes the homepage-to-discovery click, but discards the preferred homepage.
- **Keep the compact homepage and embed Explore controls:** adds discovery controls but duplicates the catalog experience.

## Scope

Restore the previous homepage implementation in `app/page.tsx`, `components/landing/landing-page.tsx`, and `components/landing/hero-broadsheet.tsx`, with the semibold audience-label preference retained. Update `components/landing/hero-radar-preview.tsx` to show same-day news only. Leave the current site header and new destination routes in place.

## Open implementation choices

Use the existing components, copy, CSS, and data interfaces from the last committed homepage where compatible with the current destination routes. Keep Explore available from the primary header.

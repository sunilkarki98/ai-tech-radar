# Move Audience Filters to Explore

## Intent

Remove the role tabs from the homepage and put them on the unified discovery page, where people can apply them to the app, repository, and paper catalog.

## Goals

- Remove the seven audience tabs from Home and show all shipped apps and repositories there.
- Add the same audience choices to /explore, with an “All audiences” default.
- Combine audience, content type, and text search filters; preserve all three in the URL.
- Reuse existing audience matchers. For an app/repository record merged from both sources, keep it when either source record matches the selected audience.

## Constraints

- Keep the existing /explore route and audience meanings.
- Do not add or change audience-matching rules.
- Keep papers and source links in the unified catalog.

## Approaches

- **Move the filters into /explore (chosen):** the role tabs filter the unified catalog alongside its current type and search controls.
- **Keep role links on Home that open filtered Explore URLs:** less homepage UI, but visitors cannot change the audience filter in context.

## Scope

Move the controls and state from the homepage to Explore, make the homepage shipped feed unfiltered, and add an audience query parameter to Explore's existing URL-backed search and type state.

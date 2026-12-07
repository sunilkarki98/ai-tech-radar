# Audience Label Font Weight

## Intent

Make audience choices easier to scan by giving every audience label a heavier font weight across the site.

## Approaches

1. Increase only Developers and Founders, matching the initial wording. This keeps the change narrow but leaves the audience selectors inconsistent.
2. Increase all audience labels. This matches the clarified request and gives the selectors a consistent visual weight. **Selected.**

## Design

- Apply the heavier weight to active and inactive labels in the homepage audience selector and the shared selectors used by the dashboard and tools pages.
- Preserve existing sizes, spacing, colors, and selected-state styling.
- Keep the change limited to audience labels; unrelated category filters do not change.

## Constraints and non-goals

- Use the existing system font and CSS conventions.
- Do not change role names, filtering behavior, or page layout.
- No test changes are needed for this visual-only adjustment.

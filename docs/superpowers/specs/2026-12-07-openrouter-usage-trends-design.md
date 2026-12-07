# OpenRouter Usage Trends

## Intent

Add a measurable usage signal to Trending for apps and models while retaining the existing sources for broader discovery.

## Goals

- Keep OpenRouter usage visibly separate from GitHub stars, Hacker News points, Hugging Face likes, and Hugging Face downloads.
- Show OpenRouter apps ranked by its `trending` endpoint and expose the returned token and request totals.
- Show models with comparable token observations in consecutive complete period buckets; rank by relative token growth.
- Preserve Day, Week, and Month controls and show the data's actual coverage date.
- Keep the current Trending data usable when the OpenRouter API key is absent or its API is unavailable.
- Attribute republished OpenRouter data with the returned `as_of` value.

## Non-goals

- Treat OpenRouter usage as global app or model usage.
- Merge OpenRouter's token counts into the existing mixed-source Apps ranking.
- Replace GitHub, Hacker News, Product Hunt, or Hugging Face discovery.

## Approaches

- **Add a separate OpenRouter usage view inside Apps and Models (chosen):** it preserves broad discovery while giving usage data its own ranking and units.
- **Replace existing Apps and Models rankings:** simpler rankings, but it would hide apps and models outside OpenRouter's public tracked set.
- **Keep OpenRouter as a report-only source:** avoids UI work, but the measured values would not be usable from Trending.

## Data and behavior

- The scheduled collector uses `OPENROUTER_API_KEY` and writes `reports/openrouter.json` with source status, `as_of`, coverage dates, and period results.
- Apps use `/api/v1/datasets/app-rankings?sort=trending`; each period covers the most recent completed UTC day, seven days, or thirty days. Rows show OpenRouter rank, tokens, and requests.
- Models use `/api/v1/datasets/rankings-daily`. Day compares the latest completed day with the prior day, Week compares the latest two complete ISO weeks, and Month compares the latest two complete calendar months. Only model IDs present in both compared buckets are ranked; an absent top-50 row is never treated as zero.
- Existing source rankings remain unchanged and are selectable separately from OpenRouter usage.
- If configuration or collection fails, the report records that status and the existing rankings continue to render.

## Builder decisions

- The OpenRouter API key is a GitHub Actions secret named `OPENROUTER_API_KEY`.
- OpenRouter app rows link to the OpenRouter Apps directory because the ranking response provides app IDs and names, not product URLs.
- OpenRouter model rows link to their OpenRouter model pages.
- Token growth is a source-specific usage signal, not a measure of quality, unique users, or total market share.

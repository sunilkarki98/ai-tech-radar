# Trend Freshness and Coverage

## Intent

Show visitors when the data behind a ranking or discovery feed was collected and explain when a daily comparison is unavailable because consecutive snapshots are missing.

## Goals

- Display the selected category's data coverage date, not the time the trend report was rebuilt.
- Display Explore's repository/paper and app/demo collection dates separately and surface reported source failures.
- Keep OpenRouter usage's as-of date tied to its own period report.
- Explain that a daily change needs two consecutive snapshots when none are available.
- Leave ranking inputs and ranking order unchanged.

## Approaches

- **Use source coverage dates in the existing Trending header (chosen):** accurate with current report fields and requires no new service or data collection.
- **Add a new status dashboard:** would add a separate workflow for freshness when the existing report already carries coverage dates.

## Constraints

- Treat the checked-in report's timestamps as local evidence; production may serve a newer remote report.
- Do not invent missing daily values or imply that report generation refreshed the underlying snapshots.
- Keep the existing empty state for genuine no-growth periods.

## Implementation decisions

- Explore uses the report collection timestamps for repositories/papers and apps/demos separately, with failure names from the existing report fields.
- Trending repositories use `trends.coverage.end_date`; Apps use `app_trends.end_date`; Hugging Face Models use `model_trends.end_date`.
- OpenRouter views use the selected period's `as_of`, falling back to its reported `end_date`.
- A day view with tracked entries but no usable day comparison explains the consecutive-snapshot requirement.

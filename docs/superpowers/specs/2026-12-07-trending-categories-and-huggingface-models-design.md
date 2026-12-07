# Trending Categories and Hugging Face Models

## Intent

Make Trending easier to scan by letting people choose Apps, Repos, or AI models while keeping Day, Week, and Month views.

## Goals

- Show one selected leaderboard at a time.
- Include apps with observed engagement counts from Hugging Face Spaces, Show HN, and GitHub-backed products.
- Show each app's current source-native total (likes, points, or stars) without displaying its increment.
- Rank cross-source app entries by relative growth so raw likes, points, and stars are not compared as equal units.
- Keep Repos on GitHub star history.
- Track public Hugging Face models with daily snapshots and rank their cumulative download growth.
- Preserve category and period in the Trending URL.
- Derive rankings only from observed snapshots; weekly and monthly model rankings appear as history accumulates.

## Constraints

- Use the public Hugging Face Models API without credentials.
- Select a bounded set of active models by recent 30-day downloads; retain cumulative downloads for trend calculations.
- Keep source metric meanings distinct: Hugging Face likes, Hacker News points, GitHub stars, repository stars, and model downloads.
- Product Hunt-only entries are not ranked until the current feed supplies an engagement count.
- Keep prior reports readable while model history is absent or incomplete.

## Approaches

- **Source-native app totals with relative-growth ranking (chosen):** track Hugging Face likes, Show HN points, and GitHub stars separately, show each app's current total, and rank by relative growth per day. Product Hunt-only records stay out of the ranked list while its feed has no engagement count.
- **Hugging Face-only app list:** simple and consistent, but it hides measurable Show HN and GitHub-backed apps.
- **Raw mixed-source totals:** includes more apps, but compares likes, points, and stars as though they were the same unit.
- For AI models, **daily Hugging Face model snapshots (chosen):** collect the most-downloaded active models, store cumulative download counts, and build Day/Week/Month windows from observed history.
- **Model discovery without history:** show current Hugging Face model counts and rank by total downloads. This would not answer which models are gaining momentum over the selected period.

## Scope

Add a model snapshot collector and daily workflow step, extend the trend report builder and frontend types, then turn the two existing leaderboard sections into one category-selected leaderboard with URL-backed category and period controls.

## Builder decisions

- “Apps” includes records with an observed Hugging Face likes, Hacker News points, or GitHub stars count.
- Apps show the latest source-native total while their period ranking uses relative growth per day.
- Product Hunt-only records are excluded from ranked Apps because the current feed provides no engagement count.
- “Repos” is the existing GitHub repository leaderboard.
- “AI models” are Hugging Face model repositories.
- The collector selects up to 200 models sorted by downloads over the last 30 days and stores `downloadsAllTime`; rankings use the change in that cumulative count.

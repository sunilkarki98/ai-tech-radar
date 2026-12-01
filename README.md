# AI Tech Radar

A free, automatically updated daily digest of interesting developer tools, AI projects, and open-source repositories.

## What it collects

- **GitHub:** recently created repositories gaining stars, across AI, agents, developer tools, automation, and web development.
- **Hacker News:** recent stories with community discussion.
- **Hugging Face:** popular Spaces and demos.

Every daily run creates a Markdown report in `reports/YYYY-MM-DD.md`.

## Cost

This project uses public endpoints, Python's standard library, and GitHub Actions. It requires no paid API, API key, database, or external hosting.

The scheduled workflow runs at 01:00 UTC (06:45 Nepal time). You can also run it manually from the Actions tab.

## Setup

1. Keep this repository **public** to use GitHub Actions' free public-repository runner allowance.
2. Open **Settings → Actions → General → Workflow permissions** and select **Read and write permissions** if the workflow cannot commit reports.
3. Open **Actions** and enable workflows if GitHub asks.
4. Run **Daily AI Tech Radar** manually once to test it.

## Project structure

- `radar.py` — collects and formats discoveries.
- `.github/workflows/daily-radar.yml` — schedules the daily run.
- `reports/` — generated daily reports.

## Important

The radar surfaces candidates, not endorsements. Check each project's README, license, recent activity, security posture, and actual usefulness before using or recommending it. Popularity is not proof of quality.

## Next improvements

- Add more official AI/company RSS feeds.
- Add topic filters and a personal relevance score.
- Add optional AI summaries only if a genuinely free model/API is available; the core workflow will remain usable without one.

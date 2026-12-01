# AI Tech Radar

A free, automatically updated discovery feed for AI tools, open-source projects, developer discussions, and hands-on demos.

**No paid APIs, API keys, subscriptions, or self-hosted server required.**

## What it collects

| Category | What appears |
| --- | --- |
| New AI projects | AI repositories created in the last 30 days |
| Established AI projects | Mature AI repositories with 1,000+ stars |
| Recently active projects | AI repositories pushed in the last 30 days |
| Rising repositories | AI repositories active in the last 7 days with meaningful adoption |
| Hacker News discussions | Recent AI, LLM, agent, and open-source discussions |
| Hugging Face demos | Recently updated interactive Spaces |

The collector uses Python's standard library. Each item links to its original source. It does not generate AI-written summaries or claim that popularity equals quality.

The goal is to discover projects using several signals — **newness, activity, adoption, and relevance** — instead of treating GitHub stars alone as a measure of quality. GitHub repository entries also show a transparent **Radar signals score (0–100)** based on update recency, stars, forks, license, topics, and description availability. It is a discovery heuristic, not a quality or safety rating; it does not measure star growth or whether a tool works as advertised.

## Where to read the reports

- [Latest report](reports/latest.md)
- [All dated reports](reports/)

A new dated report is created each run at `reports/YYYY-MM-DD.md`.

## Automation

GitHub Actions runs daily at **02:17 UTC (08:02 Nepal time)** and can also be started manually:

1. Open the repository's **Actions** tab.
2. Select **Daily AI Tech Radar**.
3. Click **Run workflow**.

The workflow commits the report using the repository's built-in `GITHUB_TOKEN`. No secret needs to be added. If scheduled runs do not start, check that Actions are enabled in the repository.

## Run locally (optional)

Requires Python 3.10+; no packages to install.

    python scripts/collect.py

## Turn discoveries into useful content

Don't repost a headline. For each promising find:

1. Open the original link and verify the details.
2. Try the tool or inspect the repository.
3. Note the problem it solves, who benefits, and one limitation.
4. Create a short faceless explainer showing the real result.

## Scope and limitations

- This is a discovery shortlist, not a complete index of the internet.
- Search APIs can change, rate-limit requests, or return no results.
- Hugging Face Spaces are demos; some may be sleeping, gated, or require hardware.
- Reports preserve source links and available descriptions rather than inventing summaries.

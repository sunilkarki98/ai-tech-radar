# AI Tech Radar

A free, automatically updated discovery feed for AI tools, open-source projects, developer discussions, and hands-on demos.

**No paid APIs, subscriptions, or user-managed API keys.**

## What it discovers

| Category | What appears |
| --- | --- |
| New AI projects | AI repositories created in the last 30 days |
| Established AI projects | Mature AI repositories with 1,000+ stars |
| Recently active projects | AI repositories pushed in the last 30 days |
| Rising repositories | AI repositories active in the last 7 days with meaningful adoption |
| Hacker News discussions | Recent AI, LLM, agent, and open-source discussions |
| Hugging Face demos | Recently updated interactive Spaces |

The collector uses Python's standard library and public source APIs. Every item links to its original source. It does not generate AI-written summaries or treat popularity as proof of quality.

## Ranking model

GitHub repository entries receive a **Radar signal score from 0 to 90**:

| Signal | Maximum | What it rewards |
| --- | ---: | --- |
| Recent activity | 35 | How recently the repository was pushed to |
| Star adoption | 25 | Community adoption, with diminishing returns |
| Fork activity | 10 | Practical interest, with diminishing returns |
| Repository completeness | 20 | A license, topics, and a useful description |
| Archived/disabled penalty | -30 | Reduces the score of inactive or disabled projects |

The score is the direct sum of these signals, less any penalty. It is a discovery sorting heuristic—not a software quality, security, or usefulness rating. Always open the source and evaluate a project before relying on it.

The report includes a global top-10 repository shortlist as well as category-based results. The structured JSON includes score components so the dashboard can explain each ranking.

## Dashboard

The interactive dashboard is being built for **Vercel**. GitHub Actions will remain the data collector, while Vercel will host the dashboard. GitHub Pages is not part of the deployment plan.

## Where to read the data

- [Latest report](reports/latest.md)
- [Structured latest data](reports/latest.json)
- [All dated reports](reports/)

Each run creates a dated report at `reports/YYYY-MM-DD.md` and refreshes `reports/latest.md` and `reports/latest.json`.

## Automation

GitHub Actions runs daily at **02:17 UTC (08:02 Nepal time)** and can also be started manually:

1. Open the repository's **Actions** tab.
2. Select **Daily AI Tech Radar**.
3. Click **Run workflow**.

The workflow uses GitHub Actions' built-in token to commit reports. You do not need to add a personal token or paid service. If scheduled runs do not start, check that Actions are enabled for the repository.

## Run locally

Requires Python 3.10 or newer. No third-party packages are required.

```bash
python scripts/collect.py
```

The script writes its results into the `reports/` directory.

## Turn a discovery into useful content

1. Open the original link and verify the details.
2. Try the tool or inspect the repository.
3. Note the problem it solves, who benefits, and one limitation.
4. Create a short faceless explainer showing the real result.

## Scope and limitations

- This is a discovery shortlist, not a complete index of the internet.
- Search APIs can change, rate-limit requests, or return no results.
- GitHub stars, forks, and recent activity are imperfect proxies for value.
- Hugging Face Spaces may be sleeping, gated, or require hardware.
- Reports preserve source links and available descriptions rather than inventing summaries.

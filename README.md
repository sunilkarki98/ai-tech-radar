# AI Tech Radar

A free, automatically updated technology discovery feed for **developers, startup founders, and technology content creators**.

**No paid APIs, subscriptions, or user-managed API keys.**

## Who it helps

| Audience | Main question |
| --- | --- |
| Developers | Is this library, framework, model, or open-source project worth evaluating for a real application? |
| Startup founders | Does this technology point to a new opportunity, an underserved problem, or a useful building block? |
| Tech content creators | Is this development worth researching, testing, demonstrating, or explaining? |

The same discovery engine serves all three audiences. Repository records preserve source-backed details such as language, license, topics, maintenance timestamps, archive status, open-issue count, stars, and forks. Hacker News records include a discussion link and engagement counts; Hugging Face records include its SDK, tags, likes, and modification date.

These fields support different evaluations: developers can assess maintenance and licensing, founders can investigate a technology and its ecosystem, and creators can verify a real workflow and cite both the project and its discussion. The data does not prove market demand, product quality, or whether a demo works.

## What it discovers

| Category | What appears |
| --- | --- |
| New AI projects | AI repositories created in the last 30 days |
| Established AI projects | Mature AI repositories with 1,000+ stars |
| Recently active projects | AI repositories pushed in the last 30 days |
| Recently active watchlist | Repositories pushed in the last 7 days with at least 50 stars |
| Hacker News discussions | Recent AI, LLM, agent, and open-source discussions |
| Hugging Face demos | Recently updated interactive Spaces |

**Important:** the recently active watchlist is not a verified growth ranking. To identify genuine growth, the system needs historical snapshots and star/fork change tracking. That is a later reliability milestone.

The collector uses Python's standard library and public source APIs. Every item links to its original source. It does not generate AI-written summaries or invent content angles.

## Ranking model

GitHub repository entries receive a **Radar signal score from 0 to 65**:

| Signal | Maximum | What it rewards |
| --- | ---: | --- |
| Recent activity | 25 | How recently the repository was pushed to |
| Star adoption | 20 | Community adoption, with diminishing returns |
| Fork activity | 10 | Practical interest, with diminishing returns |
| Repository completeness | 10 | A license, topics, and a useful description |
| Archived/disabled penalty | -25 | Reduces the score of archived or disabled projects |

The score is a sorting heuristic—not a software quality, security, market-potential, or usefulness rating. It helps prioritize what to inspect; people should evaluate the original project before relying on it.

The report includes a global top-10 repository shortlist as well as category-based results. Category overlap is preserved, while the overall item count deduplicates source URLs. The JSON includes score components for future dashboard explanations.

## Reliability

- Temporary network failures and retryable API responses receive bounded retries.
- Unexpected API response shapes are recorded as source failures rather than silently treated as valid empty results.
- Missing and malformed fields are handled defensively.
- Unit tests run before the scheduled collector in GitHub Actions.

## Dashboard

The dashboard will be hosted on **Vercel**. GitHub Actions remains responsible for collecting and publishing the data. GitHub Pages is not part of the deployment plan.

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
python -m unittest discover -s tests -v
python scripts/collect.py
```

The script writes its results into the `reports/` directory.

## Scope and limitations

- This is a discovery shortlist, not a complete index of technology.
- Search APIs can change, rate-limit requests, or return no results.
- GitHub stars, forks, and recent activity are imperfect proxies for value.
- Genuine growth detection requires collecting historical snapshots.
- Hugging Face Spaces may be sleeping, gated, or require hardware.
- Reports preserve source links and available descriptions rather than inventing summaries.

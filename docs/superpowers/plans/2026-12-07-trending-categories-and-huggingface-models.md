# Trending Categories and Hugging Face Models Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Apps, Repos, and Hugging Face AI Models categories to Trending, with daily model-download history for Day/Week/Month rankings.

**Architecture:** A small scheduled collector writes compact Hugging Face model snapshots. The existing trend builder derives app source-signal history from tool snapshots and model download growth from model snapshots in `reports/trends.json`; the Trending client selects one leaderboard and preserves category and period in the URL.

**Tech Stack:** TypeScript, Node.js built-in fetch/HTTP helpers, GitHub Actions, Next.js, React.

**Spec:** `docs/superpowers/specs/2026-12-07-trending-categories-and-huggingface-models-design.md`

## Global Constraints

- Model sources are public Hugging Face model repositories.
- Model selection is bounded at 200 and ordered by last-30-day downloads.
- Model growth uses cumulative `downloadsAllTime` snapshots.
- Apps use observed Hugging Face likes, Hacker News points, or GitHub stars; show latest totals and rank by relative growth.
- Product Hunt-only records remain unranked because the current feed provides no engagement total.
- Repos retain GitHub star history.
- Do not infer history that has not been collected.

## Review Focus

- Hugging Face returns malformed or missing counts: skip unusable observations instead of manufacturing zeros.
- An API request fails: do not write an empty snapshot that looks like real data.
- A model disappears from the bounded results: preserve its previous snapshots but include it in rankings only when its latest observation is current.
- Existing reports do not have app/model history: fall back to the previous Space history and keep Repos usable.
- Category and period query parameters are missing or invalid: use Apps and Day defaults.

---

### Task 1: Collect and build model history

**Files:**
- Create: `scripts/collect-models.ts`
- Modify: `scripts/build-trends.ts`
- Modify: `types/radar.ts`
- Modify: `.github/workflows/daily-radar.yml`
- Create at runtime: `reports/model-snapshots/YYYY-MM-DD.json`
- Modify at runtime: `reports/trends.json`

**Interfaces:**
- Collector writes snapshots containing `date`, `generated_at`, and `items` with `id`, `downloads`, `downloadsAllTime`, `likes`, `pipeline_tag`, `description`, and `tags` when available.
- Trend builder adds optional `model_trends` with snapshot coverage and model records; each record has per-day cumulative download observations plus `change_7d` and `change_30d` windows.
- Trend builder adds `app_trends` with per-day likes, points, and stars observations and source-specific window changes.
- Frontend types mirror the generated report shape.

- [x] Add the public Hugging Face API collector and date-keyed snapshot writer. Validate model IDs and non-negative integer counters; skip malformed rows and fail without saving if collection returns no valid models.
- [x] Extend trend building to canonicalize Hugging Face model URLs and app URLs, retain up to the existing 90-day snapshot window, and calculate source-specific app changes plus cumulative model-download changes.
- [x] Add the collector to the daily GitHub Actions workflow with failure isolated from the existing Apps/Repos collection, then rebuild the bundled trend report from available snapshots.
- [x] Run `git diff --check` and inspect generated JSON for report shape, dates, and non-negative counters.

### Task 2: Add category selection to Trending

**Files:**
- Modify: `components/trending/trending-page.tsx`
- Modify: `components/trending/trending-page.module.css`
- Modify: `app/trending/page.tsx`
- Modify: `reports/trends.json`

**Interfaces:**
- Category query parameter: `category=apps|repos|models`; invalid or missing values resolve to `apps`.
- Period query parameter remains `period=day|week|month`; invalid or missing values resolve to `day`.
- One `LeaderboardData` is selected from the Apps, Repos, or Model builder and rendered through the existing `LeaderboardSection`.

- [x] Add a category control alongside the period control and preserve both values when updating the URL.
- [x] Add a model leaderboard using observed cumulative-download changes and Hugging Face model card links; show pipeline task as its category when present.
- [x] Present apps with observed Hugging Face likes, Hacker News points, or GitHub stars; show current totals without increments and rank across signals by relative growth.
- [x] Keep Product Hunt-only entries out of the ranked list until an engagement count is available.
- [x] Present existing GitHub projects as Repos without mixing their metrics.
- [x] Update page copy and metadata to name Apps, repositories, and Hugging Face models; retain clear empty states while history accumulates.
- [x] Run `git diff --check` and inspect all category/period branches and responsive control styles.

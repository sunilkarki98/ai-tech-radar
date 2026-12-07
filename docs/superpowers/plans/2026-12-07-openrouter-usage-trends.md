# OpenRouter Usage Trends Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add separate OpenRouter usage rankings for Apps and AI Models on the Trending page.

**Architecture:** A daily script reads the authenticated OpenRouter Data API and writes a status-bearing report. The existing report builder passes those results through to the page, where users can switch between current discovery rankings and source-labeled OpenRouter usage rankings.

**Tech Stack:** TypeScript, Node.js fetch, GitHub Actions, Next.js, React.

**Spec:** `docs/superpowers/specs/2026-12-07-openrouter-usage-trends-design.md`

## Global Constraints

- Keep OpenRouter values separate from stars, points, likes, and Hugging Face downloads.
- Never convert a missing top-50 model row to zero.
- Store and display OpenRouter `as_of` metadata.
- Existing rankings must remain usable without `OPENROUTER_API_KEY`.
- Use only complete UTC period buckets.
- Cite OpenRouter when displaying its data.

## Review Focus

- Missing or invalid API key: report unavailable without breaking other rankings.
- 401, 429, or server error: preserve source status and avoid manufacturing empty successful results.
- Large token counts: retain the API's string value until formatting to avoid integer precision loss.
- Model absent from either compared top-50 bucket: exclude it from growth ranking instead of assuming zero.
- Partial current week/month: use the latest two complete buckets and label their dates.

---

### Task 1: Collect OpenRouter usage

**Files:**
- Create: `scripts/collect-openrouter.ts`
- Create at runtime: `reports/openrouter.json`
- Modify: `.github/workflows/daily-radar.yml`

**Interfaces:**
- Report contains `schema_version`, `generated_at`, `status`, `as_of`, `apps`, `models`, and `source_url`.
- Each period result includes date bounds and rows with ID, name, rank, token total, and request total when supplied.

- [ ] Fetch app rankings for day, week, and month with `sort=trending` and a maximum of ten rows per period.
- [ ] Fetch two complete model buckets per period and rank their shared IDs by relative token growth.
- [ ] Write an unavailable status when the key is missing or collection fails; never log the key.
- [ ] Add the script to the daily workflow with `OPENROUTER_API_KEY` sourced from repository secrets.

### Task 2: Carry the source report into Trending data

**Files:**
- Modify: `scripts/build-trends.ts`
- Modify: `types/radar.ts`
- Modify: `reports/trends.json`

**Interfaces:**
- Add optional `openrouter_trends` to `RadarTrendsReport`, mirroring source status, `as_of`, period date bounds, and app/model rows.

- [ ] Load `reports/openrouter.json` when present and include it in `reports/trends.json`.
- [ ] Preserve older trend reports when the OpenRouter report is missing.
- [ ] Rebuild the bundled report from available local data without running API calls.

### Task 3: Add source selection to Apps and Models

**Files:**
- Modify: `components/trending/trending-page.tsx`
- Modify: `components/trending/trending-page.module.css`

- [ ] Add a source selector only for Apps and AI Models; retain existing rankings as the default.
- [ ] Render OpenRouter's app ranking separately, including token/request totals and window dates.
- [ ] Render model token-growth rows separately, including window dates and links to OpenRouter model pages.
- [ ] Show an unavailable state if the report lacks OpenRouter data, without affecting current category rankings.
- [ ] Include the OpenRouter attribution and `as_of` date with its usage view.

### Task 4: Verify the implementation

- [ ] Run `pnpm typecheck`.
- [ ] Run `git diff --check`.
- [ ] Inspect the generated data shape and source-specific UI branches; do not claim live collection without an API key-backed run.

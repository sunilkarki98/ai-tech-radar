# Trend Freshness and Coverage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Explore show separate collection dates and source failures, and make Trending show the date of its underlying data and explain missing daily comparisons.

**Architecture:** Derive freshness labels from collection timestamps and coverage fields already present in reports. Refine the empty state only when tracked records exist but there is no usable day window.

**Tech Stack:** Next.js, TypeScript, existing report types.

**Spec:** `docs/superpowers/specs/2026-12-07-trend-freshness-and-coverage-design.md`

## Global Constraints

- Do not alter rankings or infer values for missing snapshots.
- Do not label report generation time as source data freshness.
- Preserve the existing no-growth message when a valid comparison exists.

## Review Focus

- Missing category coverage: show an unavailable marker rather than the report build time.
- Missing consecutive day snapshot: explain the limitation without implying zero growth.
- OpenRouter period data: prefer its period-level `as_of`, then its coverage end date.

---

### Task 1: Use source coverage dates on Trending

**Files:**
- Modify: `components/trending/trending-page.tsx`
- Modify: `components/explore/explore-page.tsx`
- Modify: `components/explore/explore-page.module.css`

- [x] Show separate repository/paper and app/demo report dates on Explore; surface unavailable source names when reports provide them.
- [x] Derive Trending's displayed date from the selected category's coverage date; use OpenRouter's selected period `as_of` or `end_date` for that source.
- [x] For a day view with tracked records but no usable comparison, explain that consecutive snapshots are required.
- [x] Keep existing ranking construction and no-growth behavior unchanged.
- [x] Run `pnpm typecheck` and `git diff --check`.

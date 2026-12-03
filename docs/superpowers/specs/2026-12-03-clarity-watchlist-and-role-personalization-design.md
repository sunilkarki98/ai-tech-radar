# Visitor Clarity, Watchlist & All-Role Personalization Design

**Date:** 2026-12-03  
**Goal:** Make AI Tech Radar immediately clear on arrival ("get updates on new AI tools & GitHub projects matching your role/preferences, and track updates on the tools you use") across both Open-Source Radar (`/dashboard`) and Live Apps & Demos (`/tools`).

## Key Decisions

1. **Plain-Spoken 5-Second Landing Page (`components/landing/landing-page.tsx`)**
   - Hero headline: `"Track AI tools, GitHub releases, and updates built for your role."`
   - Clear lede explaining both halves: personalized updates on newly launched tools/repos for your role **and** release/activity tracking on tools you already use.
   - Primary CTA: `"Personalize your feed ->"` (`/dashboard?setup=1`), secondary CTA: `"Browse Live Apps"` (`/tools`).

2. **All-Role `For you` Preferences & Smart Defaults (`lib/radar-interests.ts`, `hooks/use-personal-radar.ts`)**
   - Extract `RADAR_INTERESTS`, `ROLE_DEFAULT_INTERESTS`, `matchesRadarInterests`, and `matchesToolInterests` into `lib/radar-interests.ts` (re-exported by `hooks/use-personal-radar.ts` for client components) so logic is cleanly unit-tested and usable on both `/dashboard` and `/tools`.
   - Expand `RADAR_INTERESTS` to **12 role-inclusive topics** covering Developers, Founders, Creators, Researchers, UI/UX Designers, and Marketers:
     - Existing 8 preserved (`agents-mcp`, `ai-coding`, `local-llms`, `rag-search`, `automation`, `models-inference`, `developer-tools`, `ai-apps`).
     - Added 4: `marketing-growth`, `design-media`, `research-papers`, `ai-security`.
   - When a user selects a specific audience lens before saving explicit `preferencesSet` interests, **For you** previews `ROLE_DEFAULT_INTERESTS[audience]` so Marketers, Designers, Researchers, Founders, Creators, and Developers never land on an empty `For you 0` screen.

3. **Unified Watchlist (`Saved` + `Updates` + Quick-Pin) Across `/dashboard` & `/tools`**
   - Consolidate `saved` and `updates` in `/dashboard` into a single **Watchlist** tab (`id: "saved"`, label `"Watchlist"`, still accepting `?view=updates` and `?view=saved` aliases cleanly):
     - Top band shows **Updates on tools you track** (releases + push activity via `SavedUpdatesPanel`).
     - Includes an inline **"Track a project you use"** quick-search box inside Watchlist so users can find and bookmark any project from the loaded catalog in 1 click without hunting.
     - Hide the `New` tab on Day 1 when `profile.newItems.length === 0`, eliminating `New 0` clutter for first-time visitors.
   - Add **Save / Watchlist** bookmarking (`savedTools: DiscoveredTool[]`) directly onto `/tools` cards plus a `"Saved"` quick filter pill and **Product Hunt** badge on `/tools` cards so marketers, designers, and founders can track live apps too.

4. **Plain-Language Dashboard Category Pills (`components/dashboard/dashboard-constants.ts`)**
   - Replace internal query bucket abbreviations (`New AI`, `Emerging`, `Established`, `Active`) with clear labels (`New this week`, `Early breakouts`, `Popular staples`, `Active updates`, `HN discussions`, `HF demos`, `AI papers`, `AI security`, `AI agents`) while preserving underlying category filters & URL compatibility.

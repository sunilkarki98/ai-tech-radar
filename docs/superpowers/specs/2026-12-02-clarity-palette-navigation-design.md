# Design Spec: Readable Typography, Cohesive Palette, and Clear Navigation

**Date:** 2026-12-02
**Status:** Approved

---

## Intent & Why

Three visual and structural issues undermine clarity and trust across AI Tech Radar:
1. **Harsh colors & inconsistent modules:** `ProjectHistory` uses neon purple (`#7c3aed`, `#6d28d9`) and slate-indigo borders, while `app/globals.css` category pills use harsh cobalt/sky blues (`#1d4ed8`, `#0369a1`).
2. **Barely readable small washed-out text:** Multiple panels (`project-history.module.css` down to `9px–11px`, plus `11.5px–12.5px` badges/facts/notes in `app/globals.css` and `radar-trends.module.css`) rely on faint gray text at sub-readable sizes instead of clear hierarchy via sizing, weight, and strong ink contrast.
3. **Confusing navigation labels:** Terms like `Discovery workspace`, `Developer tools`, and `Historical trends` obscure the product's core purpose—helping visitors find AI projects, tools, and SaaS apps trending according to their use cases and preferences.

---

## Goals & Non-Goals

### Goals
- Unify `ProjectHistory` and category tones under the forest-green (`#1f5c40`) and warm stone/charcoal palette with **zero** neon purple (`#7c3aed`/`#6d28d9`) and **zero** harsh cobalt/sky blues (`#1d4ed8`/`#0369a1`).
- Darken secondary ink tokens (`--muted`, `--soft`) and enforce a strict minimum text floor (`>= 13px` for compact badges/metadata/axis labels, `14px–15px` for descriptions/controls/table text), using weight and size for visual hierarchy.
- Rename navigation links, headings, and breadcrumbs into plain, purpose-first labels (`Explore projects` for `/dashboard`, `Tools & apps` for `/tools`, `Trending` for `/trends`, `About` for `/`) with an active-page indicator in `SiteHeader`.

### Non-Goals
- Merging `/dashboard` and `/tools` routes/data schemas (preserving existing URLs `/dashboard`, `/tools`, `/trends`, `/tools/[slug]`, `/tools/discovered/[slug]`).
- Modifying Python collectors, report schemas, or Hugging Face discovery.

---

## Decisions
- **Category tone replacement:** Replace `--tone-established` (`#1d4ed8`) with warm sandstone-amber (`#6e4e1e` on `#f8f3e8`) and `--tone-demo` (`#0369a1`) with muted mineral-teal (`#235955` on `#ebf5f4`), keeping strong contrast while removing electric blues.
- **Readable minimum sizes:** Eliminate every `9px–12px` font size across CSS modules and global styles; metadata sits at `13px–13.5px` and descriptions/body copy at `14.5px–16px`.
- **Active navigation:** Convert `SiteHeader` to use `usePathname()` so users always see which section (`Explore projects`, `Tools & apps`, `Trending`) is active.

# Audience Label Font Weight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give all audience selector labels a consistent semibold weight across the homepage, dashboard, and tools page.

**Architecture:** The dashboard and tools page share the `.audience-tab` CSS rule; the homepage uses inline styles in `HeroBroadsheet`. Set both inactive and active labels to weight `600`, preserving existing dimensions, colors, and behavior.

**Tech Stack:** Next.js, React, TypeScript, global CSS.

**Spec:** `docs/superpowers/specs/2026-12-06-audience-label-font-weight-design.md`

## Global Constraints

- Use the existing system font and CSS conventions.
- Do not change role names, filtering behavior, or page layout.
- No test changes are needed for this visual-only adjustment.

## Review Focus

None. This CSS-only change does not add behavioral inputs or alter audience data and filtering.

---

### Task 1: Set consistent audience label weight

**Files:**
- Modify: `app/globals.css` (`.audience-tab`)
- Modify: `components/landing/hero-broadsheet.tsx` (audience button inline styles)

**Interfaces:**
- Consumes: Existing `AUDIENCE_OPTIONS` and `audienceTabs` labels.
- Produces: Audience labels rendered with font weight `600` on the dashboard, tools page, and homepage.

- [x] **Step 1: Raise the shared audience selector weight**

Set `.audience-tab` to `font-weight: 600` so active and inactive labels use the same weight. Keep the existing `.is-active` styling and all other declarations unchanged.

- [x] **Step 2: Match the homepage audience selector**

Set the `HeroBroadsheet` audience buttons' inline `fontWeight` to `600` for active and inactive states. Preserve the existing inline sizing, spacing, color, and selection behavior.

- [x] **Step 3: Review the resulting diff**

Confirm the change is limited to the two audience selector rules and does not overwrite unrelated working-tree edits. No tests are required for this CSS-only adjustment.

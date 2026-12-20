# Agent guidance — AI Tech Radar

Next.js App Router application at the repository root, plus a TypeScript
collector pipeline in `scripts/`. Python is not used. Node 24+ and pnpm are
required (`--experimental-strip-types` runs the TypeScript scripts directly).

## Validate every change before handing it back

```bash
pnpm typecheck
pnpm test:unit
pnpm lint
pnpm build
```

All four must pass. `pnpm test:unit` runs `node --test tests/*.test.mjs`;
tests import source files directly with explicit `.ts`/`.mjs` extensions.

## Layout rules

- `app/` owns routes and API routes; `components/` owns reusable UI grouped
  by feature; `lib/` owns shared server-side logic; `types/` owns shared
  contracts; `data/` holds curated static enrichment data.
- Shared modules used from both the app and Node scripts live in `lib/` and
  must use relative imports with explicit extensions so Node's type stripping
  can resolve them. App code imports them via the `@/` alias.
- New behavior needs tests in `tests/*.test.mjs` (node:test + node:assert).
  Keep test files flat in `tests/`.

## Generated data — never hand-edit

- `reports/**` (dated snapshots, `latest.*`, `trends.json`, `tools.json`,
  `news.json`) and `public/app-icons/**` are written by the collector.
- The daily workflow (`daily-radar.yml`) collects, prunes expired snapshots
  via `scripts/prune-reports.ts` (`RADAR_REPORT_RETENTION_DAYS`, default 90),
  and commits the result. Do not commit generated output by hand.
- Do not commit tooling artifacts: `.taste-skill/`, `mobile-reels/`, and
  `docs/superpowers/` are gitignored for that reason.

## Watchlist endpoint

`app/api/watchlist/check` is the only mutating route and fetches
user-supplied URLs. All outbound requests must go through
`lib/watchlist-fetch.server.ts` (`safeFetch`), which pins DNS results and
rejects private/mixed-scheme targets. Do not call `fetch` on request-derived
URLs directly.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

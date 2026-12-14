# AI Tech Radar

Discover technology worth paying attention to—not just what is popular.

AI Tech Radar is a free technology discovery platform for AI apps, open-source projects, models, research and emerging technology. It gathers public-source evidence and links visitors back to original sources. Its strongest current coverage is AI software and developer tools, with discovery expanding across creator, founder and research workflows.

- Browse without creating an account
- Save tools and projects in a browser-based personal toolkit
- Export and import a JSON backup of your toolkit
- Follow source links to verify product and project information
- Automated discovery collection through GitHub Actions
- Next.js App Router application, designed for deployment on Vercel

## The application

The Next.js app lives at the **repository root**. Its main pages are:
- `/` — introduces AI Tech Radar and previews recent launches and news.
- `/explore` — searches apps, repositories, models and research, with Discover, Trending, For you and New views.
- `/tools/[slug]` — provides a profile for a catalogued app, project or model, including capabilities, alternatives and related workflows where available.
- `/workflows` and `/workflows/[slug]` — presents curated, step-by-step tool workflows.
- `/news` — browses the technology briefing.
- `/watchlist` — the personal toolkit for saved apps, repositories, models, workflows and collections.
- `/methodology` — explains the discovery and ranking approach.

Trending is a view inside Explore, not a separate destination. The legacy `/dashboard`, `/open-source-radar`, and `/tools` index routes redirect to `/explore`; individual profiles remain available at `/tools/[slug]`.

Explore provides:
- A source-linked catalog of apps, repositories, models and research papers
- Search and filters for content type, audience, task and cost where data is available
- Browser-local “For you” interests and “New” discoveries
- Side-by-side comparison for supported repository entries
- Product profiles with source links and related alternatives
- A public read-only JSON endpoint at `/api/radar`

The personal toolkit is stored in the current browser. It is not account-based and does not sync across browsers or devices. Visitors can export a JSON backup and import it elsewhere. Update checks are initiated from the toolkit; they are not automatic email or push notifications.

Audience evidence is generated from fields returned by the collector. It is not an AI-generated claim about quality, product-market fit, or content potential.

## Repository structure

```text
.
├── app/                         # Next.js App Router: pages, layouts, API routes
│   ├── api/radar/route.ts        # Public latest-report endpoint
│   ├── error.tsx                # Application error boundary
│   ├── globals.css              # Global design system
│   ├── layout.tsx                # Root document and metadata
│   ├── loading.tsx               # Route loading state
│   └── page.tsx                  # Public landing page (/)
├── components/
│   ├── dashboard/                # Dashboard composition and interactions
│   ├── discoveries/              # Reusable discovery components
│   └── layout/                   # Shared navigation and shell
├── lib/                          # Server-side data access and utilities
├── types/                        # Shared TypeScript data contracts
├── scripts/                      # TypeScript collection and trends pipeline
├── tests/                        # Collector and app unit tests
├── reports/                      # Dated Markdown and JSON reports
├── .github/workflows/            # Collector, tests, and Next.js checks
├── package.json                  # Next.js application dependencies
└── README.md
```

The folders have separate responsibilities: `app/` owns routes, `components/` owns reusable UI, `lib/` owns data access, and `types/` owns shared contracts. The TypeScript collector remains an independent pipeline alongside the web application.

## Run the app locally

Requirements:
- Node.js 24 or newer (recommended for `--experimental-strip-types` collector runs)
- pnpm 12.25.1 (pinned in `package.json`)

Install and start the Next.js app from the repository root:

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

Validate before pushing:

```bash
pnpm typecheck
pnpm lint
pnpm build
```

Optional report-source override: copy `.env.example` to `.env.local` and set `RADAR_REPORT_URL`. By default, the app reads `reports/latest.json` from this repository's public `main` branch through GitHub Raw. The server caches the report for five minutes.

## Discovery pipeline

Public sources:
- **GitHub Search API** — repositories, activity, adoption, forks, license, topics, and issue counts
- **GitHub Releases API** — latest published release evidence for leading repository candidates
- **Hacker News Algolia API** — discussions and community engagement
- **Hugging Face Hub API** — recently updated Spaces filtered by AI task tags such as text generation, image generation, speech, agents, and MCP
- **GitHub agent ecosystem searches** — agent skills, frameworks, tool integrations, MCP servers, memory/retrieval, and evaluation/observability projects
- **GitHub security-tool searches** — authorized security testing, reconnaissance/OSINT, network and wireless security, web/API testing, penetration testing, sandbox labs, password auditing, vulnerability assessment, code/cloud security, forensics, and threat detection

GitHub Actions runs the collector daily at **02:17 UTC (08:02 Nepal time)** and supports manual runs. Each successful collection updates:
- `reports/YYYY-MM-DD.md`
- `reports/snapshots/YYYY-MM-DD.json` (historical machine-readable snapshot)
- `reports/latest.md`
- `reports/latest.json`

The dated JSON snapshots preserve daily stars, forks, releases, and metadata so future trend comparisons can be based on observed changes rather than a one-day ranking.

The latest report contains unique discoveries from the configured source queries. A dedicated AI agent ecosystem lane distinguishes reusable agent skills (instructions and workflows), frameworks (orchestration and execution), tools/integrations (actions exposed to agents), MCP servers (protocol-based integrations), memory/retrieval, and evaluation/observability. These categories are separate because they solve different engineering problems. Agent discovery runs multiple focused GitHub searches per category, then validates the repository name and description against the category purpose; topic tags are discovery hints, not sufficient evidence on their own. Security-testing projects that only mention agent memory are excluded from the memory lane. Search results remain discovery leads and should be checked at the original repository. A separate Security & Ethical Hacking lane covers GitHub-hosted tools and research projects for authorized testing, defense and investigation, grouped by practical security workflow. Check each repository's license before adopting it; a missing license is not permission to reuse the code. Tools that perform active scans should only be used on systems you own or have explicit permission to assess. The web application reads the published JSON; the collector remains the source of truth. For leading GitHub repositories, the collector also extracts an opening overview from the repository README. This is maintainer-written source text, not an AI-generated product summary; the GitHub description remains available as a fallback.

Run the collector and unit tests locally:

```bash
pnpm test:unit
pnpm collect:radar
pnpm collect:tools
pnpm collect:trends
```

## Audience perspectives

| Audience | Evidence surfaced | Useful next step |
| --- | --- | --- |
| Developers | Language, license status, activity date, open issues, and project metadata | Inspect maintenance, license terms, security posture, and integration fit |
| Startup founders | Community engagement, topics, and project homepage when available | Investigate the problem, alternatives, customers, and willingness to pay independently |
| Tech creators | Research starting point, primary-source link, demo/homepage, and discussion link when available | Test the workflow and verify claims before publishing |

**Important:** stars, forks, likes, and discussion activity do not prove customer demand or willingness to pay. Creator research prompts do not establish that a tool works as described. Always verify at the source.

## Radar signal score

GitHub repository entries receive a **0–65 discovery sorting score**:

| Signal | Maximum |
| --- | ---: |
| Recent activity | 25 |
| Star adoption | 20 |
| Fork activity | 10 |
| Repository completeness | 10 |
| Archived/disabled penalty | -25 |

The score is a bounded heuristic to prioritize inspection. It is **not** a software quality, safety, security, market-potential, or usefulness rating. Hacker News and Hugging Face entries use their available engagement metadata and are not assigned the GitHub repository score.

### Personal Radar and toolkit

Explore includes browser-local views:
- **For you:** matches discoveries against selected topic interests.
- **New:** keeps discoveries added after the browser's first catalog baseline until they are reviewed.
- **Trending:** compares observed changes over supported time windows and sources.

The Watchlist / My Toolkit workspace can save apps, repositories, models and workflows; organise them into collections; record status and purpose notes; check supported sources for updates; and export or import a JSON backup.

Personal preferences and saved entries are stored in the current browser's local storage. They are not synced across devices and are not attached to a personal account. The first visit creates a baseline instead of marking the entire existing feed as new. Update checks are user-initiated. Star-count and generic metadata changes are deliberately excluded from the project update feed to reduce noise. Release metadata is collected for the top 30 ranked GitHub repositories per run; repository activity comparisons use GitHub's push timestamp.

## Search visibility and analytics

The public site includes a technical SEO baseline:
- Page titles, descriptions, canonical URLs, Open Graph and Twitter metadata
- A generated 1200 × 630 social sharing image
- `/robots.txt` and `/sitemap.xml` for crawlers
- WebSite and SoftwareApplication JSON-LD structured data
- The JSON report API is marked `noindex` so search engines focus on the public pages

The canonical production origin defaults to `https://www.aitechradar.dev`. To use a different domain, set `NEXT_PUBLIC_SITE_URL` to its origin (for example, `https://example.com`) in Vercel under **Settings → Environment Variables**, then redeploy. The same variable controls canonical metadata, robots, the sitemap, RSS links, project badges, and the generated share image.

### Vercel Web Analytics

The app includes `@vercel/analytics` in the root layout. To start collecting visits:
1. Open the AI Tech Radar project in Vercel.
2. Open **Analytics** and enable **Web Analytics**.
3. Deploy the updated app.
4. Return to Analytics to review page views, top pages and referrers.

The integration automatically tracks page views in production; it does not collect analytics during local development. Analytics data will appear only after the Vercel feature is enabled and the updated deployment receives traffic.

### Search engine setup

After deployment, add the production domain to Google Search Console, verify ownership, and submit `https://www.aitechradar.dev/sitemap.xml` (or the custom-domain sitemap). Search Console verification and submission are manual account steps; publishing a sitemap does not guarantee indexing or rankings.

SEO foundations make pages understandable to crawlers and share previews. They do not guarantee traffic. The site publishes its discovery workspaces, a methodology page, and individual project details from the current collection. Keep each detail page useful and source-linked; do not create thin pages for arbitrary filters or queries.

## Deploy on Vercel

1. Import this GitHub repository into Vercel.
2. Keep **Root Directory** set to the repository root (`./`).
3. Confirm Vercel detects **Next.js** automatically.
4. Use pnpm as configured in `package.json`; Vercel should run `pnpm install` and `pnpm build`.
5. Deploy the `main` branch.

Keep Vercel's Root Directory set to the repository root. The root-level `app/` directory and `package.json` define the Next.js application.

After the repository is connected, Vercel can build the app when the collector commits a new report. Public pages refresh their server-cached reports periodically. GitHub Pages is not used.

## Reliability and limitations

- Collector tests run independently from the Next.js checks.
- The Next.js workflow runs TypeScript, ESLint, and a production build.
- Temporary source failures and malformed API responses are handled by the collector.
- The feed is a discovery shortlist, not a complete index of technology.
- Search APIs can change, rate-limit requests, or return incomplete results.
- Genuine growth detection requires historical snapshots and change tracking; recent activity alone is not growth.
- A Hugging Face Space may be sleeping, gated, or require hardware.
- The app intentionally does not invent market demand, project quality, or creator angles.

## Future direction

The next useful gains are deeper trend history, broader coverage for non-developer audiences, and more decision-ready evidence on individual tools. Those should build on the same shared collection and typed report contract.

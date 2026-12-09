# AI Tech Radar — Product & Business Blueprint

**Status:** Working blueprint — planning only  
**Based on:** repository state at commit `52609e7f79b5bb9896f0538662b59387d2e203c2`  
**Safety rule:** This document does not authorize changes to production code, data, deployment settings, environment variables, domains, analytics, or the default branch.

## 1. Executive direction

Evolve AI Tech Radar from a source-linked discovery feed into a practical AI and emerging-technology decision platform.

**Product promise:** Discover what matters. Know what to use. Get the work done.

The product should help a visitor move through four decisions:

1. What am I trying to accomplish?
2. Which tools are suitable for this task and my constraints?
3. How do I combine them into a reliable workflow?
4. What should I save, test, or use next?

The existing discovery engine remains the foundation. Do not replace it with a new application or discard collected reports.

## 2. The user problem

The core problem is not a shortage of AI tools. It is decision overload:

- Tool discovery is fragmented across launch sites, GitHub, model hubs, social feeds, newsletters, and vendor blogs.
- Tool lists rarely explain which option fits a real task.
- Pricing, free limits, local/self-hosted options, hardware requirements, and setup effort are difficult to compare.
- People repeatedly research the same categories and lose useful discoveries.
- A tool's popularity is not proof that it is suitable for a particular user.

AI Tech Radar should reduce research time and help users make informed choices. It must not promise that every recommendation is objectively best.

## 3. Initial audience and scope

Keep the wider audience in the product vision, but validate the first experience with two practical groups:

- **Creators and marketers:** produce images, audio, video, social content, and marketing assets.
- **Developers and technical builders:** evaluate coding tools, models, APIs, agent frameworks, and self-hosted projects.

Founders, researchers, designers, and hackers remain supported through discovery categories and audience filters. Do not build separate complex dashboards for every persona in the first release.

## 4. Product architecture — preserve and extend

| Existing capability | Decision | Safe evolution |
|---|---|---|
| Home / landing page | Keep | Clarify the promise and guide visitors to a task or discovery path. |
| Explore | Keep | Remain the canonical searchable catalog for apps, repositories, and papers. |
| Trending | Keep | Explain the signal and its time window; do not imply popularity equals quality. |
| News / Briefing | Keep | Separate editorial updates from launches, releases, and scheduled events. |
| Watchlist | Keep | Preserve saved-item behavior, update, and export workflows. |
| Daily discovery collectors | Keep | Improve source coverage and metadata incrementally; retain historical reports. |
| Existing URLs | Preserve | Avoid breaking indexed URLs; use redirects only when necessary and tested. |

The approved discovery/briefing information architecture dated 2026-12-06 remains a constraint, not something to silently undo.

## 5. Proposed user experience

### A. Task-first entry point

Add a simple task prompt alongside the existing discovery routes:

**“What are you trying to get done?”**

Starter task families:
- Create an image
- Produce audio or a voiceover
- Make a video
- Create social content
- Build a website or app
- Build or run an AI agent
- Research a topic or evaluate a model

A task page should first provide a useful curated answer, not require sign-up or an AI API call.

### B. Tool intelligence profile

For each supported tool, progressively add:
- What it does in plain language
- Best-fit tasks and cases where it is not a good fit
- Product type: SaaS, model, library, API, platform, or self-hosted application
- Deployment: cloud, local, self-hosted, or hybrid
- Pricing and free-tier details with source and verification date
- Hardware/runtime requirements when known
- Setup difficulty and prerequisites
- Official documentation and primary sources
- Alternatives, including free and local options where verified
- Last checked date and evidence quality

**Important distinction:** source verification means that a source or product page was checked. It does not mean the product's quality, security, privacy, or claims have been independently certified.

### C. Workflow guides

Start with a small number of high-quality guides:
1. Faceless short-form content: idea → outline/script → assets → voice/audio → edit → captions → publish.
2. AI audio production: script → voice/music/sound assets → cleanup/mix → export.
3. AI-assisted software development: define task → inspect repository → plan → implement → test → review.

Each guide should list steps, tool choices, reasons, alternatives, prerequisites, estimated effort, known costs, and copyable prompts. Label estimates as estimates and date-check volatile pricing.

Do not build a complex visual automation builder in the first phase.

### D. Personal Toolkit

Build on the existing Watchlist rather than replacing it:
- Saved tools and workflows
- Optional user notes or collections
- Status labels: Want to try, Testing, Using, Useful, Not useful

First preserve the current local-storage behavior. Account-based sync is a later decision requiring privacy, authentication, and operating-cost analysis.

## 6. Trust and data quality

Use primary sources wherever possible:
- Official product pages and documentation
- Official pricing pages and changelogs
- GitHub repositories and releases
- Hugging Face model and paper pages
- Official research or company announcements

For each fact, store or display provenance and a last-verified date when feasible.

Keep these dates distinct:
- First discovered
- Officially launched/published
- Last updated/released
- Last checked by our system

Never invent pricing, free limits, hardware compatibility, or capabilities. If unknown, say unknown.

Recommendations should consider task fit, constraints, evidence, maintenance, and cost—not just stars, votes, or hype.

## 7. Revenue model — staged and transparent

### Stage 1: no-cost validation
- Keep the core discovery experience useful and accessible.
- Measure real usage before adding monetization complexity.
- Identify which tool categories and workflows attract meaningful engagement.

### Stage 2: affiliate revenue
- Add affiliate links only where a genuine relevant program exists.
- Clearly disclose affiliate relationships near the relevant links.
- Never let commission determine organic rankings or recommendations.
- Track outbound clicks and conversions where the provider permits it.

### Stage 3: sponsored placements
- Offer clearly labeled sponsored slots with fixed, transparent placement rules.
- Separate sponsored inventory from organic ranking and recommendation logic.
- Require a relevant, legitimate product and a review process.
- Do not sell fake reviews, rankings, or unsupported endorsements.

### Stage 4: paid products (only after demand is demonstrated)
Potential products include premium workflow packs, curated research briefings, or team features. Do not build subscriptions before validating repeat usage and willingness to pay.

**Financial principle:** revenue is not guaranteed. First target a measurable contribution toward domain, hosting, and unavoidable service costs; then evaluate sustainable profit.

## 8. Measurement plan

Use the existing analytics foundation, after verifying its configuration and privacy behavior.

Measure events that answer product questions:
- Task prompt submitted
- Workflow opened
- Tool profile opened
- Official website/docs clicked
- Tool saved or removed
- Comparison started
- Affiliate outbound click
- Sponsored placement click

Core measures:
- Search-to-useful-click rate
- Workflow engagement and completion signals
- Returning visitors
- Saves per active visitor
- Outbound click-through rate
- Revenue and revenue per eligible outbound click, when available

Do not optimize for page views alone. Avoid collecting personal information that is not necessary.

## 9. Delivery sequence

### Phase 0 — safety and baseline
- Record the current production baseline and default-branch SHA.
- Inspect existing routes, data contracts, collectors, tests, analytics, and deployment workflow.
- Identify URL, data, and backward-compatibility risks.
- Make no production changes.

### Phase 1 — focused product foundation
- Finalize the task-first information architecture.
- Define a small, source-backed tool profile schema.
- Create a few editorially reviewed workflow guides.
- Add clear internal links from Explore to relevant task/workflow pages.
- Preserve existing pages and saved-item behavior.

### Phase 2 — recommendation quality
- Add transparent fit criteria and constraint filters.
- Add free/paid/local/cloud alternatives where verified.
- Collect feedback on whether recommendations helped users complete tasks.

### Phase 3 — personal utility and retention
- Improve saved collections and notes.
- Add relevant updates for saved tools.
- Consider weekly digests only after users demonstrate repeat interest.

### Phase 4 — monetization
- Test relevant affiliate links.
- Introduce clearly labeled sponsorship only after there is enough relevant audience and a review process.
- Consider premium features only after demand validation.

## 10. Engineering and release safeguards

- Work only on a dedicated feature branch.
- Never commit directly to `main`.
- Never delete or overwrite reports, historical data, environment variables, secrets, or deployment settings as part of this project without explicit approval.
- Do not change production integrations or incur paid API costs without explicit approval.
- Keep changes small and reviewable.
- Before each change, identify affected routes, data contracts, and rollback path.
- Run relevant unit tests, type checks, lint, and production build.
- Review the diff for accidental deletions, URL changes, secret exposure, and unrelated formatting.
- Use a preview deployment before production.
- Merge and deploy only after explicit user approval.

## 11. Decisions still requiring evidence

Do not assume answers to these questions:
- Which task category has the strongest visitor demand?
- Which affiliate programs are actually available and eligible?
- What is the current monthly operating cost?
- Which analytics events are already implemented and verified?
- Which tool metadata can be collected reliably without expensive APIs?
- Does the existing audience prefer a task-first entry point or direct catalog search?

Answer these with repository inspection, analytics evidence, small user tests, and current primary-source research.

## 12. First implementation candidate

After the baseline audit and blueprint review, the safest first code change is a small, additive task-discovery entry point that links to a few curated workflow pages. It should not replace Home, Explore, Trending, News, or Watchlist, and should not require a new paid API.

**Definition of success:** a first-time visitor can explain what AI Tech Radar helps them do, find a suitable tool for one real task, understand why it fits, and reach a useful next step without being overwhelmed.

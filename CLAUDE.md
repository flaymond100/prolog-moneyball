# CLAUDE.md

Guidance for Claude Code (and other agents) working in this repository.

## Purpose

PROLOG Moneyball is a staff dashboard for PROLOG Cycling Team (a women's road team near Leipzig, launching in the 2027 season). Staff use it to evaluate and compare riders in the style of a Football Manager scouting tool: rider profile, compare, form and readiness, and development (Current Ability / Potential Ability). Riders get a small portal: a season dashboard, the team calendar, their kit order and their own basic profile.

**Read [`docs/knowledge-base.md`](docs/knowledge-base.md) before starting each phase.** It is the source of truth for domain rules, formulas, priors, data sources and privacy constraints. Work is tracked in [`docs/TODO.md`](docs/TODO.md). If a task and the knowledge base disagree, the knowledge base wins — stop and ask Kosta.

## Stack

- **Front end:** Vite, React 18, TypeScript (strict, `noUncheckedIndexedAccess`), Tailwind + shadcn/ui, TanStack Query / Table / Router (hash history), ECharts via `echarts-for-react`, three.js (the rider dashboard's season road only), zod.
- **Back end:** Supabase Postgres, Edge Functions (Deno), pg_cron + pg_net, Vault. Training data comes from the intervals.icu API.
- **Tests:** Vitest, Testing Library, Playwright, pgTAP (`supabase test db`).
- **Hosting:** static SPA on GitHub Pages; Supabase deploys via GitHub Actions.
- **Package manager:** pnpm workspaces.

## Folder Map

```
apps/web            React app (Vite)
packages/metrics    pure TS formulas, no IO — shared by the app and Edge Functions
packages/types      generated DB types + zod schemas
supabase/           migrations, Edge Functions, seed.sql, pgTAP tests
supabase/functions  pnpm workspace @prolog/functions; _shared/ uses web-standard APIs only, tested with Vitest
docs/               knowledge-base.md, metrics/ (one page per metric: meaning, worked examples, formulas as implemented), TODO.md, runbook.md, intervals-api.md; privacy.md and dpia.md to come (TODO 8.6)
```

## Commands

```bash
pnpm install              # install all workspaces
pnpm dev                  # run apps/web dev server
pnpm build                # build every workspace (pnpm -r build)
pnpm typecheck            # tsc --noEmit across workspaces
pnpm lint                 # ESLint, zero warnings allowed
pnpm format               # Prettier write
pnpm test                 # Vitest across workspaces
pnpm test:e2e             # Playwright tests against a production build served from /prolog-moneyball/
pnpm db:seed              # local only: reset the database with the synthetic seed, then run the model jobs over it
pnpm dev:local            # dev server against the local Supabase stack (sign in as coach@example.com, or rider@example.com for the rider portal, via Mailpit)
pnpm demo:snapshot        # local only: refresh the public demo's fictional-rider snapshot (runbook §15)
```

`supabase/seed.sql` holds 12 fictional riders (TODO 9.1) and is loaded by every `supabase db reset`, locally and in CI. It never goes to the live project (no `--include-seed`). pgTAP tests start by clearing the seeded tables inside their own transaction, so they pass with or without the seed.

Routing uses TanStack Router with hash history (`src/router.ts`), so deep links survive a refresh on GitHub Pages. The Vite `base` comes from `VITE_BASE_PATH` (`/prolog-moneyball/` on GitHub Pages, `/` for a custom domain). See `apps/web/.env.example`.

Supabase commands (from Phase 2): `supabase start`, `supabase db diff`, `supabase test db`, `pnpm gen:types`.

`pnpm gen:types` writes `packages/types/src/db.ts` from the **local** database (run `supabase db reset` first), then formats it with Prettier. CI regenerates it and fails if the committed file differs. The output depends on the Supabase CLI version, so CI pins it (`3.6.0` in `.github/workflows/supabase.yml`); upgrade the local CLI and the pin together.

## Rules

- **Never commit secrets.** Not in the repo, the client bundle or `cron.job` SQL. The client only ever gets `VITE_SUPABASE_URL` and the publishable key. The service role key never leaves Supabase and CI secrets.
- **Schema changes only via migrations** in `supabase/migrations`. Never edit the remote database by hand. Regenerate DB types after every migration; CI fails on stale types.
- **Formulas only in `packages/metrics`**, as pure functions on plain arrays/values, with unit tests at 100% branch coverage. When a formula, prior or nightly job changes what a number means, update its page in `docs/metrics/` (and the in-app Metrics Guide) in the same PR, and recompute any worked example it affects.
- **Priors only in seed tables.** Every number marked `[prior]` in the knowledge base goes into a seed table (`benchmark_points`, `ca_weights`, `model_priors`, …), never hard-coded. Never invent a formula or threshold — if something is missing, stop and ask.
- **British spelling in UI copy** (organisation, colour, analyse, programme, normalise). Title Case for headings, buttons and navigation labels; sentence case for body text. Dates as 19 October 2026.
- **Privacy:** cycle data and medical markers are `medical`-only with active consent and never appear in squad tables, scatter, compare or exports (knowledge base §11).
- **Body weight:** kg and body fat are coach/medical only (KB §11). Client roles get column-level grants on `athletes`, `activities`, `activity_intervals`, `wellness`, `power_curves`, `activity_power_curves`, `planned_events` and `lab_tests` that exclude kg, body fat and `raw`, so never `select *` (or `return=representation`) on them; coach and medical read kg from `v_body_mass`. A new column on these tables needs its own `grant select (col)` in the same migration.
- **Kit orders:** prices, bank details and participants never enter the repo (it is public); `seed.sql` and tests use invented prices.
- **Workflow:** one TODO task = one branch and one PR. A task is done only when its acceptance criteria pass and CI is green. Ask before anything that touches the remote database outside a migration, rotates secrets or deletes data.
- **shadcn/ui on React 18:** add components with `pnpm dlx shadcn@latest add <name>` from `apps/web`. Current shadcn templates assume React 19 (`ref` as a prop). Wrap a component in `React.forwardRef` when it is used as a Radix `asChild` target (e.g. a Button inside a TooltipTrigger). Check the generated `cn` import points at `@/lib/utils`.
- **Rating colours:** use `RatingChip` and the `--rating-band-*` tokens. Never hard-code band colours. The colour-blind-safe palette is switched with `data-palette="colour-blind"` on any ancestor.
- **Out of v1:** Banister impulse-response model, recruitment UI, rider access to performance data. Keep schema and scoring recruitment-ready (`cohort`, `data_source`, scoring on plain arrays).
- **Riders** sign in to the rider portal only (KB §12): Dashboard, Calendar, Kit and My Profile. They are not staff, so `is_staff()` policies already shut them out; give them access only through rider policies with pgTAP tests, never by widening a staff policy.

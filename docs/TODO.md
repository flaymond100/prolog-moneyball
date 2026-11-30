# PROLOG Moneyball – Implementation TODO

Oct 19, 2026 · @Kosta

## How to work through this list

Work phase by phase, top to bottom; every task names its acceptance criteria (AC), and a task is ticked only when its AC pass and CI is green. Domain rules, formulas and priors are in **PROLOG Moneyball – Agent Knowledge Base** (`docs/knowledge-base.md`, referenced below as KB §n).

- One task = one branch and one PR, unless tasks are marked as grouped.
- If a task conflicts with the KB, the KB wins; stop and ask Kosta.
- Never invent a threshold or formula. Seed priors in tables, never in code.
- Ask before anything that touches the remote database outside a migration, rotates secrets or deletes data.
- Stack: Vite + React 18 + TypeScript (strict), pnpm, Supabase, TanStack Query/Table/Router, ECharts, Tailwind + shadcn/ui, zod, Vitest, Playwright, pgTAP. British spelling in UI copy.
- Out of v1: Banister model, recruitment UI, rider logins.

## MVP scope (agreed with Kosta, 2 November 2026)

Collect data first, then build on it. The sync stores every raw response, so all metrics can be computed later from what is already stored.

1. **Collect:** the go-live checklist (10.5) with the runbook (`docs/runbook.md`): restore the project, push migrations, deploy `sync-nightly` and `backfill`, schedule 3.6, onboard riders, backfill. Workouts and training load only (CTL, ATL, ramp rate, eFTP, weight) until the lawyer signs off the privacy documents (KB §11, `wellness_scope`).
2. **First useful dashboard:** 9.1 (slim synthetic seed), 5.1, 5.3, 7.1–7.3, 5.6, 4.3, a load-only Form board (CTL/ATL/TSB, ramp rate, eFTP), 10.1.
3. **Deferred until after the MVP:** 4.2 extras, the wellness half of 5.2 (readiness, HRV, wellness composite), 5.4, 5.5, 5.7 beyond what 7.1–7.3 need, 7.4–7.8, 8.1–8.5 (8.6 is needed before health data is collected), 10.2, 10.3, Phase 11.

## Phase 0 – Repository and conventions

- [x] **0.1 Create the repo.** `gh repo create prolog-moneyball --private` (GitHub Pages on a private repo needs GitHub Pro or higher; if not available, ask Kosta before making it public). Add `README.md`, proprietary `LICENSE`, `.gitignore` (node, `.env*`, `supabase/.temp`, `supabase/.branches`). AC: `main` is protected (PR required, CI must pass).
- [x] **0.2 Add the docs.** Save the KB as `docs/knowledge-base.md` and this list as `docs/TODO.md`. AC: both files in `main`.
- [x] **0.3 Write `CLAUDE.md`.** Purpose, stack, folder map, commands, and these rules: never commit secrets; schema only via migrations; formulas only in `packages/metrics` with tests; priors only in seed tables; British spelling; read the KB before each phase. AC: README links to it.
- [x] **0.4 Set up the pnpm monorepo.** Workspaces `apps/web`, `packages/metrics` (pure TS, no IO), `packages/types`, plus `supabase/`. AC: `pnpm -r build` passes on an empty skeleton.

## Phase 1 – Scaffold and tooling

- [x] **1.1 Scaffold the web app.** `pnpm create vite apps/web --template react-ts`; TS `strict` and `noUncheckedIndexedAccess`; path aliases (`@/`). AC: `pnpm dev` serves a blank page.
- [x] **1.2 Lint and format.** ESLint flat config (typescript-eslint, react-hooks, jsx-a11y), Prettier, husky + lint-staged pre-commit. AC: `pnpm lint` passes with zero warnings.
- [x] **1.3 Tests.** Vitest + Testing Library in `apps/web`, Vitest in `packages/metrics`, Playwright smoke test. AC: one sample test of each kind passes.
- [x] **1.4 CI.** GitHub Actions on PR: install → typecheck → lint → unit tests → build. Second workflow: `supabase db lint` and migration dry-run against a local stack. AC: a PR shows green checks.
- [x] **1.5 UI foundation.** Tailwind + shadcn/ui; dark theme from the PROLOG palette (KB §12); rating colour tokens 1–5 red, 6–10 amber, 11–15 green, 16–20 teal, plus a colour-blind-safe alternative; tabular numerals. AC: a `/dev/palette` route renders rating chips 1–20 in both palettes.
- [x] **1.6 Routing for GitHub Pages.** TanStack Router with hash history (or browser history + `404.html` fallback); Vite `base` from an env var (`/prolog-moneyball/` or `/` for a custom domain). AC: a deep link survives a hard refresh on a production build served from a sub-path.

## Phase 2 – Supabase link and schema

- [x] **2.1 Link the project and create the baseline.** `supabase init`, `supabase link --project-ref <ref>`. The project started empty, so a baseline migration creates `athletes`, `activities`, `activity_intervals`, `wellness` and `staff` per KB §4–5 (raw jsonb + generated columns, RLS on). Confirm the project region is in the EU and report it. AC: migrations apply to a fresh local database and `supabase db diff` is empty.
- [x] **2.2 Generated types.** `supabase gen types typescript --local > packages/types/src/db.ts` (from the migrations, so CI needs no remote credentials); npm script `gen:types`; CI fails on stale types.
- [x] **2.3 Extend `staff`.** Add `role` enum (`coach`, `analyst`, `medical`, `viewer`) and helper functions `is_staff()`, `has_role(text)` (security definer, stable). AC: pgTAP tests for each role.
- [x] **2.4 `rider_profiles`.** Columns per KB §5 incl. `date_of_birth`, `training_age_years`, `training_age_entered_on`, `background`, `primary_type_override`, `hrv_source`, `cohort` (`squad`/`prospect`/`alumni`, default `squad`), `data_source` (`intervals`/`manual_upload`, default `intervals`), `contract_end`. AC: coach writes, staff read.
- [x] **2.5 `lab_tests` and `anthropometrics`.** Fields and range checks exactly as KB §10; unique (`athlete_id`, `test_date`, `method`); audit table or trigger for edit history. AC: out-of-range inserts fail with a readable error.
- [x] **2.6 Sync target tables.** `power_curves`, `planned_events`, `durability_efforts`, `sync_runs` per KB §5; raw jsonb + generated columns where useful.
- [x] **2.7 Model tables and seeds.** `benchmark_sets`, `benchmark_points`, `ca_weights`, `model_priors` (with a history table). Seed exactly the values in KB §6 (benchmarks), §7 (CA weight matrix) and §8 (PA priors), each with citation or `[prior]` note. AC: seeds are idempotent; every weight row per type sums to 100.
- [x] **2.8 Output tables.** `rider_ratings`, `rider_ca_pa` (incl. `pa_p10/p50/p90`, `ca_12m_p50`, `type_probs`, `model_version`, `seed`), `forecasts`, `saved_layouts`, `saved_filters`. AC: service role writes, staff read.
- [x] **2.9 Privacy tables.** `consents`, `cycle_data`, `medical_markers` per KB §11; RLS: `medical` role **and** active consent. AC: pgTAP proves `coach` and `analyst` cannot select them.
- [x] **2.10 Weight visibility.** View or column privileges so only `coach`/`medical` see kg; other roles see W/kg only. AC: pgTAP test.
- [x] **2.11 RLS test suite.** pgTAP test for every table's policies, run in CI with `supabase test db`.

## Phase 3 – Nightly sync

- [x] **3.1 Secrets.** `supabase secrets set INTERVALS_API_KEY=… CRON_SECRET=…`; store `project_url` and `cron_secret` in Vault. AC: `select * from cron.job` shows no plaintext secret. *Status (20 October 2026): secrets and Vault entries set and matched by hash; the AC is checked when 3.6 creates the jobs.* *Done (20 November 2026): `cron.job` commands read `vault.decrypted_secrets`; no key or token in their SQL.*
- [x] **3.2 intervals.icu client** (`supabase/functions/_shared/icu.ts`). Basic auth (`API_KEY:<key>`), throttle ≤5 req/s, honour 429 `Retry-After` with exponential back-off, log remaining rate limit, zod-validate known fields but keep the full JSON. AC: unit tests with mocked fetch cover 200, 429 and 5xx.
- [ ] **3.3 Confirm endpoints.** Check every endpoint in KB §4 against the live Swagger, especially power-curve window syntax and the events filter; record findings in `docs/intervals-api.md`. AC: a test script hits each endpoint once for one rider. *Status (2 November 2026): done except activity detail, streams and event fields, which need one re-run once a rider syncs a device directly (current athletes are Strava-only test data).*
- [x] **3.4 `sync-nightly` Edge Function.** Verifies `x-cron-secret`, then for each coached athlete (from `athlete-summary`):
  1. Upsert `athletes`.
  2. Activities from today − 4 days; detail with intervals for new or changed ones; strip `icu_intervals`/`icu_groups` into `activity_intervals`; skip and log Strava-sourced ones.
  3. Wellness for the last 4 days; strip `menstrualPhase*` unless active `cycle_data` consent (then write to `cycle_data`).
  4. Power curves for 42 d, 84 d and season (from the season start setting, `r.{start}.{today}`) into `power_curves`.
  5. Planned workouts and races (`WORKOUT,RACE_A,RACE_B,RACE_C`) for the next 56 days into `planned_events`.
  6. Write a `sync_runs` row.

  AC: re-running is idempotent; fewer than 400 API calls per night for 12 riders.
- [x] **3.5 `backfill` Edge Function.** Same logic with `{athlete_id?, from, to}` in 30-day chunks. AC: 365 days for 12 riders stays under 5,000 calls/day (split across nights if needed).
- [x] **3.6 Schedule.** Migration enabling `pg_cron` + `pg_net`; `sync-nightly` at 02:30 UTC and `refresh-derived` at 03:15 UTC via `net.http_post` with Vault values. AC: `cron.job_run_details` shows success the next morning. *Deferred to the go-live checklist (10.5), agreed with Kosta on 2 November 2026: it needs the live project and the deployed functions.* *Done (20 November 2026): both jobs run nightly on the live project and succeed (18 `sync-nightly` and 8 `refresh-derived` successful runs by 20 November).*
- [x] **3.7 Sync health.** View `v_sync_health` (last success per rider, stale > 48 h); banner in the app when the last run failed.
- [x] **3.8 Wellness normalisation.** Implement `normaliseWellness()` in `packages/metrics` per KB §4 gotchas, after checking scale directions against real raw JSON. AC: unit test that higher always means better. *Status (2 November 2026): `sleepQuality` checked against real data; the other fields follow the KB until a rider logs them (10.5).*

## Phase 4 – Auth and app shell

- [x] **4.1 Supabase Auth.** Magic link login; after login check `staff` membership and role; non-staff see a "no access" page. Add the GitHub Pages URL and `localhost` to Auth redirect URLs. AC: Playwright covers staff and non-staff paths. *Status (2 November 2026): redirect URLs are in `supabase/config.toml` (local); the live project gets them in 10.5.*
- [ ] **4.2 App shell.** Sidebar (Squad, Form, Compare, Scatter, Tests, Settings), rider switcher, global "as of" date picker, role-aware navigation (Settings sections hidden by role).
- [x] **4.3 Data layer.** TanStack Query hooks per view using generated types; error boundary; skeleton loaders; a metric registry (`id`, label, unit, format, source column, higher-is-better) used by table, scatter and filters. AC: adding a metric to the registry makes it available in all three views. *Status (23 November 2026): done. Every view reads the live database: ratings (benchmark or squad-relative), rider type, CA and PA, power curves, durability (`v_durability`: the funnel and the Compare chart), weekly eFTP (`v_eftp_weekly`, new: W and W/kg from wellness `sportInfo`, no kg), lab and power tests, training load. The squad table, scatter and filters all take their metrics from the registry: a registry metric without a hand-made column gets a plain one (tested). Squad-relative mode is a per-browser toggle in Settings with a header badge; CA and PA stay on the benchmark set. Views show a skeleton while riders load, an error card with Try Again when loading fails, and the router's error card when a view crashes. Left for their own tasks: 12-week compliance (5.5, waiting on the TrainingPeaks question), readiness (5.2, waiting on legal sign-off), rider notes (no table yet).*

## Phase 5 – Derived metrics

- [x] **5.1 `packages/metrics` core.** Pure functions: `ratingFromZ`, `ratingFromAnchors`, `normaliseWellness`, `lnRmssdStats`, `projectLoad` (CTL/ATL), `retainedPct`. AC: 100% branch coverage; fixtures from KB worked examples (e.g. 5 s 15.3 W/kg → 15, 60 min 4.1 W/kg → ≈14.4). *Status (10 November 2026): `projectLoad` uses the exponential update x + (load − x) · (1 − e^(−1/τ)), which reproduces intervals.icu's `ctl`/`atl` to within 1e-5; TrainingPeaks' 1/τ step was up to 0.5 off for ATL.*
- [ ] **5.2 `v_form_daily` (materialised).** All metrics in KB §9 table: CTL/ATL/TSB, ramp rate, ln rMSSD 7-day mean, 60-day baseline mean/SD, 7-day CV, readings count, resting HR deviation, wellness composite, sleep. Refreshed by `refresh-derived`. AC: pgTAP compares with hand-calculated fixtures. *Readiness markers are all optional per rider (KB §9, 23 November 2026): count only markers with at least 3 readings in 7 days.*
- [x] **5.3 `v_power_profile`.** Best 5/30/60/300/1200/3600 s in W and W/kg (weight nearest the date: lab → anthropometrics → wellness) for 42 d, 84 d, season; 14-day best ÷ 84-day best; confidence per KB §6 (≥3 days at ≥95% of best). *Status (10 November 2026): built on a new `activity_power_curves` table (one curve per ride, synced nightly and by the backfill); W/kg takes the nearest weight from any source, lab → anthropometrics → wellness on equally near days (agreed with Kosta). Existing riders need one backfill from the season start after deploy.*
- [ ] **5.4 `v_efficiency_trends`.** EF on Z2 rides (>60 min, >70% in Z1–2), 7-ride rolling; decoupling on rides over 2 h.
- [ ] **5.5 `v_consistency`.** Weekly planned vs completed load from `planned_events` and activities; 12-week compliance %; indoor/outdoor ratio; intensity distribution from zone views.
- [x] **5.6 `compute-durability` Edge Function.** For new rides over 2 h: fetch power streams, compute cumulative kJ/kg, store best 1/5/20 min after 10/20/30 kJ/kg in `durability_efforts`; rider-level 84-day retained % view. AC: unit tests with synthetic streams; nightly run under 60 s. *Status (12 November 2026): `bestPowerAfterWork` in `packages/metrics` with synthetic-stream tests; the function stores efforts in `durability_efforts`, logs one `sync_runs` row (`job = 'compute-durability'`), stops after 25 rides or 45 s and returns a cursor to carry on; `v_durability` gives the 84-day retained % per rider. Checked on the live project: 3 rides of the last four days gave 21 efforts in a few seconds, and each stream's own best 1/5/20 min power was within 0.5% of the stored intervals.icu curve. The ratings job rates durability on the mean retained % (KB §6) and `refresh-derived` runs the durability job first. Rides older than four days need one backfill (runbook section 10).*
- [ ] **5.7 `refresh-derived` Edge Function.** Refresh materialised views, then trigger Phase 7 jobs in order (ratings → type → CA → PA → forecasts). AC: one `sync_runs`-style log row per run. *Status (12 November 2026): the slim version for the MVP is built. It runs the ratings, then rider type and CA, in order and in one process, stops at the first failure, writes one `sync_runs` row per run (`job = 'refresh-derived'`) and is scheduled at 03:15 UTC. Since 12 November 2026 it also starts with the durability job (5.6). Since 23 November 2026 the CA step also works out PA (7.4). Still to add before this is ticked: the materialised views (5.2) and forecasts (7.5, 7.6).*

## Phase 6 – Dashboard views

Build views against seeded synthetic data (task 9.2) first, so the UI does not wait for Phase 7. Requirements per view are in KB §12.

- [x] **6.1 Squad table.** TanStack Table; column-group tabs (General, Power, Durability, Physiology, Training, Readiness); heatmap cells by rating or squad percentile; sort; pinned name column; min-data filter; column chooser; saved layouts; CSV export of visible columns. AC: export matches visible columns; renders 12 rows in under 100 ms.
- [x] **6.2 Rider profile.** Header with CA stars and PA band; three attribute panels with 1–20 chips and 28-day arrows; low-confidence chips hatched; terrain position map; power-duration curve (season/84 d/42 d) with benchmark overlay; durability funnel; lab timeline; notes. AC: Playwright snapshot of a synthetic rider.
- [x] **6.3 Compare.** Two rider pickers; ECharts radar (A, B, squad mean, squad best, optional pro mean); difference table; durability bubbles; selection in URL. AC: a copied URL reopens the same comparison.
- [x] **6.4 Filter builder.** AND conditions from the metric registry; chips; saved filters; shared by table and scatter.
- [x] **6.5 Scatter explorer.** X/Y from the registry; min/max sliders; squad-mean quadrant lines (`markLine`); size = CTL, colour = rider type; tooltip; click opens profile.
- [x] **6.6 Form board.** Rider cards with TSB, readiness light and reasons, ln rMSSD band chart, eFTP sparkline, next race with projected TSB; grey state when fewer than 3 HRV readings in 7 days.
- [x] **6.7 Tests.** zod forms for `lab_tests` and `anthropometrics` with range messages in British English; per-rider timeline; slope chart; delta table against coach-set typical error; VO2max × VLamax quadrant; "modelled" badge for field tests.
- [x] **6.8 Settings.** Rider profiles; benchmark set selector and squad-relative toggle; CA weight editor (rows must sum to 100); PA priors editor (coach only, writes history); typical error per lab metric; consent management (medical only); sync health.
- [x] **6.9 Roster 2027** (requested by Kosta, 19 November 2026). `roster_entries` + `v_roster`: the signed riders with tier, base, reported 20/5/1 min power and W/kg, data quality, race and team scores, scouting notes and call notes; kg for coach and medical, call notes for the coach only; email and phone not stored. Rider rows are entered on the live database, never in the repo (public). "Roster 2027" view rates the reported W/kg on the active benchmark set. AC: pgTAP covers every role; the view renders the roster for coach and hides kg and call notes for viewers.
- [x] **6.10 Power tests** (requested by Kosta, 23 November 2026). `power_tests` + `v_power_tests`: classic 20-min FTP test (FTP = 95% of 20-min power, prior `ftp.factor_20min`) and Critical Power from 2–4 maximal efforts of 2–20 min (2-parameter work–time model: CP, W′, R²), entered manually on the Tests page; timeline with change since the last test on the Tests page and the rider profile; typical error for FTP and CP in Settings. Show and track only, no effect on ratings or CA (KB §10). AC: pgTAP for checks, RLS and the kg-free view; metrics at 100% branch coverage. *Status (23 November 2026): done; the synthetic seed has two FTP tests and one CP test per rider.*

## Phase 7 – Models

All model code lives in `packages/metrics` and runs inside Edge Functions triggered by `refresh-derived`. No Banister model in v1.

- [x] **7.1 Ratings job (`compute-ratings`).** Per rider and attribute: rating with the active benchmark set (KB §6) and squad-relative mode, plus confidence; write `rider_ratings`. AC: worked examples from KB §6 reproduce. *Status (11 November 2026): rates the six power attributes (84-day best W/kg, with absolute 20/60-min watts rated within the squad) and VO2max (latest lab test). Durability waits for 5.6 and the open item below. Run by hand until 5.7 schedules it (runbook section 9). To confirm with Kosta: VO2max always counts as high confidence; the latest lab test is used whatever its age; a rider without a profile counts as squad; a power best without a body weight is not rated.*
- [x] **7.2 Rider type.** Shape-vector prototypes, bonuses, softmax τ = 4, manual override (KB §7). AC: synthetic sprinter, climber and rouleur fixtures classify correctly; override wins. *Status (12 November 2026): `riderTypeProbs` and `primaryRiderType` in `packages/metrics`, with prototypes, bonuses and τ passed in from `model_priors`. The override replaces the primary type only; `type_probs` stay as computed. The Rouleur/TT bonus uses the squad percentile of KB §6. Stored with CA by 7.3, as `rider_ca_pa` needs both. To decide in 7.3: what a rider without all six power ratings gets, as the shape vector needs all six.*
- [x] **7.3 CA.** Type-blended weights × confidence, renormalised over available attributes (KB §7); write `rider_ca_pa`. AC: a rider with no lab test still gets CA; weights sum check. *Status (12 November 2026): `currentAbility` in `packages/metrics`; the `compute-ca` Edge Function types and rates every rider with ratings for the day and writes `rider_ca_pa` (PA columns stay empty until 7.4). Decisions recorded in KB §7: an override takes its type's weights at 100%; no type or CA until all six power ratings exist. Durability drops out until 5.6. Run by hand after `compute-ratings` until 5.7 schedules both (runbook section 9).*
- [x] **7.4 PA Monte Carlo.** 1,000 draws, deterministic seed = hash(athlete\_id, as\_of), priors read from `model_priors` (KB §8); outputs P10/P50/P90 and `ca_12m_p50`. AC property tests: PA ≥ CA; band widens as training age falls; rider older than peak + 2 gets PA ≈ CA; same seed → same output. *Status (23 November 2026): `potentialAbility` in `packages/metrics` (seeded mulberry32, FNV-1a seed of athlete and day); `compute-ca` runs it right after CA, so CA and PA land in the same `rider_ca_pa` row (`model_version` v2). A rider needs a date of birth and a training age; without them the PA columns stay empty (`ca.without_pa_inputs`). The property tests pass, but "band widens as training age falls" holds only while the caps on total gain do not bind (see the open question below). To confirm with Kosta: peak age = type-weighted mean of the type peaks (the override type's peak when set); years run to the peak with a part-year counted pro rata, age and training age taken at the start of each year; the −0.75% decline replaces the gain once the taper is 0 and the rider is 31 or older, and applies to every attribute equally; modifiers use today's ratings and training age, are added to the draw's CA (capped at 20) and are left out of `ca_12m_p50`, so a decline is not masked; durability fresh power grows as 5 and 20 min; projected absolute 20/60-min watts are re-ranked against the other squad riders' current watts.*
- [ ] **7.5 Load projection.** CTL/ATL from `planned_events` over 56 days, scenarios × 0.8 / 1.0 / 1.2; write `forecasts` (`metric = 'tsb'`). AC: matches a hand-calculated 14-day fixture.
- [ ] **7.6 Capacity forecast.** Robust local-linear trend (or Kalman local-level) on weekly eFTP and 5/20-min W/kg; 8-week forecast with 80% interval; plateau flag. AC: synthetic rising, flat and noisy series behave as expected.
- [ ] **7.7 Model audit page.** Past PA and forecasts vs realised values: MAE and 80%-interval coverage per metric; staff only.
- [ ] **7.8 Season recalibration script.** Shrinkage update of g0 (KB §8), run manually by the coach; writes `model_priors` history. AC: dry-run mode prints the proposed change without writing.

## Phase 8 – Privacy and health

Riders are employees; the legal basis rules are in KB §11. The agent drafts documents and builds controls; Kosta's lawyer signs off before launch.

- [ ] **8.1 Consent flow.** Staff-run form to record and withdraw `cycle_data` and `medical_markers` consent, with policy version and a "no disadvantage" statement; withdrawal job deletes related rows within 24 h and logs it. AC: e2e test grants, uses and withdraws a consent.
- [ ] **8.2 Energy availability watch.** Flag logic from KB §11 (≥2 criteria in 28 days), visible only to `coach` and `medical`; "conversation logged" action; nothing on squad screens. AC: fixtures trigger and do not trigger the flag correctly.
- [ ] **8.3 Cycle overlay.** Phase overlay only on that rider's own form chart, only for `medical`, only with active consent; excluded from tables, scatter, compare and exports. AC: pgTAP + Playwright checks.
- [ ] **8.4 Retention job.** Delete or anonymise personal data 12 months after `contract_end` \[prior, configurable\]; keep anonymised aggregates. AC: dry-run lists affected rows.
- [ ] **8.5 Rider data export.** Staff-triggered JSON/CSV export of one rider's data (Art. 15/20). AC: export contains every table with her `athlete_id`.
- [ ] **8.6 Documents.** Draft `docs/privacy.md` (data inventory, basis per table, retention, records of processing), `docs/dpia.md` (DPIA draft) and an Art. 13 notice draft for riders. Mark all three "for legal review".

## Phase 9 – Quality and performance

- [x] **9.1 Synthetic seed data.** `supabase/seed.sql` with 12 fictional riders aged 18–32, FTP around 4.1 W/kg, mixed types, 6 months of activities, wellness and two INSCYD tests each. AC: every view renders meaningfully on seed data alone. *Do this early, before Phase 6.* *Status (23 November 2026): 12 fictional riders (FTP mean 4.0 W/kg, CTL 67–86), generated deterministically in SQL relative to the reset day: rides with power curves, power-curve windows, training-load wellness (no health fields, as on live), durability efforts, two INSCYD tests, anthropometrics, planned 2027 races and workouts, Roster 2027 rows, a sync log and two local logins. `pnpm seed:derive` runs the real ratings and CA/PA jobs over it (runbook section 13); the model types them as 2 sprinters, 4 puncheurs, 1 climber, 1 Rouleur/TT and 4 all-rounders, CA 9.5–14.7. Squad, Form, Compare, Scatter, Tests, Roster, Live Data and the rider profile render on it without errors. Still empty, as the views do not read them yet (4.3, 5.x): the durability funnel and chart (data seeded, not read), eFTP, readiness and compliance. pgTAP tests now clear the seeded tables in their own transaction, so CI runs them with the seed loaded.*

## Phase 10 – Deployment (GitHub Pages + Supabase)

- [x] **10.1 Pages workflow.** GitHub Action on push to `main`: install → build `apps/web` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from repo secrets and the correct `base` → `actions/upload-pages-artifact` → `actions/deploy-pages`. Never the service role key. AC: the site loads at the Pages URL and login works. *Status (19 November 2026): `.github/workflows/pages.yml` deploys to `https://app.prolog-cycling.com/` (custom domain, so 10.2 is folded in, agreed with Kosta); one-time setup in runbook §1 "Dashboard hosting".* *Done (20 November 2026): the site loads at the custom domain and staff sign in.*
- [x] **10.2 Custom domain (optional).** `CNAME` for e.g. `dashboard.prolog-cycling.com`, Vite `base` = `/`, HTTPS enforced; add the domain to Supabase Auth redirect URLs. Ask Kosta before doing this. *Kosta chose `app.prolog-cycling.com` (19 November 2026); built with 10.1.* *Done (20 November 2026): `app.prolog-cycling.com`, HTTPS enforced, certificate renewed by GitHub.*
- [ ] **10.3 Supabase deploy workflow.** On `main`: `supabase db push` and `supabase functions deploy`, gated by a manual approval environment. AC: a migration only reaches production after approval.
- [ ] **10.4 Runbook.** `docs/runbook.md`: rotate the intervals.icu key; re-run backfill; recover a failed cron; add a rider (free intervals.icu account → connect Garmin/Wahoo directly, not Strava → add the coach → create `rider_profiles` row → backfill); HRV measurement instructions for riders (KB §10).
- [ ] **10.5 Go-live checklist** (final stage, agreed with Kosta on 2 November 2026). The Supabase project has been paused (free tier, 7 days inactive) since late October 2026, so every step that touches the live project waits until here:
  1. Restore the project in the Supabase dashboard; decide on the Pro plan so it never pauses with the nightly sync running.
  2. Push the pending migrations (from `20261102141756_app_settings` onwards) and check `supabase migration list --linked`.
  3. Deploy `sync-nightly`, `backfill`, `refresh-derived`, `compute-ratings` and `compute-ca` (via 10.3 or by hand, Kosta to decide).
  4. 3.6: schedule the cron jobs, then check the 3.1 AC (no plaintext secret in `cron.job`) and the 3.6 AC (`cron.job_run_details` success the next morning).
  5. Run the backfill for the squad (`supabase/functions/scripts/backfill.ts`).
  6. Finish 3.3: re-run `check-endpoints.ts` once a rider syncs a device directly.
  7. Finish 3.8: once riders log mood, motivation, soreness, fatigue, stress and injury, check each scale's direction against their comments or the intervals.icu UI labels, as was done for `sleepQuality`.
  8. Finish 4.1 on the live project: set Site URL to `https://flaymond100.github.io/prolog-moneyball/` and the redirect URLs from `supabase/config.toml` (dashboard or `supabase config push`); create each staff member's auth user (sign-ups are off for magic links, `shouldCreateUser: false`) and their `staff` row with the right role — ask Kosta first, it is a data edit.

## Phase 11 – Recruitment-ready hooks (no UI)

- [ ] **11.1 Schema check.** Confirm `cohort = 'prospect'` and `data_source = 'manual_upload'` work end to end: a prospect with only a `power_curves` row and a `rider_profiles` row gets ratings, type and CA without any activities. AC: one pgTAP + one unit test.
- [ ] **11.2 Scoring on plain arrays.** All scoring functions take `secs[]`, `watts[]`, mass and profile fields, not DB rows, so applicant uploads can reuse them. AC: scoring a hand-built array matches scoring the same data from the DB.
- [ ] **11.3 Prospect isolation.** RLS and default filters keep `prospect` rows out of squad views and averages; consent scope `recruitment_assessment` exists. AC: squad mean unchanged after inserting a prospect.

## Phase 12 – Metrics v2 (metrics review, 30 November 2026)

Build guide: `docs/metrics-v2-agent-guide.md`. Stacked branches: each task branches from the previous one, and its PR targets that branch.

- [x] **12.0 Knowledge base and TODO.** KB §6–8, §10 and §13 updated with the metrics v2 rules and priors; this phase added; open items updated. AC: docs only; every value in the guide's section 2 appears in the KB with its status. *Status (30 November 2026): done; the Rouleur benchmark and PA caps open items are answered and eight new open items added.*
- [x] **12.1 60-day CP/FTP estimate (metrics).** `envelopeLine`, `modelledPower`, `ftpFromModel` and `estimateCp60` in `packages/metrics` (KB §10). AC: guide Appendix B fixtures 1–5; 100% branch coverage. *Status (30 November 2026): `packages/metrics/src/cp-model.ts`; fixtures 1–5 pass at 100% branch coverage. Choices: the window is the as-of day and the 59 days before it; fallback and stale estimates are low confidence and keep the previous estimate's efforts; "no body mass" is listed as a reason without failing the gates; `none` has no confidence.*
- [x] **12.2 Estimates table and nightly step.** `rider_cp_estimates`, `v_cp_estimates` (W/kg, no kg), `ride_power_points`, activity columns for intervals.icu's rolling CP and W′bal depletion, `cp60.*` and `curve.*` priors; `refresh-derived` runs durability → cp60 → ratings → CA/PA. AC: pgTAP for RLS, grants and the view; every seeded rider gets a row after `pnpm db:seed`. *Status (30 November 2026): migration `cp60_estimates`; `_shared/cp60.ts` and `supabase-cp60-store.ts`; `refresh-derived` and `seed:derive` run the step. After `pnpm db:seed` all 12 seeded riders have a row: 2 `ok`, the rest `fallback` or `none` with reasons (the synthetic curves often put both touching points on one ride). The view takes body mass on or before the day (`body_mass_as_of`), as `v_power_tests` does; it also exposes W′ in J/kg.*
- [x] **12.3 Threshold card.** Rider profile and Tests page show CP, W′, FTP, confidence, status, the efforts used, eFTP and intervals.icu's rolling CP; registry metrics; Copy FTP; Metrics Guide. AC: component tests per status; Playwright smoke. *Status (30 November 2026): `ThresholdCard` on the rider profile (beside Training and Readiness) and the Tests page; the latest `v_cp_estimates` row within 14 days per rider comes with the squad query; registry metrics `cp60_cp_wkg`, `cp60_ftp_wkg`, `cp60_ftp_w`, `cp60_w_prime_kj`; Copy FTP copies whole watts (no write-back); Metrics Guide section "60-Day Threshold Estimate".*
- [x] **12.4 Untested durations.** OmPD expectile fit and `untestedDurations`; an untested duration is rated on the curve value at low confidence with a "Modelled" badge (KB §6). AC: fixtures 6–7; type and CA still computed where they were. *Status (30 November 2026): `curve-model.ts` (fixtures 6–7, 100% branches); `compute-ratings` fits each rider's 84-day envelope, writes `modelled` and `curve_value`, and the fitted Pmax into `rider_cp_estimates`; Modelled badge on the rating chip. On the seed every rider gets a curve, 11 durations come out modelled (mostly 30 s, as the synthetic curves are not OmPD-shaped) and all 12 riders keep type and CA. `ride_power_points` is read page by page: the API caps a response at 1,000 rows.*
- [x] **12.5 Flat-ground index.** Flat-equivalent W/kg for Rouleur/TT's 20/60-min CA and PA shares and the Rouleur/TT bonus; `ca_weights.flat_index`; squad watts stay in the W view only (KB §6–7). AC: fixtures 8 and 11. *Status (30 November 2026): `flatEquivalentWkg` (fixture 8); `rider_ratings.flat_wkg`/`flat_rating` from the rated W/kg and the body mass of the best effort; `ca_weights.flat_index` (and `seed_model_reference()` recreated for the rename); CA uses `flat_rating`, the Rouleur/TT bonus ranks flat 20-min W/kg; PA rates projected W/kg × the rider's own flat factor (flat_wkg ÷ rated W/kg), so it no longer reads other riders; fixture 11 passes. `watts` and `watts_squad_rating` stay for the W view.*
- [x] **12.6 No body-mass bonus.** Climber mass bonus and its priors removed; rider type reads no body mass (KB §7). AC: tests; a grep finds no mass input in typing. *Status (30 November 2026): priors deleted (and dropped from `seed_model_reference()`); `climberBonus` and `bodyMassKg` gone from `packages/metrics`; `compute-ca` no longer reads body mass at all (`CaStore.bodyMass` removed). `grep -rn "bodyMass\|massMaxKg" packages/metrics/src/rider-type.ts supabase/functions/_shared/ca.ts` finds nothing.*
- [x] **12.7 Capacity and current lenses.** `capacity_*` in `power_profile` and `rider_ratings`; PA and CA in 12 months use capacity, CA uses current (KB §6, §8). AC: fixture 9 in SQL and TypeScript. *Status (30 November 2026): `capacityValue` (fixture 9) and the same rule in `power_profile` (pgTAP runs fixture 9 through it); `rider_ratings.capacity_value` is never below the current rated value, so an untested duration's curve value carries into capacity; PA grows capacity values, the CA floor stays today's CA; `model_version` v3; "cap." beside current on the rider profile.*
- [x] **12.8 Drawn PA cap.** Cap × e^(0.4·z) per draw; `model_version` v3 (KB §8). AC: "band widens as training age falls" holds; same seed, same output. *Status (30 November 2026): z₃ per draw from the same seeded stream; every cap, durability post-fatigue included, × e^(0.4·z₃); "band widens as training age falls" now holds for the youngest riders too; same seed, same output. Not met: the guide's extra check that fewer than half of an 18-year-old's draws (training age 0) end on their cap. With s = 0.4 it is 83 % for 5 min (89 % with the fixed cap); needs Kosta's call on the spread or the median caps.*
- [ ] **12.9 28-day arrow threshold.** Arrow only for a rounded change of 2 points or more (KB §6). AC: fixture 10.
- [ ] **12.10 Real-data check.** `cp60-check.ts` reads exported CSVs from outside the repo and prints estimates against intervals.icu's rolling CP and the lab AT; runbook section. AC: refuses repo paths; writes nothing.

## Open items for Kosta

These do not block Phases 0–7; the agent should ask about each one when it reaches the task named.

| Item | Needed by | Question |
| --- | --- | --- |
| GitHub plan | 0.1 | GitHub Pro for Pages on a private repo, or a public repo? **Answered:** public repo (no GitHub Pro). |
| Custom domain | 10.2 | Use e.g. `dashboard.prolog-cycling.com`? |
| Supabase region | 2.1 | Is the existing project in an EU region? If not, migrate before real rider data arrives. **Answered:** `eu-central-1` (Frankfurt), Postgres 17 (19 October 2026). |
| Rider data | 2.4 | Date of birth, training age, background and HRV method for all 12 riders |
| HRV method | 2.4 | Which app and chest strap will the squad standardise on? **Partly answered:** HRV, resting HR and sleep are optional per rider; readiness uses the markers each rider tracks (23 November 2026). The method for those who measure HRV is still open; a phone-camera app (e.g. HRV4Training) needs no strap. |
| Medical role | 2.3, 8.x | Who holds the `medical` role (team doctor, physio, nobody yet)? **Answered:** nobody yet; the role exists and KB rules apply, so medical-only data stays hidden until someone is assigned (19 October 2026). |
| Retention | 8.4 | Is 12 months after contract end the right period? |
| Rouleur benchmark | 7.1 | Watt-based benchmark for absolute 20/60-min power, or keep squad-relative? **Answered:** flat-equivalent W/kg, W/kg × (m / 60 kg)^0.68, rated with the W/kg benchmark points, for CA and PA; squad watts stay in the W view only (30 November 2026). |
| Legal review | 8.6, before launch | German employment / data protection lawyer to review privacy docs and the DPIA |
| Season start | 3.4, 5.3 | What is the "season" power-curve window? **Answered:** from 1 October 2026 for the 2027 season, kept as a coach setting (2 November 2026). |
| Race events | 3.4, 6.6 | Sync `RACE_A/B/C` events as well as workouts, for the Form board's next race? **Answered:** yes (2 November 2026). |
| Coached athletes | 3.3 | Who are the two athletes coached in intervals.icu? **Answered:** test data for now (2 November 2026). |
| Supabase plan | 10.5 | Pro, or stay on the free tier? **Answered:** free tier; the nightly sync plus a weekly dashboard login keep it active (2 November 2026). |
| Health data before legal review | 10.5, 8.6 | Collect HRV, resting HR and sleep from go-live, or wait for the lawyer? **Answered:** wait; collect workouts and training load only until sign-off (`wellness_scope`, 2 November 2026). |
| Weight for W/kg | 5.3 | Fall back to intervals.icu's W/kg when a rider has no weight? **Answered:** not needed, riders will provide weight (2 November 2026). |
| Durability rating | 7.1, 7.3 | KB §6 has four retained-% values (5 and 20 min after 20 and 30 kJ/kg) but CA has one durability attribute: how do they combine, and is "fresh" power the 84-day best? **Answered:** the mean of the values the rider has; fresh power is the 84-day best for the same duration (12 November 2026). |
| PA caps and band width | 7.4 | KB §8 caps the total gain (+20% for 5–60 min, etc.). For a young rider with a low training age and years to the peak, most draws hit the caps, so the band narrows again (age 22, training age 0: P50 13.7 with P10–P90 only 0.5 wide, against 2.4 at training age 3). Keep that, or cap per draw differently (e.g. a softer cap or a cap per year) so the band reflects the real uncertainty? **Answered:** the cap is drawn per simulation, cap × e^(0.4·z) (30 November 2026). |
| Durability measure | 7.1, 7.3 | Retained % from training rides measures what a rider did late in a ride, not what she could do, so it understates durability when rides end easy. Until Kosta decides a better measure and display (e.g. a durability test protocol on the Tests page, counting only races or near-maximal late efforts), durability counts as low confidence, at 50% in CA (23 November 2026). Also open: process riders' older long rides for durability (the nightly job looks back 5 days only). |
| Planned workouts | 5.5, 7.5 | Do planned workouts and races reach the intervals.icu calendar from TrainingPeaks? |
| Benchmark set rebuild | Phase 12 | All six female-pro means, SDs and percentiles from Mateo-March et al. 2022 (full table), to replace the Coggan anchors for 5 and 20 min. |
| Durability measure (v2) | Phase 12 | A decision on the slope measure, the maximal-effort rule and a quarterly durability test. |
| Training-age rule | Phase 12 | How do years in other endurance sports count? |
| FTP write-back | 12.3 | Push the 60-day FTP to intervals.icu automatically, after approval, or never? |
| Race and test tagging | 12.2 | How do riders mark races and tests in intervals.icu? |
| Reference mass | 12.5 | Confirm 60 kg for the flat-ground index, or use the benchmark population's mean body mass. |
| Load projection with A-race bands | 7.5 | TODO 7.5 plus the target bands from the metrics review. |
| Readiness amber rule | 9, 8.6 | HRV-primary rule; wellness stays training-load only until the privacy sign-off. |


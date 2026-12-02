# Metrics v2: Build Guide for the Coding Agent

> **Completed.** Tasks 12.0–12.10 are merged (TODO Phase 12). This guide is kept as a record of the run. `docs/metrics.md`, which it refers to, has since been split into [`docs/metrics/`](metrics/README.md); the section numbers below point to the old single file.

Prepared on 30 November 2026 from the metrics review. It turns the review's changes into tasks that an agent in VS Code (Claude Code, GitHub Copilot agent mode or similar) can run from start to finish without stopping for questions.

**Kosta: check section 2 before you start the run.** Every default there flows into the knowledge base in task 12.0. Change a value in this file first if you disagree with it.

## 0. Kick-Off Prompt

Open the repo root in VS Code and paste this into the agent:

```text
Read CLAUDE.md, docs/knowledge-base.md, docs/metrics.md and docs/metrics-v2-agent-guide.md.
Run the preflight in section 3, then tasks 12.0 to 12.10 in order, without pausing for
confirmation. Follow the rules in section 1 and the routine in section 4 for every task.
Each task gets its own stacked branch and PR. Never merge, never touch the remote
database, never commit rider data. When every task is done, print the report in section 6.
```

## 1. Rules for This Run

1. **Sources of truth.** The knowledge base (KB) wins over code. Task 12.0 writes every rule change into the KB first; later tasks implement what the KB then says. Where this guide and `CLAUDE.md` disagree, `CLAUDE.md` wins.
2. **No pausing.** Kosta has approved the run. Do not ask for confirmation between tasks. The only reasons to stop a task are in rule 7.
3. **Stacked branches.** Each task branches from the previous task's branch, and its PR targets that branch (12.0 targets `main`). Never merge, never push to `main`, never force-push.
4. **Remote database.** Never run anything against the live Supabase project: no `supabase link`, `supabase db push`, `supabase functions deploy` or remote SQL. Apply migrations to the local stack only.
5. **Public repo.** Never commit rider data, exports, `.env*` files or keys. Never stage `.claude/` (it holds local settings and worktrees). The real-data check (12.10) reads files from outside the repo.
6. **Priors and formulas.** Every number in section 2 goes into `model_priors` (or `benchmark_points` / `ca_weights`), never into code. Formulas live only in `packages/metrics`, as pure functions with 100% branch coverage.
7. **When a task cannot finish.** If a check still fails after three honest attempts, or a value you need is not in this guide, commit what works, open the PR as a **draft** with a "Blocked" section that says exactly what is missing, and continue with the next task. Later tasks stack on top anyway and mention the dependency in their PR.
8. **House style.** British spelling; Title Case for headings, buttons and labels; sentence case for body text; dates as 30 November 2026. Commits follow the repo: `feat(metrics): …`, `feat(db): …`, `feat(web): …`, `feat: …`, `docs: …`. Branches follow the repo: `docs/<slug>` and `feat/<task>-<slug>`.

## 2. Decisions and Defaults

"Agreed" = decided by Kosta on 30 November 2026. "Prior" = a provisional number from the metrics review, stored in a seed table and recalibrated later. "Source" = from a cited study.

| Item                                  | Value                                                                                                                     | Status                            | Lives in                                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| FTP for zones and load                | 0.95 × modelled 20-min power: FTP = 0.95 × (CP + W′/1200)                                                                 | agreed                            | KB §10; reuses prior `ftp.factor_20min`                                                                   |
| Estimator window                      | 60 days ending on the as-of day                                                                                           | agreed                            | `cp60.window_days` = 60                                                                                   |
| Fit durations                         | 120, 180, 240, 300, 420, 600, 720, 900, 1200 s                                                                            | prior                             | `cp60.durations_s`                                                                                        |
| Fit method                            | Envelope line: work = W′ + CP · t lying on or above every point, smallest total gap                                       | prior                             | KB §10                                                                                                    |
| Gate: span                            | one touching point at ≤ 300 s and one at ≥ 600 s                                                                          | prior                             | `cp60.short_max_s` = 300, `cp60.long_min_s` = 600                                                         |
| Gate: distinct activities             | the two touching points come from ≥ 2 different activities                                                                | prior                             | `cp60.min_activities` = 2                                                                                 |
| Gate: plausibility                    | CP 2.0–6.0 W/kg; W′ 80–450 J/kg; skipped without body mass (confidence then capped at medium)                             | prior                             | `cp60.cp_wkg_min` = 2.0, `cp60.cp_wkg_max` = 6.0, `cp60.wprime_jkg_min` = 80, `cp60.wprime_jkg_max` = 450 |
| Jump guard                            | CP change > 8% against an estimate ≤ 14 days old → status `needs_review`                                                  | prior                             | `cp60.jump_review_pct` = 8, `cp60.jump_review_days` = 14                                                  |
| Fallback                              | last valid CP × (1 − 0.005) per full week, W′ carried, FTP recomputed; stale after 6 weeks                                | prior                             | `cp60.fallback_decay_pct_per_week` = 0.5, `cp60.stale_after_weeks` = 6                                    |
| Maximal-effort tag                    | race, power test in the window, or intervals.icu `icu_max_wbal_depletion` ≥ 0.9 × `icu_rolling_w_prime`                   | prior                             | `cp60.maximal_wbal_fraction` = 0.9                                                                        |
| Confidence                            | high: gates pass and a maximal-tagged activity is in the window; medium: gates pass; low: gates fail                      | prior                             | KB §10                                                                                                    |
| Curve model                           | OmPD, TCPmax 1,800 s                                                                                                      | source (Puchowicz et al. 2020)    | `curve.tcp_max_s` = 1800                                                                                  |
| Curve fit                             | expectile, τ 0.9                                                                                                          | prior                             | `curve.expectile_tau` = 0.9                                                                               |
| Curve grid                            | 1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600, 720, 900, 1200, 1800, 2400, 3600 s                     | prior                             | `curve.grid_s`                                                                                            |
| Untested duration                     | 84-day best < 92% of the fitted curve → rated on the curve value, low confidence, "Modelled" badge                        | prior                             | `curve.untested_ratio` = 0.92                                                                             |
| Rouleur/TT 20 and 60 min in CA and PA | flat-equivalent W/kg = W/kg × (m / m_ref)^(1 − 0.32), rated with the W/kg benchmark points; replaces squad-relative watts | agreed                            | `flat.mass_exponent` = 0.32 (source: Padilla et al. 1999)                                                 |
| Reference mass                        | 60 kg, to confirm                                                                                                         | prior                             | `flat.reference_mass_kg` = 60                                                                             |
| Rouleur/TT type bonus                 | ranks flat-equivalent 20-min W/kg in the squad instead of absolute watts; 60th percentile unchanged                       | prior (follows the agreed change) | existing `type.bonus.rouleur_tt_abs20_percentile_min`                                                     |
| Climber body-mass bonus               | removed                                                                                                                   | agreed                            | delete `type.bonus.climber`, `type.bonus.climber_mass_max`                                                |
| Capacity lens                         | best of the last 365 days, each ride's value × 0.995 per full week beyond 84 days; used for PA and CA in 12 months        | agreed (lens), prior (numbers)    | `capacity.window_days` = 365, `capacity.grace_days` = 84, `capacity.decay_pct_per_week` = 0.5             |
| Current lens                          | 84-day best, as today; used for the ratings shown, rider type and CA                                                      | unchanged                         | —                                                                                                         |
| PA cap                                | per draw: cap × e^(0.4 · z), z standard normal, the same z for every attribute in a draw; median caps unchanged           | agreed (drawn cap), prior (0.4)   | `cap.log_sd` = 0.4; PA `model_version` → `v3`                                                             |
| 28-day arrow                          | shown only when the rounded change is at least 2 points                                                                   | prior                             | `ratings.change_arrow_min` = 2                                                                            |

## 3. Preflight

```bash
node -v                      # 22.6 or newer (scripts use --experimental-strip-types)
pnpm -v
supabase -v                  # 2.121.0, the CI pin
gh auth status               # must be logged in with push rights
docker info >/dev/null && echo "Docker OK"
git status                   # only .claude/ may be untracked
git switch main && git pull --ff-only
pnpm install
supabase start
pnpm db:seed                 # local reset + synthetic seed + derived jobs
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && supabase test db
```

If the baseline is not green, stop and report. Do not start 12.0 on a red `main`.

## 4. Routine for Every Task

```bash
git switch <previous-branch>                 # main for 12.0
git switch -c <branch>
# implement the task
supabase migration new <name>                # only when the task needs a migration
supabase db reset --local && pnpm gen:types  # after any migration
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && supabase test db
pnpm seed:derive                             # when a job changed: it must run clean
git add -A ':!.claude'
git commit -m "<type>(<scope>): <summary> (12.n)"
git push -u origin HEAD
gh pr create --base <previous-branch> --title "<commit summary>" --body-file /tmp/pr-12.n.md
```

In the same PR, always:

- update `docs/metrics.md` where a formula changes (it documents formulas as implemented);
- update the Metrics Guide text in `apps/web/src/data/guide.ts` where it describes the changed rule;
- tick the task in `docs/TODO.md` with a short _Status_ note, like the existing tasks.

PR body:

```markdown
## What

- 2–4 bullets

## Why

Metrics review, 30 November 2026: one line.

## Knowledge Base

KB §n as updated in 12.0 (or the sections this PR changes).

## Checks

- [x] typecheck, lint, format, unit tests, pgTAP
- [x] 100% branch coverage in packages/metrics
- [x] `pnpm seed:derive` runs clean (if a job changed)

## Stacked On

#<previous PR number>
```

## 5. Tasks

### 12.0 Knowledge Base, TODO and Open Items

Branch `docs/12.0-metrics-v2`, base `main`. Docs only.

1. Commit this guide as `docs/metrics-v2-agent-guide.md` (it is already in the working tree).
2. Apply the KB text in Appendix C, section by section, in the KB's existing style (tables, `[prior]` tags, "agreed with Kosta, 30 November 2026" notes).
3. Add Phase 12 from Appendix D to `docs/TODO.md`, just before "Open items for Kosta".
4. In "Open items for Kosta", mark **Rouleur benchmark** and **PA caps and band width** as answered and add the new rows (Appendix D).
5. Add the new references to KB §13 (Appendix C).

AC: docs only; `pnpm format:check` passes; every value in section 2 appears in the KB with its status.

Commit: `docs: metrics v2 rules in the knowledge base and Phase 12 tasks (12.0)`.

### 12.1 60-Day CP/FTP Estimate in `packages/metrics`

Branch `feat/12.1-cp60-metrics`, base `docs/12.0-metrics-v2`.

New `packages/metrics/src/cp-model.ts` with `cp-model.test.ts`, exported from `index.ts`:

1. `envelopeLine(points: readonly WorkPoint[]): EnvelopeFit | null`
   - `WorkPoint = { durationS: number; watts: number; activityId: string }`; work = watts × durationS.
   - Try every pair of points with different durations. Keep lines with CP > 0 and W′ > 0 that lie on or above every point (tolerance 1e-6 J). Return the one with the smallest total gap Σ(W′ + CP · t − work) as `{ cp, wPrime, touching: [WorkPoint, WorkPoint], totalGap }`.
   - Ties: prefer the wider duration span, then the earlier pair in input order, so the result is deterministic.
   - Null with fewer than two distinct durations or no feasible line.
2. `modelledPower(cp, wPrime, durationS)` = CP + W′/t (two-parameter model, valid 120–1200 s).
3. `ftpFromModel(cp, wPrime, factor, durationS)` = factor × `modelledPower(cp, wPrime, durationS)`; the job calls it with `ftp.factor_20min` and 1200.
4. `estimateCp60(input: Cp60Input, priors: Cp60Priors): Cp60Estimate`
   - Input: `asOf` (ISO date); `efforts`: per-activity best power at each fit duration in the window, `{ activityId, date, durationS, watts, maximal }`; `bodyMassKg: number | null`; `previous: Cp60Estimate | null`, the last stored estimate with status `ok` or `needs_review`.
   - Steps: keep the best effort per duration → `envelopeLine` → gates (section 2) → status and confidence → FTP.
   - Output: `{ status: 'ok' | 'needs_review' | 'fallback' | 'stale' | 'none', confidence: 'high' | 'medium' | 'low' | null, cp, wPrime, ftp, efforts, reasons }`. `efforts` are the touching points with their dates; `reasons` lists failed gates in plain words for the UI ("efforts too close in duration", "both efforts from one ride", "CP outside 2.0–6.0 W/kg", "no body mass").
   - Fallback: no passing fit but a previous estimate → CP decayed as in section 2, W′ carried, FTP recomputed; status `fallback` up to 6 full weeks, then `stale`. No previous estimate → `none`.
   - Jump guard: a passing fit whose CP differs from `previous.cp` by more than 8% within 14 days → `needs_review`, values still returned.
5. `Cp60Priors` mirrors the `cp60.*` keys. The function has no defaults of its own.

Tests (100% branches): Appendix B fixtures 1–5, empty input → `none`, ties resolved deterministically.

Docs: `docs/metrics.md` gets a section "60-Day CP and FTP Estimate" with the formulas from Appendix A.

Commit: `feat(metrics): 60-day CP and FTP estimate from training data (12.1)`.

### 12.2 Estimates Table, Ride Points Function and Nightly Step

Branch `feat/12.2-cp60-job`, base `feat/12.1-cp60-metrics`.

Migration (`supabase migration new cp60_estimates`):

1. Extend `model_priors_model_check` with `'cp_model'`, `'curve'` and `'ratings'`, keeping the existing values (drop and re-add, as `20261123120802_power_tests.sql` does).
2. Insert the `cp60.*` and `curve.*` priors from section 2: `on conflict (key) do nothing`, Title Case labels, status `prior` or `source`, citation "Metrics review, 30 November 2026" or the source.
3. `activities`: generated columns `icu_rolling_cp`, `icu_rolling_w_prime` and `icu_max_wbal_depletion` from `raw`, with `grant select (…)` to `anon, authenticated` in the same migration (`CLAUDE.md` column-grant rule).
4. `public.ride_power_points(p_from date, p_to date, p_secs integer[])`, service role only, like `power_profile`. One row per ride and requested duration found in its curve (exact `array_position` match): `athlete_id, activity_id, ride_date, race, trainer, duration_s, watts, maximal_wbal`, where `maximal_wbal` = `icu_max_wbal_depletion >= fraction × icu_rolling_w_prime`, the fraction read from `model_priors`.
5. `public.rider_cp_estimates`: `athlete_id`, `as_of`, `status`, `confidence`, `cp_w`, `w_prime_j`, `ftp_w`, `pmax_w` (nullable, filled in 12.4), `efforts jsonb`, `reasons text[]`, `window_days`, `model_version`, `computed_at`; primary key (`athlete_id`, `as_of`); RLS on; staff read; service role writes; no kg column.
6. Staff view `v_cp_estimates` adding `cp_wkg` and `ftp_wkg` from the body mass on `as_of` (lab → anthropometrics → wellness, nearest day), built like `v_power_tests`: a security-definer staff function behind a `security_barrier` view, no kg column.
7. pgTAP in `supabase/tests/database/`: RLS for every role, the view exposes no kg, `authenticated` cannot execute `ride_power_points`, the priors exist.

Edge Function code:

1. `supabase/functions/_shared/cp60.ts` and `supabase-cp60-store.ts`, following `ratings.ts` and `supabase-ratings-store.ts`. Load priors, squad riders, body mass, previous estimates, `ride_power_points` for the window and power tests in the window. A power test marks its activity `maximal`; a test without `activity_id` adds its efforts as a synthetic activity `test:<id>`. Call `estimateCp60` per rider and upsert today's `rider_cp_estimates` row with `model_version = 'cp60-1'`.
2. `refresh-derived` order becomes durability → **cp60** → ratings → CA/PA, still one `sync_runs` row per run, errors per step as the existing steps report them.
3. `supabase/functions/scripts/derive-seed.ts` runs the new step.
4. Unit tests with fake stores, following the existing `_shared` tests.

AC: after `pnpm db:seed` every seeded rider has a `rider_cp_estimates` row, with status `ok` or a reason; pgTAP green.

Commit: `feat: nightly 60-day CP and FTP estimates (12.2)`.

### 12.3 Threshold Card in the App

Branch `feat/12.3-cp60-web`, base `feat/12.2-cp60-job`.

1. A query hook for `v_cp_estimates` (latest row per rider) in `apps/web/src/data/queries.ts`. Registry metrics `cp60_cp_wkg`, `cp60_ftp_wkg`, `cp60_ftp_w` and `cp60_w_prime_kj`, so the squad table, scatter and filters pick them up.
2. Rider profile and Tests page: a card **Threshold (60-Day Model)** with CP, W′ and FTP (W and W/kg), a confidence chip, the status and its reasons, the two efforts that set the line (date, duration, watts), and for comparison the latest intervals.icu eFTP (`v_eftp_weekly`) and `icu_rolling_cp`.
3. Status `stale` or `none` shows: "Schedule a CP check: 3 + 12 min all-out, or the INSCYD PPD efforts."
4. A **Copy FTP** button. No write-back to intervals.icu: that decision is still open.
5. Metrics Guide: add the estimator.
6. Tests: a component test per status; the Playwright smoke test opens a seeded rider's profile and finds the card.

Commit: `feat(web): 60-day threshold card (12.3)`.

### 12.4 Untested Durations

Branch `feat/12.4-untested-durations`, base `feat/12.3-cp60-web`.

Metrics, new `packages/metrics/src/curve-model.ts` with tests:

1. `ompdPower(t, params: { cp, wPrime, pmax, a }, tcpMaxS)`, Appendix A.
2. `fitOmpd(points: { durationS, watts }[], options: { tau, tcpMaxS }): OmpdFit | null`: expectile fit, deterministic Nelder–Mead over log-parameters, start values and stopping rules in Appendix A. Null with fewer than 5 points.
3. `untestedDurations(best, fit, ratio)`: the durations whose best is below ratio × modelled power.

Tests: Appendix B fixtures 6–7; a fully maximal curve flags nothing; the same input always gives the same output.

Database and job:

1. Migration: `rider_ratings` gets `modelled boolean not null default false` and `curve_value numeric`, with grants. `value` keeps meaning the 84-day best; `curve_value` is the modelled value in the same unit.
2. `compute-ratings`: fetch `ride_power_points` over 84 days at `curve.grid_s`, build each rider's 84-day envelope, run `fitOmpd`, and flag the rated durations (5 s, 30 s, 1 min, 5 min, 20 min, 60 min). A flagged duration is rated on `curve_value` (W/kg with the same body mass), `confidence = 'low'`, `modelled = true`. Write the fitted Pmax into today's `rider_cp_estimates.pmax_w` when the row exists.
3. Web: `RatingChip` gets a **Modelled** badge with the tooltip "No maximal effort at this duration in 84 days; rated on the fitted curve." Update the Metrics Guide.
4. pgTAP for the new columns' grants; unit tests in `_shared`.

AC: on the seed, at least one rider shows a modelled duration (give one seeded rider submaximal sprints if none does); rider type and CA are still computed for every rider that had them.

Commit: `feat: rate untested durations on the fitted curve (12.4)`.

### 12.5 Flat-Ground Index for Rouleur/TT

Branch `feat/12.5-flat-index`, base `feat/12.4-untested-durations`.

1. Metrics: `flatEquivalentWkg(wkg, massKg, exponent, referenceMassKg)` = wkg × (massKg / referenceMassKg)^(1 − exponent). Tests: Appendix B fixture 8.
2. Migration:
   - priors `flat.mass_exponent` = 0.32 (model `ratings`, status `source`, citation "Padilla et al. 1999, Med Sci Sports Exerc 31(6):878–885") and `flat.reference_mass_kg` = 60 (model `ratings`, status `prior`, note "to confirm: the benchmark population's mean body mass");
   - `rider_ratings` gets `flat_wkg numeric` and `flat_rating numeric`, allowed for p20m and p60m only (check constraint like the one on `watts`), with grants;
   - rename `ca_weights.absolute_watts` to `flat_index` and update its comment;
   - relabel `type.bonus.rouleur_tt_abs20_percentile_min` to say flat-equivalent 20-min W/kg.
3. `compute-ratings`: for p20m and p60m, write `flat_wkg` and `flat_rating` using the same benchmark points as W/kg. Keep `watts` and `watts_squad_rating`: the app's W view still uses them.
4. `compute-ca`: Rouleur/TT's 20 and 60-min shares use `flat_rating`; the Rouleur/TT bonus ranks the 20-min `flat_wkg` within the squad.
5. PA (`_shared/pa.ts`, `PaAttribute.absolute`): replace the squad re-ranking with the flat rating of the projected W/kg, body mass held constant. PA no longer depends on other riders.
6. Rename the types in `packages/metrics` (`CaWeight.flatIndex`, `CaRating.flatRating`) and update tests and the Settings CA weight editor.
7. Docs: `docs/metrics.md` sections 5, 9, 10 and 11; the Metrics Guide.

AC: Appendix B fixture 11: removing another rider from the squad does not change the light rider's CA; pgTAP green.

Commit: `feat: flat-ground index replaces squad watts for Rouleur/TT (12.5)`.

### 12.6 Remove the Climber Body-Mass Bonus

Branch `feat/12.6-no-mass-bonus`, base `feat/12.5-flat-index`.

1. Migration: delete priors `type.bonus.climber` and `type.bonus.climber_mass_max` (the history trigger logs it).
2. Metrics: drop `climberBonus` from `RiderTypePriors` and `bodyMassKg` from `RiderTypeInput`; update the tests.
3. `_shared/ca.ts`: stop loading those priors and stop passing body mass to typing; the Settings priors editor no longer shows them.
4. Docs: `docs/metrics.md` section 9; the Metrics Guide.

AC: rider type reads no body mass anywhere (a grep proves it); tests green.

Commit: `feat: drop the Climber body-mass bonus (12.6)`.

### 12.7 Capacity and Current Lenses

Branch `feat/12.7-capacity-lens`, base `feat/12.6-no-mass-bonus`.

1. Migration:
   - priors `capacity.window_days` = 365, `capacity.grace_days` = 84, `capacity.decay_pct_per_week` = 0.5 (model `ratings`, status `prior`);
   - `power_profile(p_as_of)` gains `capacity_w` and `capacity_wkg`: the best over rides in the last 365 days of value × (1 − decay/100)^weeks, weeks = greatest(0, floor((as_of − ride_date − grace) / 7)). Drop and recreate it with `staff_power_profile` and `v_power_profile`, keeping every existing column;
   - `rider_ratings` gets `capacity_value` and `capacity_rating`, with grants.
2. Metrics: `capacityValue(efforts: { daysOld, value }[], priors)`, a pure function with Appendix B fixture 9. A pgTAP test runs the same fixture through `power_profile` so SQL and TypeScript agree.
3. `compute-ratings` writes `capacity_value` and `capacity_rating` for the six power attributes; for durability and VO2max, capacity equals current.
4. PA: `PaAttribute.value` uses capacity values, and so does `ca_12m_p50`; the CA floor stays today's CA. Bump PA `model_version` to `v3` here (12.8 keeps `v3`).
5. Web: the rider profile's power panel shows capacity beside current, tooltip "Best of the last year, discounted by age."; update the Metrics Guide.

AC: fixture 9 passes in TypeScript and SQL; `pnpm seed:derive` runs clean.

Commit: `feat: capacity lens for PA, current lens for CA (12.7)`.

### 12.8 Drawn PA Cap

Branch `feat/12.8-pa-drawn-cap`, base `feat/12.7-capacity-lens`.

1. Migration: prior `cap.log_sd` = 0.4 (model `pa`, status `prior`).
2. `pa.ts`: per draw, after z₁ and z₂, take z₃ from the same seeded stream. Every attribute's cap, including the durability post-fatigue cap, becomes cap × e^(capLogSd · z₃). Add `capLogSd` to `PaPriors`.
3. Keep `model_version` `v3`.
4. Tests: the property "band widens as training age falls" now holds without the cap exception; the same seed gives the same output; for an 18-year-old with training age 0, fewer than half the draws end at their own cap.
5. Docs: `docs/metrics.md` section 11.

Commit: `feat(metrics): draw the PA growth cap per simulation (12.8)`.

### 12.9 28-Day Arrow Threshold

Branch `feat/12.9-arrow-threshold`, base `feat/12.8-pa-drawn-cap`.

1. Migration: prior `ratings.change_arrow_min` = 2 (model `ratings`, status `prior`).
2. Web (`apps/web/src/data/real-ratings.ts` and the chip): show the arrow only when |round(today) − round(28 days ago)| ≥ the prior; keep the exact change in the tooltip.
3. Tests: Appendix B fixture 10.
4. Docs: `docs/metrics.md` section 6; the Metrics Guide.

Commit: `feat(web): show the 28-day arrow only beyond the typical error (12.9)`.

### 12.10 Real-Data Check Script and Runbook

Branch `feat/12.10-cp60-check`, base `feat/12.9-arrow-threshold`.

1. `supabase/functions/scripts/cp60-check.ts`, run with `node --experimental-strip-types`:
   - reads the two CSV files from Appendix E, paths given as `--curves` and `--tests`;
   - refuses any path inside the repo and writes nothing;
   - reads priors from the local database, with the same env handling as `seed:derive`;
   - for each rider and as-of day (today and each test date) builds the 60-day efforts and runs `estimateCp60`;
   - prints one row per rider and as-of day: athlete id, as-of, status, confidence, CP, W′, FTP, `icu_rolling_cp`, `icu_rolling_ftp`, lab AT, CP − AT. No names.
2. Root `package.json` script `cp60:check`.
3. `docs/runbook.md`: a section "60-Day CP Check on Exported Data" with the queries from Appendix E and the command line.
4. If `~/prolog-data/cp60-curves.csv` and `~/prolog-data/cp60-tests.csv` exist on this machine, run the check and paste the summary into the PR body (athlete ids only). Otherwise say the files are missing.

AC: unit tests for the CSV parsing and the path guard; the script runs on a small synthetic CSV fixture kept in the test folder.

Commit: `feat: real-data check for the 60-day estimate (12.10)`.

## 6. Final Checks and Report

On the last branch: `pnpm db:seed`, the full check line from section 4, then `pnpm test:e2e`.

Then print:

1. A table: task, branch, PR URL, status (ready or draft), blocker if any.
2. Every prior added or removed, with its value.
3. Anything skipped, and why.
4. How Kosta runs the real-data check (`pnpm cp60:check --curves … --tests …`).

## 7. Not in This Run (Needs Kosta)

| Item                              | What is needed                                                                                                                          |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Benchmark set rebuild             | All six female-pro means, SDs and percentiles from Mateo-March et al. 2022 (full table), to replace the Coggan anchors for 5 and 20 min |
| Durability measure                | A decision on the slope measure, the maximal-effort rule and a quarterly durability test                                                |
| Training-age rule                 | How years in other endurance sports count                                                                                               |
| FTP write-back                    | Push FTP to intervals.icu automatically, after approval, or never                                                                       |
| Race and test tagging             | How riders mark races and tests in intervals.icu                                                                                        |
| Reference mass                    | Confirm 60 kg, or use the benchmark population's mean body mass                                                                         |
| Load projection with A-race bands | TODO 7.5 plus the target bands from the review                                                                                          |
| Readiness amber rule              | HRV-primary rule; wellness stays training-load only until the privacy sign-off                                                          |

## Appendix A. Formulas

**Envelope line (12.1).** The optimum has two unknowns, so it always passes through two points: test every pair.

```text
minimise    Σ_d ( W′ + CP · t_d − P_d · t_d )
subject to  W′ + CP · t_d ≥ P_d · t_d    for every fit duration d
```

**FTP (12.1).** FTP = f × (CP + W′/1200), f = `ftp.factor_20min` (0.95).

**Fallback (12.1).** CP_now = CP_last × (1 − r/100)^w, w = full weeks since the last valid estimate, r = `cp60.fallback_decay_pct_per_week`. W′ carried; FTP recomputed.

**OmPD (12.4).** Puchowicz, Baker & Clarke 2020, TCPmax = 1,800 s:

```text
P(t) = (W′/t) · (1 − e^(−t·(Pmax − CP)/W′)) + CP                     for t ≤ TCPmax
P(t) = (W′/t) · (1 − e^(−t·(Pmax − CP)/W′)) + CP − A · ln(t/TCPmax)   for t > TCPmax
```

**Expectile fit (12.4).**

- Loss: Σ wᵢ · ((Pᵢ − P̂(tᵢ)) / Pᵢ)², with wᵢ = τ when Pᵢ > P̂(tᵢ), else 1 − τ. Start with wᵢ = 0.5 and reweight 6 times.
- Parameters: x = (ln CP, ln W′, ln(Pmax − CP), ln(1 + A)).
- Start values: CP and W′ from `envelopeLine` on the 120–1200 s points, or CP = 0.9 × the 1,200 s best and W′ = 15,000 J when that fails; Pmax = 1.1 × the best at the shortest duration; A = 0.
- Fit A only when at least one point is longer than TCPmax; otherwise A = 0 and durations above TCPmax are never flagged.
- Nelder–Mead: initial step 0.1 per parameter, at most 2,000 iterations, stop when the relative spread of the simplex losses is below 1e-10. No randomness.

**Untested (12.4).** A rated duration d is untested when best(d) < `curve.untested_ratio` × P̂(d).

**Flat-equivalent W/kg (12.5).** W/kg_flat = W/kg × (m / m_ref)^(1 − e), e = `flat.mass_exponent` (0.32), m_ref = `flat.reference_mass_kg` (60). Ranking W/kg_flat is the same as ranking W · kg^−0.32.

**Capacity (12.7).** capacity(d) = max over rides r in 365 days of v_r(d) × (1 − k/100)^max(0, ⌊(asOf − date_r − g)/7⌋), with k = 0.5 and g = 84.

**Drawn PA cap (12.8).** cap_draw = cap × e^(s · z₃), s = `cap.log_sd` (0.4).

## Appendix B. Test Fixtures

1. **Envelope.** Build points in the test from CP = 240 W and W′ = 15,000 J at 180, 300, 720 and 1200 s (323.33, 290.00, 260.83 and 252.50 W), plus submaximal points at 240 s (90% of the model, 272.25 W) and 600 s (93%, 246.45 W), each from a different activity. Expect CP 240 W and W′ 15,000 J (within 1e-6 relative when built from the formula), and FTP 239.875 W.
2. **Span gate.** Points at 300 and 420 s only → gates fail, reason "efforts too close in duration".
3. **Plausibility.** A fit giving 390 W at 60 kg (6.5 W/kg) → gates fail; W′ of 2,400 J at 60 kg (40 J/kg) → gates fail.
4. **Jump guard.** Previous `ok` estimate CP 230 W, 7 days old; new fit 250 W (+8.7%) → `needs_review`.
5. **Fallback.** Previous `ok` CP 250 W; 3 full weeks later with no passing fit → CP 246.27 W, status `fallback`; 7 weeks later → `stale`.
6. **OmPD.** CP 240 W, W′ 15,000 J, Pmax 900 W, A 15 W: P(1) 885.69, P(5) 832.44, P(15) 723.15, P(30) 606.43, P(60) 472.16, P(120) 364.36, P(300) 290.00, P(600) 265.00, P(1200) 252.50, P(1800) 248.33, P(3600) 233.77 W. Fitting the noiseless grid points recovers every parameter within 1%.
7. **Untested.** The same curve with the 5-s best at 707.58 W (85%) → 5 s flagged at ratio 0.92, nothing else flagged.
8. **Flat-equivalent** (m_ref 60 kg, exponent 0.32). 52 kg at 4.40 W/kg → 3.992; 60 kg at 4.20 → 4.200; 70 kg at 3.80 → 4.220.
9. **Capacity.** A 5.0 W/kg best 210 days old → 18 weeks beyond the grace period → 4.569; with a current 84-day best of 4.6 → capacity 4.6. A 4.9 W/kg best 120 days old → 5 weeks → 4.779.
10. **Arrow.** Rounded change +1 → no arrow; +2 → up arrow; −3 → down arrow.
11. **Squad independence.** Ten riders, masses 52, 56, 58, 60, 62, 63, 64, 66, 68 and 70 kg, with 20-min W/kg 4.40, 4.10, 4.00, 4.10, 4.20, 3.90, 4.00, 4.10, 4.00 and 3.80. Before 12.5 the 52-kg rider's squad-watts rating is 1.0 and, at P(Rouleur/TT) = 0.4, she loses about 2 CA points to it. After 12.5 her CA is identical with or without the 70-kg rider in the squad.

## Appendix C. Text for the Knowledge Base

**§6 Attributes, rating scale and benchmarks: add**

> **Untested durations** (\[prior\], metrics review, 30 November 2026). The ratings job fits an omni-domain power–duration curve (OmPD, Puchowicz et al. 2020; TCPmax 1,800 s, `curve.tcp_max_s`) to each rider's 84-day bests at the `curve.grid_s` durations, as an expectile fit (τ = `curve.expectile_tau`, 0.9). A rated duration whose 84-day best is below `curve.untested_ratio` (92%) of the fitted curve is untested: it is rated on the curve value, at low confidence, with a "Modelled" badge.
>
> **Flat-ground index** (agreed with Kosta, 30 November 2026). Level-ground ability scales with power per kg^0.32 and climbing with W/kg (Padilla et al. 1999). In CA and PA, Rouleur/TT's 20 and 60-min shares use the flat-equivalent W/kg, W/kg × (m / m_ref)^(1 − 0.32), with m_ref = `flat.reference_mass_kg` (60 kg \[prior\], to confirm), rated with the W/kg benchmark points. The squad-relative rating of absolute watts remains only in the app's W view.
>
> **Capacity and current** (agreed with Kosta, 30 November 2026; numbers \[prior\]). Current = the 84-day best: the ratings shown, rider type and CA. Capacity = the best of the last 365 days, each ride's value discounted by 0.5% per full week beyond 84 days (`capacity.*`): PA and CA in 12 months. The norms are record values from 1–6 seasons of files (Mateo-March et al. 2022), so capacity is the closer match for long-term judgements.
>
> **28-day change** (\[prior\]). The arrow shows only when the rounded rating changed by at least `ratings.change_arrow_min` (2) points; one point on the 20-min scale is about 4% of power, close to effort-to-effort variation.

**§7 Rider type and CA: change**

> - Climber bonus: **removed** (agreed with Kosta, 30 November 2026). A body-mass threshold works as a weight target (REDs risk, IOC consensus 2023), and W/kg shape already carries climbing ability.
> - Rouleur/TT bonus: +0.5 when the flat-equivalent 20-min W/kg is at or above the squad's 60th percentile.
> - CA: for Rouleur/TT, the 20 and 60-min shares use the flat-equivalent rating (§6).

**§8 Potential Ability: change**

> - Inputs are capacity values (§6), not current values; the CA floor stays today's CA.
> - Caps are drawn per simulation (agreed with Kosta, 30 November 2026): cap × e^(s·z), with z standard normal and shared by every attribute in a draw, s = `cap.log_sd` (0.4 \[prior\]). The medians stay the caps above. The fixed cap had collapsed the band for young riders.
> - `model_version` v3.

**§10 Lab tests and power tests: add after "Power tests: FTP and Critical Power"**

> **60-day CP and FTP estimate from training data** (agreed with Kosta, 30 November 2026; thresholds \[prior\])
>
> - Window: 60 days ending on the as-of day (`cp60.window_days`). Points: the best power per fit duration (`cp60.durations_s`, 2–20 min) across rides, races and power tests in the window.
> - Fit: the envelope line, work = W′ + CP · t, that lies on or above every point with the smallest total gap. Training efforts are lower bounds of capacity, so least squares runs low.
> - FTP = `ftp.factor_20min` × (CP + W′/1200): the team's FTP for zones and load.
> - Gates: two touching points at ≤ 300 s and ≥ 600 s, from two different activities; CP 2.0–6.0 W/kg and W′ 80–450 J/kg (skipped without body mass). A CP change above 8% within 14 days → `needs_review`.
> - Confidence: high when the gates pass and a race, power test or intervals.icu-confirmed maximal effort (`icu_max_wbal_depletion` ≥ 0.9 × `icu_rolling_w_prime`) is in the window; medium when the gates pass; low when they fail.
> - Fallback: the last valid CP minus 0.5% per full week, W′ carried; stale after 6 weeks, with a prompt to schedule a CP check.
> - Evidence: field CP from 3, 7 and 12-min bests is valid (Karsten et al. 2015); 60 days of training-only data underestimate MMP and CP, and races fix it (Pallarés et al. 2022); CP and FTP are not interchangeable (Karsten et al. 2021); W′ is the weak parameter (test–retest CV 8% after familiarisation, Triska et al. 2017), so it is shown, not rated; hyperbolic models overpredict long durations (Drake et al. 2024), so 60-min power is never read off the CP line.
> - Show and track only: the estimate does not enter ratings, rider type, CA or PA.

**§13 References: add**

> - Drake JP, Finke A, Ferguson RA. Modelling human endurance: power laws vs critical power. Eur J Appl Physiol 2024;124(2):507–526.
> - Karsten B, et al. Validity and reliability of critical power field testing. Eur J Appl Physiol 2015;115(1):197–204.
> - Karsten B, et al. Relationship between the critical power test and a 20-min functional threshold power test in cycling. Front Physiol 2021;11:613151.
> - Mateo-March M, et al. Sex differences in durability: a field-based study in professional cyclists. J Sci Med Sport 2025;28(8):661–665.
> - Micheli L, et al. Factors influencing the proximity and agreement between critical power and maximal lactate steady state. PeerJ 2025;13:e19060.
> - Mountjoy M, et al. 2023 IOC consensus statement on Relative Energy Deficiency in Sport (REDs). Br J Sports Med 2023;57(17):1073–1098.
> - Padilla S, Mujika I, Cuesta G, Goiriena JJ. Level ground and uphill cycling ability in professional road cycling. Med Sci Sports Exerc 1999;31(6):878–885.
> - Pallarés JG, et al. Field-derived maximal power output in cycling: an accurate indicator of maximal performance capacity? Int J Sports Physiol Perform 2022;17(11):1558–1564.
> - Puchowicz MJ, Baker J, Clarke DC. Development and field validation of an omni-domain power-duration model. J Sports Sci 2020;38(7):801–813.
> - Triska C, et al. Reliability of the parameters of the power-duration relationship using maximal effort time-trials under laboratory conditions. PLoS One 2017;12(12):e0189776.

## Appendix D. TODO Entries

Paste before "Open items for Kosta":

```markdown
## Phase 12 – Metrics v2 (metrics review, 30 November 2026)

Build guide: `docs/metrics-v2-agent-guide.md`. Stacked branches: each task branches from the previous one, and its PR targets that branch.

- [ ] **12.0 Knowledge base and TODO.** KB §6–8, §10 and §13 updated with the metrics v2 rules and priors; this phase added; open items updated. AC: docs only; every value in the guide's section 2 appears in the KB with its status.
- [ ] **12.1 60-day CP/FTP estimate (metrics).** `envelopeLine`, `modelledPower`, `ftpFromModel` and `estimateCp60` in `packages/metrics` (KB §10). AC: guide Appendix B fixtures 1–5; 100% branch coverage.
- [ ] **12.2 Estimates table and nightly step.** `rider_cp_estimates`, `v_cp_estimates` (W/kg, no kg), `ride_power_points`, activity columns for intervals.icu's rolling CP and W′bal depletion, `cp60.*` and `curve.*` priors; `refresh-derived` runs durability → cp60 → ratings → CA/PA. AC: pgTAP for RLS, grants and the view; every seeded rider gets a row after `pnpm db:seed`.
- [ ] **12.3 Threshold card.** Rider profile and Tests page show CP, W′, FTP, confidence, status, the efforts used, eFTP and intervals.icu's rolling CP; registry metrics; Copy FTP; Metrics Guide. AC: component tests per status; Playwright smoke.
- [ ] **12.4 Untested durations.** OmPD expectile fit and `untestedDurations`; an untested duration is rated on the curve value at low confidence with a "Modelled" badge (KB §6). AC: fixtures 6–7; type and CA still computed where they were.
- [ ] **12.5 Flat-ground index.** Flat-equivalent W/kg for Rouleur/TT's 20/60-min CA and PA shares and the Rouleur/TT bonus; `ca_weights.flat_index`; squad watts stay in the W view only (KB §6–7). AC: fixtures 8 and 11.
- [ ] **12.6 No body-mass bonus.** Climber mass bonus and its priors removed; rider type reads no body mass (KB §7). AC: tests; a grep finds no mass input in typing.
- [ ] **12.7 Capacity and current lenses.** `capacity_*` in `power_profile` and `rider_ratings`; PA and CA in 12 months use capacity, CA uses current (KB §6, §8). AC: fixture 9 in SQL and TypeScript.
- [ ] **12.8 Drawn PA cap.** Cap × e^(0.4·z) per draw; `model_version` v3 (KB §8). AC: "band widens as training age falls" holds; same seed, same output.
- [ ] **12.9 28-day arrow threshold.** Arrow only for a rounded change of 2 points or more (KB §6). AC: fixture 10.
- [ ] **12.10 Real-data check.** `cp60-check.ts` reads exported CSVs from outside the repo and prints estimates against intervals.icu's rolling CP and the lab AT; runbook section. AC: refuses repo paths; writes nothing.
```

In "Open items for Kosta":

- **Rouleur benchmark**, append: "**Answered:** flat-equivalent W/kg, W/kg × (m / 60 kg)^0.68, rated with the W/kg benchmark points, for CA and PA; squad watts stay in the W view only (30 November 2026)."
- **PA caps and band width**, append: "**Answered:** the cap is drawn per simulation, cap × e^(0.4·z) (30 November 2026)."
- New rows, needed by Phase 12: the eight items in section 7.

## Appendix E. Export Queries for the Real-Data Check

Run in the Supabase SQL editor, download each result as CSV and save both files outside the repo, for example in `~/prolog-data/`. Widen the 150 days so the window covers the 60 days before the oldest test.

```sql
-- cp60-curves.csv: ride power curves (read-only, no body mass)
select c.athlete_id,
       c.activity_id,
       c.start_date_local::date                 as ride_date,
       a.race,
       a.trainer,
       a.icu_ftp,
       (a.raw->>'icu_rolling_cp')::numeric      as icu_rolling_cp,
       (a.raw->>'icu_rolling_w_prime')::numeric as icu_rolling_w_prime,
       (a.raw->>'icu_rolling_ftp')::numeric     as icu_rolling_ftp,
       c.secs,
       c.watts
  from public.activity_power_curves c
  join public.activities a on a.id = c.activity_id
 where c.start_date_local >= current_date - 150
 order by c.athlete_id, c.start_date_local;
```

```sql
-- cp60-tests.csv: lab test results
select athlete_id, test_date, method::text, vo2max_ml_kg_min, vlamax_mmol_l_s, at_w
  from public.lab_tests
 order by test_date;
```

# PROLOG Moneyball – Agent Knowledge Base

Oct 19, 2026 · @Kosta

## 1. Purpose and how to use this

This is the source of truth for domain rules, formulas, data sources and constraints of the PROLOG Moneyball dashboard. The implementation TODO is a separate document; when a task and this knowledge base disagree, this knowledge base wins and the conflict is flagged to Kosta.

- Save it in the repo as `docs/knowledge-base.md` and reference it from `CLAUDE.md`.
- Every number marked **\[prior\]** is an assumption chosen by the coach. Store it in a seed table, never hard-code it.
- Every number marked **\[source\]** comes from published research (references in section 13).
- Never invent a formula or threshold. If something is missing, stop and ask.
- UI copy uses British spelling (organisation, colour, analyse, programme).

## 2. Project context

PROLOG Cycling Team is a women's road team near Leipzig, launching in the 2027 season, run by Kosta (Team Principal and coach). The dashboard lets staff evaluate and compare riders in the style of a Football Manager scouting tool.

| Item | Value |
| --- | --- |
| Squad | 12 female riders, aged 18–32, average FTP about 4.1 W/kg |
| Employment | Riders are employed by PROLOG (affects privacy, section 11) |
| Users | Staff (coach, analyst, medical, viewer) and riders. Riders sign in to the rider portal only: their own basic profile, the team calendar and their kit order, no performance data (agreed with Kosta, 17 and 22 December 2026) |
| Coaching tools | Planning in TrainingPeaks; data for the dashboard from intervals.icu |
| Lab data | INSCYD only (lab and field tests), entered manually |

**Scope v1:** current squad only — profile, comparison, form, readiness, development (CA/PA); a team calendar (races, camps, meetings and other events) with rider sign-ups, and the rider portal (section 12).

**Not in v1:** recruitment UI, Banister impulse-response model, rider-facing performance views (ratings, CA/PA, tests, training data). Keep the schema and scoring code recruitment-ready (`cohort`, `data_source`, scoring functions on plain arrays), but build no recruitment screens.

## 3. Tech stack and conventions

The app is a static Vite + React SPA on GitHub Pages, with all data, auth and jobs in one Supabase project.

| Layer | Choice |
| --- | --- |
| Front end | Vite, React 18, TypeScript (strict, `noUncheckedIndexedAccess`), pnpm workspaces |
| UI | Tailwind, shadcn/ui, glass theme (dark by default, light on request), Inter, tabular numerals in tables and figures |
| Data fetching | TanStack Query; tables with TanStack Table; routing with TanStack Router (hash history) |
| Charts | ECharts via `echarts-for-react` (radar, scatter with mark lines, heatmaps, fan charts) |
| Validation | zod for forms and API responses |
| Backend | Supabase Postgres, Edge Functions (Deno), pg\_cron + pg\_net, Vault |
| Tests | Vitest, Testing Library, Playwright, pgTAP (`supabase test db`) |
| Hosting | GitHub Pages via GitHub Actions; Supabase deploys via Actions |

**Data flow:**

1. pg\_cron calls the `sync-nightly` Edge Function at 02:30 UTC.
2. The function reads intervals.icu with the coach API key and upserts raw JSON into Postgres.
3. At 03:15 UTC `refresh-derived` refreshes materialised views and runs the rating, CA/PA and forecast jobs.
4. The React app reads tables and views with the publishable key; RLS decides what each staff role sees.

**Repo layout:**

```
apps/web            React app
packages/metrics    pure TS formulas (no IO), shared by app and Edge Functions
packages/types      generated DB types + zod schemas
supabase/           migrations, functions, seed.sql, tests
docs/               knowledge-base.md, TODO.md, privacy.md, dpia.md, runbook.md
```

**Rules:**

- Schema changes only through migrations. Never edit the remote database by hand.
- Every metric formula lives in `packages/metrics` with unit tests (100% branch coverage).
- Secrets never in the repo, the client bundle or `cron.job` SQL. The client only ever gets `VITE_SUPABASE_URL` and the publishable key.
- Regenerate DB types after every migration; CI fails on stale types.
- A task is done only when CI is green.

## 4. Data source: intervals.icu API

All training data comes from the official intervals.icu REST API, read with the coach's personal API key. Confirm every endpoint and parameter against the live Swagger docs (`https://intervals.icu/api-docs.html`) before coding.

**Access**

- Base URL `https://intervals.icu/api/v1`. Basic auth: username `API_KEY`, password = coach key (secret `INTERVALS_API_KEY`).
- The coach key can read every athlete who added Kosta as coach. OAuth tokens do **not** give access to coached athletes, so use the key.
- Rider onboarding: free intervals.icu account → connect Garmin/Wahoo/Hammerhead **directly** (not via Strava) → add the coach in settings.

**Rate limits \[source: intervals.icu forum\]:** 5,000 calls/day, 2,500 per rolling 15 min, 10 calls/s per IP. A 429 response carries `Retry-After`; honour it with back-off. Throttle to ≤5 calls/s. Normal responses carry no rate-limit headers, so the sync counts its own calls against the daily budget (confirmed 20 October 2026, `docs/intervals-api.md`).

| Purpose | Endpoint |
| --- | --- |
| Coached athletes | `GET /athlete/0/athlete-summary.json` |
| Activities in range | `GET /athlete/{id}/activities?oldest=YYYY-MM-DD&newest=YYYY-MM-DD` |
| One activity with intervals | `GET /activity/{id}?intervals=true` |
| Per-second streams | `GET /activity/{id}/streams.json?types=watts,heartrate,cadence,altitude,time` |
| Wellness by day | `GET /athlete/{id}/wellness?oldest=…&newest=…` |
| Athlete power curves | `GET /athlete/{id}/power-curves.json?type=Ride&curves=42d,84d,r.{season start}.{today}` (`r.` = inclusive date range; season start below) |
| Power curve per ride | `GET /athlete/{id}/activity-power-curves.json?type=Ride&oldest=…&newest=…` (one curve per ride, for windowed bests and confidence; TODO 5.3) |
| Power model / eFTP | `GET /athlete/{id}/mmp-model` and wellness `sportInfo[].eftp` |
| Planned workouts and races | `GET /athlete/{id}/events.json?category=WORKOUT,RACE_A,RACE_B,RACE_C&oldest=…&newest=…` (races feed the Form board's next race; agreed with Kosta, 2 November 2026) |
| Original file (optional) | `GET /activity/{id}/file` (gzip FIT/TCX/GPX) |

**Key activity fields** (all metric; seconds, m/s, °C):

- Load and intensity: `icu_training_load`, `icu_intensity` (IF × 100), `icu_weighted_avg_watts` (NP), `icu_average_watts`, `icu_variability_index`, `icu_efficiency_factor`, `icu_joules`, `icu_joules_above_ftp`, `icu_max_wbal_depletion`, `power_load`, `hr_load`, `trimp`, `icu_rpe`, `feel`.
- Volume: `moving_time`, `elapsed_time`, `icu_recording_time`, `icu_distance` (use this, not `distance`), `total_elevation_gain`, `coasting_time`.
- Fitness snapshot: `icu_ctl`, `icu_atl`, `icu_ftp`, `icu_weight`, `icu_rolling_ftp`, `icu_rolling_cp`, `icu_rolling_w_prime`, `icu_rolling_p_max`, `icu_pm_*` (per-ride model).
- HR: `average_heartrate`, `max_heartrate`, `decoupling`, `icu_power_hr`, `icu_power_hr_z2`, `icu_hrr`.
- Zones: `icu_zone_times` (power, list of `{id, secs}`), `icu_hr_zone_times` (int array), `icu_power_zones`, `icu_hr_zones`.
- Context: `type`, `trainer`, `race`, `source`, `device_name`, `paired_event_id`, `compliance`, `stream_types`, `icu_achievements`.

**Key interval fields:** `type` (WORK/RECOVERY), `label`, `group_id`, `moving_time`, `average_watts`, `weighted_average_watts`, `average_watts_kg`, `max_watts`, `intensity`, `training_load`, `zone`, `decoupling`, `wbal_start`, `wbal_end`, `average_heartrate`, `average_cadence`.

**Key wellness fields:** `id` (local date), `ctl`, `atl`, `rampRate`, `sportInfo[].eftp`, `weight`, `restingHR`, `hrv` (rMSSD), `hrvSDNN`, `readiness`, `sleepSecs`, `sleepScore`, `sleepQuality`, `avgSleepingHR`, `soreness`, `fatigue`, `stress`, `mood`, `motivation`, `injury`, `spO2`, `vo2max`, `comments`, `menstrualPhase`, `menstrualPhasePredicted`.

**Gotchas**

- Strava-sourced activities come back mostly empty and their files cannot be downloaded. Skip and log them.
- Wellness scales differ: `sleepQuality`, `mood`, `motivation` run 1 = excellent … 4 = poor; `soreness`, `fatigue`, `stress` run 0 = none … 4 = extreme; `injury` 1 = excellent … 4 = injured. Normalise with `normaliseWellness()` so higher always means better.
- Heart rate above the athlete's max HR is replaced by interpolation at import (`fixed_heartrate`).
- `icu_zone_times` is power, not generic (legacy name).
- `menstrualPhase*` fields are stripped at sync unless an active consent exists (section 11).
- Types are available as the npm package `@intervals-icu/js-data-model`.

## 5. Database model

Every synced object stores the full API response in `raw jsonb`; dashboard columns are Postgres generated columns derived from it. To promote a new field, add one generated column — Postgres backfills existing rows, no re-sync.

```sql
alter table activities add column trimp numeric
  generated always as ((raw->>'trimp')::numeric) stored;
```

Rules for this pattern:

- Only immutable casts (`::int`, `::numeric`, `::boolean`, `->>`) in generated columns. Dates/timestamps are set by the sync, not generated.
- Strip `icu_intervals` and `icu_groups` from activity JSON before insert; they go to `activity_intervals`.
- Upsert on primary keys so re-runs are idempotent.

| Table | Status | Key | Holds |
| --- | --- | --- | --- |
| `athletes` | baseline | `id` (intervals.icu id) | name, active |
| `activities` | baseline | `id` | raw + \~25 generated columns, `start_date_local` |
| `activity_intervals` | baseline | (`activity_id`, `interval_id`) | raw + generated interval metrics |
| `wellness` | baseline | (`athlete_id`, `date`) | raw + generated wellness and CTL/ATL |
| `staff` | baseline, extend | `user_id` | add `role` enum: coach, analyst, medical, viewer |
| `rider_profiles` | new | `athlete_id` | DOB, training age, background, type override, `cohort`, `data_source` |
| `lab_tests` | new | id; unique (`athlete_id`, `test_date`, `method`) | INSCYD results and lab step tests (section 10) |
| `anthropometrics` | new | (`athlete_id`, `date`) | height, weight, body fat outside lab tests |
| `power_tests` | new | id; unique (`athlete_id`, `test_date`, `method`) | 20-min FTP and Critical Power field tests: `durations_s[]`, `watts[]` (section 10); `v_power_tests` adds W/kg |
| `power_curves` | new | (`athlete_id`, `as_of`, `window`) | `secs[]`, `watts[]`, `wkg[]` |
| `planned_events` | new | event id | planned workouts with `icu_training_load` |
| `durability_efforts` | new | (`activity_id`, `kj_kg_bucket`, `duration_s`) | best power after 10/20/30 kJ/kg |
| `benchmark_sets`, `benchmark_points` | new | set id | benchmark anchors with citations |
| `ca_weights` | new | (`rider_type`, `attribute`) | CA weight matrix (section 7) |
| `model_priors` | new | `key` | priors as jsonb: rider type, PA, readiness, power tests (sections 7–10) |
| `rider_ratings` | new | (`athlete_id`, `as_of`, `set_id`, `attribute`) | rating 1–20, confidence |
| `rider_ca_pa` | new | (`athlete_id`, `as_of`) | CA, PA P10/P50/P90, type probabilities, model version |
| `forecasts` | new | (`athlete_id`, `created_at`, `metric`, `horizon_date`) | P10/P50/P90, model |
| `consents`, `cycle_data`, `medical_markers` | new | — | special-category data (section 11) |
| `saved_layouts`, `saved_filters` | new | per staff user | UI state |
| `sync_runs` | new | run id | start, end, counts, errors, rate-limit remaining |
| `rider_accounts` | new | `user_id` | links a rider's login to her `athlete_id` (one each); created by the coach's invite |
| `rider_contact` | new | `athlete_id` | what the rider edits herself: location, avatar path; the old `instagram` column is no longer shown or edited (18 December 2026) |
| `events` | new | id | kind (race, training camp, meeting, other), title, start and end date, location, country, race category (races only), website, status, description, whether riders sign up; logistics written by the coach: hotel, arrival and departure, schedule, other information; for the public website: whether it is shown, web address (slug, unique), type, facts and a short text; team event or athlete event, the rider who proposed it, and whether it is mandatory (team events only) |
| `event_entries` | new | (`event_id`, `athlete_id`) | who is going; the rider's own comment (e.g. a free seat in her car) |
| `event_changes` | new | id | calendar email queue: each create, key-detail edit and delete of a team event, with the key details before and after, who made it, when, and when its email went out (section 12) |
| `notification_preferences` | new | `user_id` | per login: whether calendar change emails are on (default on) |
| `kit_rounds` | new | id | one kit order round ("Kit 2027"): closing time, payment due date, when it was confirmed and ordered; its status follows from these (section 12) |
| `kit_payment_details` | new | `round_id` | account holder and IBAN, entered by the coach |
| `kit_products` | new | id | name, short description, sizes, price in cents, minimum pieces, product link, leg length allowed, team kit item, active, sort order. No supplier purchase prices |
| `kit_participants` | new | id | who takes part in a round: a rider linked to `athletes`, or a person entered by name only |
| `kit_orders`, `kit_order_lines` | new | id; one order per participant per round | team kit and extra lines: product, size, leg length, quantity and the unit price in cents at the time of saving; who marked the order paid, and when |
| `kit_minimum_choices` | new | (`round_id`, `product_id`) | Order Anyway or Cancel Extra Pieces, for a product below its minimum |

**RLS**

- RLS on every table. Default: staff read (`is_staff()`), service role writes (sync and jobs bypass RLS).
- Manual-entry tables (`rider_profiles`, `lab_tests`, `anthropometrics`): `coach` writes.
- `cycle_data` and `medical_markers`: `medical` role only **and** an active consent row.
- Raw body weight in kg is visible only to `coach` and `medical`; other roles see W/kg.
- Riders (`is_rider()`: a row in `rider_accounts`) are not staff, so every staff table stays closed to them. They read only through the rider portal:
  - their own `rider_contact` (read and write) and their own name and date of birth (read only; date of birth feeds the PA age and stays coach-owned);
  - every event with its description and logistics, and every rider's entry with name, avatar and comment;
  - their own entry, on events that take sign-ups: sign up and withdraw until the event's start date, and edit their comment;
  - their own athlete events: propose (any kind, all details but the website fields), edit and delete them while they are athlete events (agreed with Kosta, 18 December 2026);
  - their own `notification_preferences` row (read and write).
- Calendar emails: a trigger on `events` fills `event_changes`; only the coach reads it, and nobody writes it from the app. Staff read and write their own `notification_preferences` row too. Email addresses come from `calendar_email_recipients()`, run by the server only (21 December 2026).
- Teammates see each other's name and avatar only; location is visible to the rider and staff.
- `events`, descriptions and logistics: `coach` writes, all staff read. The coach can add or remove any rider's entry at any time, and edit, delete or make a team event of any athlete event. Only team events can be mandatory or on the website (check constraints); `event_proposers()` gives staff and riders the proposer's name.
- Public website: anyone, signed in or not, reads `website_races()`, a security-definer function that returns only events ticked "Show on website" and not cancelled, with public fields only (title, dates, location, country, race category, race website, web address, type, facts, text). `events` itself stays closed to anon (agreed with Kosta, 18 December 2026).
- Kit orders (agreed with Kosta, 22 December 2026) follow the pattern of `event_entries`; no staff policy is widened:

  | Action | Rider | Coach | Analyst, medical, viewer | Signed out |
  | --- | --- | --- | --- | --- |
  | See active products and prices | yes | yes | no | no |
  | See and save an order | her own only | anyone's | no | no |
  | See teammates' orders, sizes or payments | no | yes | no | no |
  | See payment details | hers, once confirmed with an amount due | yes | no | no |
  | Manage products, participants and the round | no | yes | no | no |
  | Mark paid, cancel extra pieces, export | no | yes | no | no |

  Riders get no direct write access to order lines or prices. They save through one database function that checks the round, participant, products, sizes and quantities, sets the prices, and replaces the order in one transaction.
- Prices, bank details and participants are data in the live database only: never in the repo, which is public. `seed.sql` holds invented prices.
- Avatars: a private storage bucket, one folder per rider; she writes her own, staff and riders read.
- Kit design pictures: a private storage bucket, `kit-design`; the coach and riders read, nobody writes from the app. The pictures never enter the repo, which is public.
- Every policy has a pgTAP test.

## 6. Attributes, rating scale and benchmarks

Every attribute is rated 1–20, with the female-pro mean set at 15. Ratings come from benchmark data stored in `benchmark_sets` / `benchmark_points`, never from constants in code.

**Attribute groups**

| Group | Attributes | Source | In CA? |
| --- | --- | --- | --- |
| Power profile | Sprint 5 s, Anaerobic 30 s, Punch 1 min, VO2 5 min, Threshold 20 min, Endurance 60 min (W/kg); flat-equivalent 20/60 min W/kg for Rouleur/TT | `power_curves` (84-day window; season shown alongside — season runs from the season start date, a coach setting, 1 October 2026 for the 2027 season) | Yes |
| Durability | Retained % of fresh 5 min and 20 min power after 20 and 30 kJ/kg | `durability_efforts` (84 days) | Yes, 25% |
| Physiology | VO2max (rated); VLamax, FatMax, CarbMax, AT (shown, not rated) | `lab_tests` | VO2max only, 5% |
| Training and consistency | 12-week compliance, CTL level, ramp-rate stability, intensity distribution, indoor/outdoor ratio | activities, `planned_events`, zone views | No |
| Efficiency | EF trend on Z2 rides, decoupling on rides over 2 h, VI in races | activities | No |
| Readiness | ln rMSSD vs baseline, HRV CV, resting HR deviation, sleep, wellness composite | wellness | No (Form board only) |

**Rating from z-score** (sets with mean and SD):

```latex
\text{rating} = \operatorname{clamp}\left(15 + 2.5 \cdot \frac{x - \mu}{\sigma},\ 1,\ 20\right)
```

So the pro mean rates 15, +2 SD rates 20, −2 SD rates 10.

**Rating from anchors** (sets without SD): piecewise-linear interpolation between anchor points, extrapolated below the lowest pair and above the highest pair with the nearest slope, clamped 1–20.

**Benchmark seed: "Female Pro + Coggan provisional" (v1)**

| Attribute | Method | Values (W/kg) | Status |
| --- | --- | --- | --- |
| 5 s | z-score | μ 15.3, σ 1.8 | \[source\] Mateo-March 2022 |
| 30 s | z-score | μ 10.3, σ 1.1 (log-interpolated between 5 s and 60 s) | \[prior\] provisional |
| 1 min | z-score | μ 8.4, σ 0.8 | \[source\] Mateo-March 2022 |
| 5 min | anchors | 4.65 → 9, 5.20 → 12, 5.80 → 15 (Coggan Very good / Excellent / Exceptional mids) | \[prior\] provisional |
| 20 min | anchors | 4.11 → 9, 4.63 → 12, 5.11 → 15 (Coggan FTP band mids ÷ 0.95) | \[prior\] provisional |
| 60 min | z-score | μ 4.2, σ 0.4 | \[source\] Mateo-March 2022 |
| Durability (retained %) | anchors | 85% → 9, 90% → 12, 95% → 15, 100% → 18 | \[prior\] |
| VO2max (mL/kg/min) | anchors | 50 → 9, 57 → 12, 63 → 15, 70 → 18 | \[prior\] |

Rouleur/TT's 20 and 60 min shares in CA and PA use the flat-equivalent W/kg below, rated with the same benchmark points.

**Untested durations** (\[prior\], metrics review, 30 November 2026). The ratings job fits an omni-domain power–duration curve (OmPD, Puchowicz et al. 2020; TCPmax 1,800 s, `curve.tcp_max_s` \[source\]) to each rider's 84-day bests at the `curve.grid_s` durations (1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600, 720, 900, 1200, 1800, 2400 and 3600 s \[prior\]), as an expectile fit (τ = `curve.expectile_tau`, 0.9 \[prior\]). A rated duration whose 84-day best is below `curve.untested_ratio` (92% \[prior\]) of the fitted curve is untested: it is rated on the curve value, at low confidence, with a "Modelled" badge.

**Flat-ground index** (agreed with Kosta, 30 November 2026). Level-ground ability scales with power per kg^0.32 and climbing with W/kg (Padilla et al. 1999). In CA and PA, Rouleur/TT's 20 and 60-min shares use the flat-equivalent W/kg, W/kg × (m / m_ref)^(1 − e), with e = `flat.mass_exponent` (0.32 \[source: Padilla et al. 1999\]) and m_ref = `flat.reference_mass_kg` (60 kg \[prior\], to confirm), rated with the W/kg benchmark points. The squad-relative rating of absolute watts remains only in the app's W view.

```latex
\text{W/kg}_{\text{flat}} = \text{W/kg} \cdot \left(\frac{m}{m_{\text{ref}}}\right)^{1 - e}
```

**Capacity and current** (agreed with Kosta, 30 November 2026; numbers \[prior\]). Current = the 84-day best: the ratings shown, rider type and CA. Capacity = the best of the last 365 days (`capacity.window_days`), each ride's value discounted by 0.5% (`capacity.decay_pct_per_week`) per full week beyond 84 days (`capacity.grace_days`): PA and CA in 12 months. The norms are record values from 1–6 seasons of files (Mateo-March et al. 2022), so capacity is the closer match for long-term judgements. For durability and VO2max, capacity equals current.

```latex
\text{capacity}(d) = \max_{r \in 365\,\text{days}} v_r(d) \cdot \left(1 - \frac{k}{100}\right)^{\max\left(0,\ \lfloor (\text{asOf} - \text{date}_r - g) / 7 \rfloor\right)} \qquad k = 0.5,\ g = 84
```

**28-day change** (\[prior\], metrics review, 30 November 2026). The arrow shows only when the rounded rating changed by at least `ratings.change_arrow_min` (2) points; one point on the 20-min scale is about 4% of power, close to effort-to-effort variation. The exact change stays in the tooltip.

**Durability value:** an effort counts for a work bucket when the work done before its first second is at least that many kJ per kg of body weight (the weight nearest the ride's date). Retained % = best power after the work in the 84-day window ÷ the fresh 84-day best for the same duration, never above 100. The rated value is the mean of the retained % values the rider has among 5 min and 20 min after 20 and 30 kJ/kg (agreed with Kosta, 12 November 2026).

**Squad-relative mode:** a per-viewer toggle in Settings (saved in the browser, shown as a header badge) that maps each rider's percentile within the squad linearly to 1–20. Percentile = (rank − 1) ÷ (riders − 1), ties sharing their average rank, so the weakest rider rates 1 and the strongest 20; with fewer than two riders there is no squad rating (agreed with Kosta, 10 November 2026). Only `squad` cohort riders are ranked.

**W view:** with the W/kg | W switch on W (Squad, Compare), each power rating is the squad-relative rating of the rider's absolute 84-day watts, ranked the same way, so riders without a body weight are rated too. No 28-day change and no pro mean in this view; CA, PA and stored ratings stay on W/kg (agreed with Kosta, 30 November 2026).

**Confidence:** a power attribute is *high* confidence when at least 3 different days in the 84-day window reach ≥95% of that window's best for the duration; otherwise *low*. Low-confidence attributes render hatched and count at 50% weight in CA.

Durability is always *low* confidence for now (agreed with Kosta, 23 November 2026). It is measured from what a rider did late in her rides, not what she could do: training rides rarely end in a maximal effort, so retained % tends to understate durability, and at full weight it would carry 25% of CA. Kosta is rethinking how durability is measured and shown (open question in TODO).

**Rules**

- Never mix benchmark sets on one scale; each rating row stores its `benchmark_set_id`.
- Compare MMP with MMP. Never rate intervals.icu eFTP against the 60-min MMP benchmark.
- W/kg uses the weight nearest the effort date from any source; on equally near days, lab test beats anthropometrics beats wellness (agreed with Kosta, 10 November 2026).
- Colours: 1–5 red, 6–10 amber, 11–15 green, 16–20 teal; offer a colour-blind-safe palette.
- Show a 28-day change arrow (↑/↓) for every attribute when the rounded change reaches `ratings.change_arrow_min` (see above).

## 7. Rider type and Current Ability (CA)

Rider type is a probability over five types computed from the shape of the power profile; CA is the type-weighted mean of the attribute ratings, with durability fixed at 25%.

**Rider type classification \[prior\]**

1. Take the six power ratings (5 s, 30 s, 1 min, 5 min, 20 min, 60 min) and subtract the rider's own mean rating to get a shape vector.
2. Compare it with these prototypes (same order):

| Type | Shape prototype | Extra rule |
| --- | --- | --- |
| Sprinter | +3, +2, +1, −1, −2, −3 | VLamax ≥ 0.6 mmol/L/s adds +0.5 to its score |
| Puncheur | 0, +1, +2, +1, −1, −2 | — |
| Climber | −3, −2, −1, +1, +2.5, +2 | — (body-mass bonus removed, 30 November 2026) |
| Rouleur/TT | −1, −1, −1, 0, +1.5, +2 | flat-equivalent 20-min W/kg ≥ squad 60th percentile adds +0.5 |
| All-rounder | 0, 0, 0, 0, 0, 0 | — |

3. Score = −(Euclidean distance)², plus any extra rule bonus. Probabilities = softmax(score / τ) with τ = 4.
4. `rider_profiles.primary_type_override` replaces the computed result when set: it becomes the primary type and CA uses that type's weights at 100%. `type_probs` keeps the computed probabilities (agreed with Kosta, 12 November 2026).
5. Store `type_probs` as jsonb on `rider_ca_pa`.
   - Climber bonus: **removed** (agreed with Kosta, 30 November 2026). A body-mass threshold works as a weight target (REDs risk, IOC consensus 2023), and W/kg shape already carries climbing ability. Rider type reads no body mass.
   - Rouleur/TT bonus: +0.5 when the flat-equivalent 20-min W/kg (section 6) is at or above the squad's 60th percentile (`type.bonus.rouleur_tt_abs20_percentile_min`).
6. The shape vector needs all six power ratings. Until a rider has them she gets no type and no CA (agreed with Kosta, 12 November 2026).

**CA weights (per cent, rows sum to 100) \[prior, agreed with Kosta\]**

| Attribute | Sprinter | Puncheur | Climber | Rouleur/TT | All-rounder |
| --- | --- | --- | --- | --- | --- |
| 5 s | 25 | 10 | 0 | 5 | 8 |
| 30 s | 15 | 10 | 5 | 5 | 8 |
| 1 min | 15 | 20 | 5 | 5 | 12 |
| 5 min | 5 | 20 | 20 | 10 | 15 |
| 20 min | 5 | 5 | 25 | 25 (flat-equivalent) | 15 |
| 60 min | 5 | 5 | 15 | 20 (flat-equivalent) | 12 |
| Durability | 25 | 25 | 25 | 25 | 25 |
| VO2max (lab) | 5 | 5 | 5 | 5 | 5 |

**CA formula**

```latex
w_i = \sum_{t} p_t \cdot W_{t,i} \qquad CA = \frac{\sum_i w_i \, c_i \, r_i}{\sum_i w_i \, c_i}
```

Here p is the type probability, W the weight matrix above, r the attribute rating and c the confidence factor (1.0 high, 0.5 low). A missing attribute (e.g. no lab test) drops out and the remaining weights renormalise. The Rouleur/TT share of the 20 and 60 min weights applies to the flat-equivalent rating (section 6; agreed with Kosta, 30 November 2026, replacing the squad-relative rating of absolute watts); every other type's share applies to the W/kg rating. CA uses current values (84-day bests).

- Display CA as 1–20 with one decimal, and as an FM-style 0–200 number (CA × 10) with stars (CA ÷ 4, rounded to half stars).
- Recompute nightly; keep history in `rider_ca_pa`.

## 8. Potential Ability (PA) model

PA is the CA a rider is projected to reach at her peak age, shown as a median with a P10–P90 band from 1,000 Monte Carlo draws. No published model gives women's annual gains by training age, so every number here is a \[prior\] seeded in `model_priors` and recalibrated on squad data after each season.

**Inputs:** capacity attribute values (section 6: W/kg, retained %, VO2max; agreed with Kosta, 30 November 2026), with the CA floor staying today's CA, age from `date_of_birth`, training age (`training_age_years` at entry + years since entry), rider type probabilities.

**Priors (v1, agreed with Kosta)**

| Prior | Value |
| --- | --- |
| Peak age by type | Sprinter 28.7 \[source\], All-rounder 27.0 \[source\], Climber 27.0, Puncheur 27.5, Rouleur/TT 28.5; per-draw noise ±1.5 years (normal, SD) |
| Annual gain curve | g(t) = g0 · e^(−0.35·t), g0 median 0.10, lognormal σ = ln 1.5 (≈ ±50%) |
| Duration multipliers | 5 s 0.3, 30 s 0.5, 1 min 0.7, 5 min 1.0, 20 min 1.0, 60 min 1.1, post-fatigue power 1.3, VO2max 0.8 |
| Age taper | factor 1.0 up to peak − 3; linear to 0.3 at peak; linear to 0 at peak + 2; 0 until 31; −0.75% per year from 31 |
| Caps on total gain | Medians: +20% for 5–60 min and post-fatigue power, +12% for 30 s and 1 min, +8% for 5 s, +10% VO2max; durability retained % never above 100% |
| Drawn cap | per draw, cap × e^(s·z) with z standard normal, shared by every attribute in a draw; s = `cap.log_sd` 0.4 \[prior\] (agreed with Kosta, 30 November 2026). The fixed cap had collapsed the band for young riders |
| Modifiers (rating, applied to each draw) | +0.5 if lab VO2max rating ≥ 5-min rating + 2; +0.5 if training age < 3 years and CA ≥ 13 |

Resulting expected annual gain for 5–20 min power: training age 1 → 7%, 2 → 5%, 3 → 3.5%, 4 → 2.5%, 6 → 1.2%, 8+ → ≤0.6%.

**Algorithm per rider and draw**

1. Sample g0, the peak age and the cap draw z.
2. For each year from now to peak age (at least one year), multiply each attribute value by 1 + g(training age that year) × duration multiplier × age factor.
3. Durability: grow fresh power by the fresh multiplier and post-fatigue power by 1.3×; retained % = post ÷ fresh, capped at 100%.
4. Apply the drawn caps, convert values to ratings with the active benchmark set (Rouleur/TT 20/60 min on the flat-equivalent W/kg of the projected value, body mass held constant), add modifiers, compute CA with the current type weights.
5. PA for the draw = max(that value, current CA).

**Outputs to `rider_ca_pa`:** `pa_p10`, `pa_p50`, `pa_p90`, plus `ca_12m_p50` — the same simulation one year ahead **without** the max(…, CA) floor, so declines for riders over 31 stay visible. Store `model_version` (v3 from metrics v2) and the seed.

**Rules**

- Deterministic seed = hash(athlete\_id, as\_of) so results reproduce.
- Property tests: PA ≥ CA always; the band widens as training age falls; a rider over peak + 2 gets PA ≈ CA.
- Display as "PA 15.5 (13.8–17.2)" with a band bar, never a single number.
- Computed by `compute-ca` right after CA, with the same type weights (TODO 7.4). With the drawn cap the band widens as training age falls for every rider, the youngest included.
- After each season, compare observed vs predicted annual change per rider; update g0 by shrinkage (weight n ÷ (n + 20), n = rider-seasons) and log the change in `model_priors` history.

## 9. Form, readiness and forecasting

Current form combines load (CTL/ATL/TSB), recent capacity versus the 84-day best and HRV-based readiness; predicted form is a projection of planned load plus a trend forecast of capacity. The Banister impulse-response model is **out of v1**.

**Current form metrics (`v_form_daily`, materialised)**

| Metric | Definition |
| --- | --- |
| CTL, ATL, TSB | From wellness `ctl`, `atl`; TSB = CTL − ATL |
| Ramp rate | Wellness `rampRate` |
| Capacity freshness | Best 5 s / 1 min / 5 min / 20 min in last 14 days ÷ 84-day best, % |
| eFTP slope | Linear slope of eFTP (W/kg) over 28 days, per week |
| EF trend | Efficiency factor on Z2 rides (>60 min, >70% time in Z1–2), 7-ride rolling |
| Decoupling | On rides > 2 h; < 5% is good |
| HRV | ln(rMSSD); 7-day rolling mean; 60-day baseline mean and SD; 7-day CV |
| Resting HR | Deviation from 60-day baseline, bpm |
| Wellness composite | Mean of normalised sleep quality, mood, motivation, soreness, fatigue, stress (higher = better) |

**Readiness traffic light \[prior\]**

- Each marker has a band: ln rMSSD 7-day within baseline ± 0.5 SD; resting HR within baseline + 5 bpm; wellness composite within its 60-day mean − 1 SD; sleep ≥ 6.5 h.
- Every marker is optional per rider, HRV, resting HR and sleep included: not every rider wears a device (agreed with Kosta, 23 November 2026). A marker counts when it has at least 3 readings in the last 7 days; a marker that does not count is left out, never inferred.
- Green: all counted markers in band. Amber: one counted marker out. Red: two or more counted markers out for two or more consecutive days, so a rider with one counted marker is green or amber only.
- Show the reasons on the card (e.g. "HRV low 3 days, soreness high") and which markers counted.
- Grey "No readiness data" when no marker counts. Never infer readiness from missing data.
- ACWR is shown as information only, never as an alert.

**Predicted form**

1. **Load projection:** take `planned_events` for the next 56 days and propagate CTL and ATL with time constants 42 and 7 days from today's values. Run three scenarios: planned load × 0.8, × 1.0, × 1.2. Show projected TSB as a fan chart and the value on each race day.
2. **Capacity trend:** fit a robust local-linear trend (or Kalman local-level) model to weekly eFTP and weekly best 5-min and 20-min W/kg. Forecast 8 weeks with an 80% interval. Flag "plateau" when the slope's interval contains zero.
3. Write forecasts to `forecasts` (`metric`, `horizon_date`, `p10`, `p50`, `p90`, `model`).
4. **Model audit:** compare past forecasts with realised values; report MAE and 80%-interval coverage per metric.

**Rules**

- No black-box ML with 12 riders. Any regression must be regularised and validated leave-one-rider-out.
- Always show uncertainty: bands, fans or intervals; never a single forecast line.

## 10. Lab tests (INSCYD and step tests) and HRV standardisation

Lab data comes from INSCYD or from a lab step test (e.g. SCYENCE; agreed with Kosta, 17 December 2026) and is entered manually; FTP and Critical Power field tests are entered manually too; HRV is comparable between riders only as deviation from each rider's own baseline.

**`lab_tests` fields**

| Field | Unit | Valid range |
| --- | --- | --- |
| `test_date` | date | not in the future |
| `method` | enum: `inscyd_lab`, `lab_step_test`, `inscyd_ppd_field` | required |
| `vo2max_ml_kg_min` | mL/kg/min | 30–90 |
| `vo2max_l_min` | L/min | 1.5–6.0 |
| `vlamax_mmol_l_s` | mmol/L/s | 0.1–1.5 |
| `fatmax_w` / `fatmax_g_h` | W / g/h | 50–400 / 10–120 |
| `carbmax_g_h` | g/h | 20–200 |
| `at_w` (anaerobic threshold / MLSS) | W | 100–450 |
| `lactate_measured` | true / false | optional; null when not recorded |
| `lt1_w` / `lt2_w` (first and second lactate threshold) | W | 50–450 |
| `lt1_hr` / `lt2_hr` (heart rate at LT1 / LT2) | bpm | 100–220 |
| `map_w` (maximal aerobic power) | W | 100–600 |
| `hr_max` | bpm | 100–220 |
| `weight_kg`, `height_cm`, `body_fat_pct` | kg, cm, % | 35–100, 140–200, 5–40 |
| `tester`, `notes`, `entered_by` | text | — |

- Unique (`athlete_id`, `test_date`, `method`). Keep edit history.
- Field tests (`inscyd_ppd_field`) are modelled estimates: show a "modelled" badge.
- Lab step tests (`lab_step_test`, 17 December 2026): a graded step test with gas exchange and, when `lactate_measured`, blood lactate. They record LT1, LT2 (also entered as `at_w`, so the AT views include them), MAP and heart rates; their VO2max is measured, not modelled, and enters CA like an INSCYD lab test. On one day a measured test wins the VO2max tie-break over a modelled field test.
- Only VO2max enters CA. VLamax, FatMax and CarbMax are shown and tracked, and VLamax nudges rider type (section 7).
- Change between tests is "meaningful" only when it exceeds the typical error the coach enters per metric in settings.
- Views: VO2max × VLamax squad quadrant, slope chart between tests, delta table, lab AT vs intervals.icu eFTP overlay.

**Power tests: FTP and Critical Power (agreed with Kosta, 23 November 2026)**

| Test | Efforts entered | Result |
| --- | --- | --- |
| Classic FTP test (`ftp_20min`) | one 20-min all-out effort, mean power | FTP = 0.95 × 20-min power \[source: Allen & Coggan, `model_priors` `ftp.factor_20min`\] |
| Critical Power (`cp`) | 2–4 maximal efforts of 2–20 min, each a different length (e.g. 3 and 12 min) | 2-parameter linear work–time model: work = W′ + CP · t, least squares; CP (W), W′ (kJ), R² with 3 or more efforts |

- Entered manually by the coach on the Tests page, optionally with the intervals.icu ride; stored as efforts in `power_tests`, results worked out in `packages/metrics`.
- No valid CP when CP or W′ would not be positive (e.g. a longer effort at higher power).
- Plausibility warning \[prior\] (agreed with Kosta, 16 December 2026): with a body mass on the test day, a CP test with W′ outside 80–450 J/kg or CP outside 2.0–6.0 W/kg (the `cp60.*` bounds below) is saved and shown with a warning to consider a retest, not rejected. A W′ below the bounds usually means the short effort was not all-out; above, the long one.
- Protocol for riders testing at home (16 December 2026): 3 min and 12 min all-out in one session, 30 min easy between them, after a fixed warm-up; optionally a 7-min effort on another day for an R². Rider guide: `docs/cp-test-guide.pdf`.
- Automatic CP tests (agreed with Kosta, 16 December 2026): the nightly `refresh-derived` job, before the 60-day estimate, saves a `cp` test with `source = 'auto'` for a ride that is paired in intervals.icu with a planned workout whose name contains "CP Test Day", or whose own name contains "#cptest" (both case-insensitive; `app_settings.cp_test_detection`). The efforts are the ride's best 3-min and 12-min mean power from its power stream, rounded to whole watts.
  - It looks at rides of the sync's lookback days (4), so a rider who adds the hashtag within 3 days is still seen; the sync re-reads a ride when its name or pairing changes, and keeps planned workouts from the same days.
  - Each ride is looked at once (`power_test_detections`): a test the coach deletes is not saved again. Not saved, with the reason shown under Power Tests: a CP test already saved for that rider and day (manual entries win), no power data, a ride not recorded every second, a ride too short for an effort, or efforts that give no valid CP. A stream that cannot be read is tried again the next night.
  - An auto test is a power test like any other: the same fit, the same plausibility warning, and it marks its ride maximal for the 60-day estimate. The optional 7-min effort on another day stays a manual entry.
- W/kg uses the body mass on or before the test day (`v_power_tests`, which exposes no kg).
- Show and track only: FTP and CP do not enter ratings, rider type, CA or PA, which keep using the power curves (section 6).
- Change between tests of the same kind is meaningful only above the typical error the coach sets for FTP or CP (as for lab metrics).

**60-day CP and FTP estimate from training data** (agreed with Kosta, 30 November 2026; thresholds \[prior\])

- Window: 60 days ending on the as-of day (`cp60.window_days`). Points: the best power per fit duration (`cp60.durations_s`: 120, 180, 240, 300, 420, 600, 720, 900 and 1200 s \[prior\]) across rides, races and power tests in the window.
- Fit: the envelope line, work = W′ + CP · t, that lies on or above every point with the smallest total gap Σ(W′ + CP · t − P · t) \[prior\]. Training efforts are lower bounds of capacity, so least squares runs low. The optimum passes through two points, so every pair is tried.
- FTP = `ftp.factor_20min` × (CP + W′/1200) (agreed): the team's FTP for zones and load.
- Gates \[prior\]: two touching points, one at ≤ 300 s (`cp60.short_max_s`) and one at ≥ 600 s (`cp60.long_min_s`), from at least 2 different activities (`cp60.min_activities`); CP 2.0–6.0 W/kg (`cp60.cp_wkg_min`, `cp60.cp_wkg_max`) and W′ 80–450 J/kg (`cp60.wprime_jkg_min`, `cp60.wprime_jkg_max`), skipped without body mass, which then caps confidence at medium.
- Jump guard \[prior\]: a CP change above 8% (`cp60.jump_review_pct`) against an estimate at most 14 days old (`cp60.jump_review_days`) → status `needs_review`, values still shown.
- Maximal-effort tag \[prior\]: a race, a power test in the window, or an intervals.icu effort with `icu_max_wbal_depletion` ≥ 0.9 (`cp60.maximal_wbal_fraction`) × `icu_rolling_w_prime`.
- Confidence \[prior\]: high when the gates pass and a maximal-tagged activity is in the window; medium when the gates pass; low when they fail.
- Fallback \[prior\]: the last valid CP × (1 − 0.005) per full week (`cp60.fallback_decay_pct_per_week` 0.5), W′ carried, FTP recomputed; stale after 6 weeks (`cp60.stale_after_weeks`), with a prompt to schedule a CP check.
- Evidence: field CP from 3, 7 and 12-min bests is valid (Karsten et al. 2015); 60 days of training-only data underestimate MMP and CP, and races fix it (Pallarés et al. 2022); CP and FTP are not interchangeable (Karsten et al. 2021); W′ is the weak parameter (test–retest CV 8% after familiarisation, Triska et al. 2017), so it is shown, not rated; hyperbolic models overpredict long durations (Drake et al. 2024), so 60-min power is never read off the CP line.
- Show and track only: the estimate does not enter ratings, rider type, CA or PA.

**HRV standardisation (rider rule)**

- HRV is optional (section 9). For riders who measure it:
- One method for the whole squad: morning reading on waking, lying down, same app and chest strap, at least 3 times a week.
- Do not mix with overnight watch HRV; it measures something different.

**HRV in the app**

- Store `hrv_source` with every reading (from raw JSON or rider profile).
- Never compare raw rMSSD between riders. Cross-rider views use the z-score of 7-day ln rMSSD against the rider's own 60-day baseline.
- Exclude readings from a different source than the rider's baseline source.

## 11. Privacy, employment and women's health

Riders are PROLOG employees, so training and performance data are processed on the basis of the employment contract and legitimate interest, not consent; consent is used only for truly voluntary extras (cycle data, medical markers). A German employment or data protection lawyer must review this before launch — the agent implements the controls, not the legal judgement.

**Data classes**

| Class | Examples | Legal basis (to confirm) | Who sees it |
| --- | --- | --- | --- |
| Performance | power, load, intervals, ratings, CA/PA | Employment contract / legitimate interest, Art. 13 notice | All staff roles |
| Wellness and HRV | HRV, resting HR, sleep, subjective wellness | Health data: employment basis + Art. 9 condition, Art. 13 notice | coach, medical, analyst |
| Body weight (kg) | weight, body fat | Health-related | coach, medical only; others see W/kg |
| Cycle data | menstrual phase | Explicit voluntary consent, "no disadvantage" statement | medical only, rider's own charts only |
| Medical markers | ferritin, haemoglobin | Explicit voluntary consent | medical only |
| Lab tests | INSCYD and step test results | Employment basis | coach, medical, analyst |
| Rider portal | location, avatar, event sign-ups and comments | Employment basis; avatar voluntary; Art. 13 notice | the rider and staff; teammates see name, avatar, sign-ups and comments |
| Public race calendar | events ticked for the website: title, dates, place, category, race website, type, facts, text; no personal data | Public by choice of the coach | anyone (`website_races()`, read by prolog-cycling.com) |
| Kit orders | sizes, extra kit, amount due, payment status; the team's account holder and IBAN | Employment basis for team kit, purchase contract for extra kit (to confirm); Art. 13 notice | the rider herself and the coach only; no other staff role, no teammates. The supplier export has no names and no prices |
| Calendar emails | each login's email address and email switch; event details already visible in the calendar | Employment basis; Resend (EU region) as processor, already used for sign-in links | the person themselves; addresses only on the server, one email per person, never shared with others |

**Controls the app must have**

- Supabase project in an EU region (check Frankfurt); a DPA with Supabase on file.
- `consents` ledger: `athlete_id`, `scope` (`cycle_data`, `medical_markers`, later `recruitment_assessment`), `granted_at`, `withdrawn_at`, `policy_version`.
- Sync strips `menstrualPhase*` unless an active `cycle_data` consent exists; then it routes to `cycle_data`, never to `wellness.raw`.
- Until the lawyer has signed off the privacy documents, the sync keeps only the training-load fields of wellness (CTL, ATL, ramp rate, eFTP, weight) and no HRV, resting HR, sleep or subjective scores (`app_settings.wellness_scope = 'training_load'`; agreed with Kosta, 2 November 2026).
- Withdrawal deletes the related rows within 24 hours (scheduled job) and logs the deletion.
- Cycle phases appear only as an overlay on that rider's own form chart; never in squad tables, scatter, compare or exports.
- Retention: delete or anonymise a rider's personal data a configurable period after her contract ends \[prior: 12 months\]; keep anonymised aggregates for model calibration.
- Rider data export (JSON/CSV) on request (Art. 15/20), run by staff.
- Docs in repo: `docs/privacy.md` (data inventory, basis per table, retention, records of processing), `docs/dpia.md` (data protection impact assessment draft), Art. 13 notice draft.

**Energy availability watch (not a diagnosis)**

- Private flag for `coach` and `medical` roles when ≥2 of these occur within 28 days: body mass down > 2%; CTL rising while 7-day ln rMSSD trends down; fatigue or mood worse than baseline for ≥ 7 days; recurring illness or injury notes; cycle irregularity (only with consent).
- The flag prompts a conversation or a referral (medical staff may use LEAF-Q). Record "conversation logged"; no scores or labels on squad screens.

## 12. Views (Football Manager concepts translated)

The app copies the information architecture of the FM scouting tool — profile, compare, filter, scatter, table — with cycling attributes in place of football ones. Navigation: Squad, Form, Compare, Scatter, Tests, Calendar, Kit (coach only), Settings.

| FM concept | Cycling view | Must have |
| --- | --- | --- |
| Player profile | **Rider profile** | Header (name, age, training age, type badge, CA stars, PA band); three attribute panels (Power, Durability, Physiology) with 1–20 chips and 28-day arrows; Training and Readiness strips; terrain position map (flat sprint, rolling, punchy finish, long climb, TT) shaded by type probability; power-duration curve (season, 84 d, 42 d) with benchmark overlay; durability funnel; lab test timeline; notes |
| Head-to-head modal | **Compare** | Two to four rider pickers (A–D); radar of the six power durations (durability and VO2max stay in the table), with squad mean, squad best and pro mean each off until switched on (agreed with Kosta, 23 November 2026); attribute table with a Difference column for two riders, the best rider per row highlighted for three or four; durability bubbles (fresh → 10 → 20 → 30 kJ/kg); selection encoded in URL; the same W/kg or W switch (in W, power rows compare watts and rate them within the squad; no pro mean) |
| Advanced search | **Filter builder** | AND conditions (metric, operator, value) as chips; saved filters; reused by table and scatter |
| Scatter plot | **Scatter explorer** | Any two metrics on X/Y; min/max sliders; squad-mean quadrant lines; point size = CTL, colour = rider type; tooltip; click opens the profile |
| Stats table | **Squad table** | Column-group tabs (General, Power, Durability, Physiology, Training, Readiness); heatmap cells by rating or percentile; sort; pinned name column; min-data filter (rides in 84 days) instead of min minutes; column chooser; saved layouts; CSV export of visible columns; W/kg or W switch for power values (shown, sorted and exported, agreed with Kosta, 23 November 2026; in W, power ratings rank watts within the squad, agreed 30 November 2026) |
| — | **Form board** | One card per rider: TSB, readiness light with reasons, ln rMSSD band chart, eFTP sparkline, next race with projected TSB |
| — | **Tests** | Entry forms, per-rider timeline, slope charts, delta table, VO2max × VLamax quadrant |
| — | **Calendar** | Team events (races, training camps, meetings, other) as a list by month, upcoming first, filterable by kind. Each event has a detail page, which opens as a glass panel sliding in from the left over the calendar, keeping its own link (Kosta, 18 December 2026): kind, title, date, place, race category, the description, who is going with each rider's comment, and the logistics sections (hotel, arrival and departure, schedule, other information). The page follows the calendar's rows (Kosta, 22 December 2026): the date tile, the name and "Mandatory · Bundesliga race" at the top, then one panel with the description, logistics and who is going; a rider's own sign-up comes first. The coach creates and edits events, chooses whether riders sign up (on by default for races and camps), and adds or removes riders. Descriptions and logistics are plain text with line breaks and clickable links (requested by Kosta, 17 December 2026). The coach ticks "Show on the public website" per event and writes its website text there; prolog-cycling.com reads those events live (18 December 2026). The coach ticks "Mandatory for the team" on team events. **Season strip layout** (variant C, agreed with Kosta, 21 December 2026; replaces the quick views, amber cards and tags of 18 December): the title "Calendar {year}" with an Upcoming/Past switch; a 12-month strip with one dot per event (amber mandatory, violet optional; four dots, then "+n"), where a month filters the list and a second click clears it; then filters that combine, each with a count that applies every other filter: Mandatory, one per series (the race category, taken from the events), Rider-Organised, Going (rider portal only) and a kind menu when there is more than one kind. Filters of different kinds combine with AND, series with OR. Clear resets every filter but Upcoming/Past. The list covers one year (Upcoming opens on the year with the most upcoming events, the earlier on a tie; Past on the most recent year), with buttons to step to other years that have events; events sit under the month they start in, upcoming soonest first, past most recent first, on one panel. Each row has a date tile (amber when mandatory), the name, "Mandatory · Bundesliga race" (the word always in the row), the place and "n going"; in the rider portal a Join / Going button signs her up or withdraws her without opening the event. The tab, year and filters are kept in the URL (`apps/web/src/data/calendar-filters.ts`) |
| — | **Kit** (coach only) | The kit order round: who has ordered, pieces per product with the minimum check, money, entering and correcting orders, products, participants, the closing time, and the supplier and packing exports (rules under Kit orders below) |
| — | **Settings** | Rider profiles, benchmark set, CA weights, PA priors (coach only), consents (medical only), typical error per lab metric, sync health; Rider Access (coach only): invite a rider by email, see who has signed in, revoke access |
| — | **Metrics Guide** | What each metric means and how it is calculated (sections 4, 6–10), with the benchmark points, CA weights and priors read from the seed tables; PA priors shown to the coach only (requested by Kosta, 30 November 2026) |

**Rider portal** (agreed with Kosta, 17 December 2026). A rider who signs in sees only four pages (Dashboard, Calendar, Kit, My Profile), built for a phone first, and starts on her Dashboard. On a wider screen the portal is laid out like the staff app: a collapsible menu on the left (Dashboard, Calendar, Kit, My Profile), a top bar with the Dark Mode button, her avatar (a link to My Profile) and Sign Out, and the page at about 80% of the width; on a phone the four views sit as tabs at the bottom (agreed with Kosta, 18 December 2026):

- **Dashboard** (Kosta, 22 December 2026): a greeting, the days to her next race, a quote of the day (200 sports quotes in `apps/web/src/data/quotes.json`, one a day, the same for every rider), her season on one timeline (the races she is signed up for, team camps and meetings, and the days between her races), and the races she could still join, mandatory first, with Sign Up. She can withdraw from a race there too, under the Calendar's rules. From 18 December it shows the coming season. The season is a 3D road through a contour-line landscape (three.js; Kosta, 22 December 2026): distance along it is time, true to scale, each event is a light on its date with a label on a pole (amber mandatory, violet optional), a camp also lights the days it covers, and a small rider stands at today. Clicking a light, pole or label shows the event in the card at the bottom, whose Open Event button leads to its page; the arrows step from event to event. She zooms with the buttons, a double click, a pinch or Ctrl/⌘ + scroll, and drags to move along. Without WebGL she gets the list below. Under 960 px of content width the timeline runs from top to bottom.
- **Calendar:** the same events, detail pages and logistics as staff see. On events that take sign-ups she signs up with one tap, with no approval step, and can withdraw until the event's start date. She can add a short comment to her own entry, e.g. "1 free seat in my car from Leipzig".
- **Athlete events** (agreed with Kosta, 18 December 2026): she can propose her own event (Propose Event), so the squad organises itself in the one calendar. It is shown as "Rider-organised by" with her name, she is signed up for it, teammates sign up and comment as usual, and she edits or deletes it. It is never mandatory or on the website. When enough riders are interested, the coach can make it a team event (Make Team Event); its sign-ups stay and she can no longer edit it.
- **Kit** (agreed with Kosta, 22 December 2026): she chooses her team kit sizes, orders extra kit, and sees her total, the deadline and, once the round is confirmed, how to pay (Kit orders below).
- **My Profile:** her name and date of birth (read only), and her location and avatar, which she edits. Instagram was removed (Kosta, 18 December 2026).

No ratings, CA/PA, tests, training data, notes or other staff pages. Riders get accounts only by the coach's invite; sign-ups stay off. The public demo comes later.

**Calendar emails** (agreed with Kosta, 21 December 2026). Everyone with a login, riders and staff, gets an email when a team event is created, deleted or changed in a key detail. The key details are title, kind, dates, location and country, status (e.g. cancelled), mandatory, the description, and the logistics: hotel, arrival and departure, schedule, other information.

- **No email for:**
  - athlete events (but when the coach makes one a team event, that counts as created);
  - the website fields, the sign-up switch and the race category;
  - sign-ups and comments;
  - events whose end date had passed when the change was made (Leipzig time).
- **Timing:** an email goes about 10 minutes after the last change to that event.
  - Edits made in the meantime become one email: short fields show old → new; the description and logistics say added, updated or removed.
  - An event created and deleted in the meantime sends nothing.
  - The person who made the change gets no email.
- **Switch:** each person can switch the emails off (Email Me Calendar Changes: My Profile for riders, Settings for staff). Changes to mandatory events, mandatory before or after the change, reach everyone even with the switch off.
- **Sending:** through Resend from no-reply@prolog-cycling.com, one email per person so addresses are never shared, with a link to the event (or to the calendar for a deleted event). Resend's free plan allows 100 emails a day; a change that cannot be sent waits for the next run.

**Kit orders** (agreed with Kosta, 22 December 2026; full task in `docs/kit-orders-agent-guide.md`). Rules marked *default* are not confirmed by Kosta yet: they are built as written, and dates, prices and minimums are data, so a change needs no code.

- **Round.** All orders belong to one round, "Kit 2027". Its status moves forward only: open → closed → confirmed → ordered.
  - *Open:* riders create and change their orders.
  - *Closed:* starts by itself when the closing time passes, compared with the server clock on every write. Orders close on 29 December 2026 at 23:59 Leipzig time (the time is a *default*).
  - *Confirmed:* the coach has checked the minimums. Totals are final and payment details appear.
  - *Ordered:* the coach has placed the order with the suppliers. Only the payment status still changes.
  - The coach can move the closing time while the round is open or closed; moving a closed round to a later time reopens it and clears the choices for products below their minimum, so the coach decides again after closing (agreed with Kosta, 22 December 2026).
- **Products.** Prices are fixed per piece, entered by the coach, and exactly what the rider pays: the app adds nothing and shows no VAT line. Money is whole cents, shown as €40.00. An inactive product cannot be added; orders that already contain it keep it. Supplier purchase prices are never stored.
- **Participants.** The coach decides who takes part (14 people); not every athlete does. A participant is a rider, or a person entered by name only. Someone with a saved order cannot be removed (agreed with Kosta, 22 December 2026). Anyone else sees "You are not part of this kit order. Ask the coach." The coach enters orders for people without a login, and can enter or correct any order until the round is ordered.
- **An order.** One per participant per round, in two parts:
  - *Team kit:* free, exactly one of each: Reactive jersey, Vest Plus, X Print bibs, Vortex Dusk socks, Limar Air Atlas UAP helmet. She chooses the sizes, all of them before she can save.
  - *Extra kit:* optional, any active product including the team kit items, 1 to 10 pieces a line. Lines with the same product, size and leg length are merged.
  - Leg length is for the X Print bibs only: standard, +2, +4 or +6 cm, at no extra charge (*default*). The bib pad is K9 for everyone, with no choice shown (*default*).
  - Save Order saves everything or nothing; there are no drafts on the server. She can change her order until the round closes, then it is read only: "Orders closed on 29 December 2026. Ask the coach if something is wrong." (with the round's real date).
- **Price and total.** The server sets every price from the product table. Each extra line stores the unit price at the time of saving; a later price change does not alter it until the order is saved again. Amount due = sum of quantity × stored unit price over extra lines that are not cancelled.
- **Minimum quantities.** Pieces per product = team kit + extra pieces over all participants, sizes and leg lengths, shown as "OK", "Short by 3" or "No minimum set". Nothing is cancelled automatically: once the round has closed, the coach chooses Order Anyway or Cancel Extra Pieces for each product that is short (*default*), and the round cannot be confirmed before that. A product nobody ordered needs no decision. Cancelling affects the extra lines only: the rider still sees them as "Cancelled: not enough orders", and they leave her amount due and the supplier export.
- **Payment.** Extra kit only, by bank transfer within 14 days, counted from the order deadline: 12 January 2027, the same for everyone (*default*). There is no online payment.
  - Status, worked out from the data: Nothing to Pay (amount due 0); Not Final Yet (round open or closed); To Pay (confirmed or ordered, not paid, due date not passed); Overdue (after the due date, Leipzig time); Paid (marked by the coach).
  - Before confirmation the page says: "Please do not transfer money yet. We confirm the final amount after orders close." Afterwards a rider with an amount due sees the amount, due date, account holder, IBAN and the payment reference: KIT27 and her name.
  - Confirming is refused while account holder or IBAN is empty and anyone has an amount due.
  - Only the coach marks an order paid or undoes it; who and when is stored. A coach correction that changes the amount due on a paid order clears the paid mark and tells the coach.
  - Overdue is only a label, and unpaid orders do not block the supplier order; the coach sees a warning with the names before marking the round as ordered.
- **Coach overview.** Who has ordered (Ordered or Missing), pieces per product, size and leg length split into team kit and extra, and money per person with total due and total paid. Two CSV exports: the supplier export (product, size, leg length, pieces; no names, no prices, no cancelled lines; from closed) and the packing list (participant, product, size, leg length, pieces, team kit or extra).
- **Design preview** (agreed with Kosta, 22 December 2026). Her Kit page shows pictures of the kit design in general, not one per product: the supplier's drawings show other models than some products (a CX jersey for the Reactive, Absolute bibs for the X Print), and the page says that cut and details can differ. Without pictures the section is hidden and ordering works as before.
- **Not in this version:** online payment, emails and reminders, returns and exchanges, stock, several rounds at once in the UI, the public demo.

**Look and feel:** light theme for readability (agreed with Kosta, 19 November 2026; replaces the dark Espresso / Deep Blue / Champagne Gold theme): white cards on a soft lavender page, near-black ink text, Inter, one violet accent (#6250D6) for actions, selection and rider A, orange (#EB6834) for rider B, green (#1BAF7A) for rider C and yellow (#EDA100) for rider D in Compare (with legends, as yellow is below 3:1 on white); text keeps at least 5:1 contrast; chart series from the validated dataviz light palette (tokens in `apps/web/src/index.css`); rating colours from section 6. **Glass** is the default (agreed with Kosta, 18 December 2026): frosted, translucent panels (backdrop blur) over a backdrop carrying the PROLOG mark, in dark (espresso to deep blue, the mark in champagne gold; the default) or light (cream to lavender, the mark in violet and gold). Glass is always on, with no switch to turn it off; the top bar's Dark Mode button switches light and dark glass, remembered per browser (agreed with Kosta, 18 December 2026). The solid light theme described above is now only what a reduced-transparency system setting falls back to. A reduced-transparency system setting makes the panels opaque. The optical settings (blur 22 px, saturation 190 %, card 58 %, sidebar 42 %, background 22 %, specular rim 75 %; the amber glow on mandatory events went with the season strip layout, 21 December 2026) follow the glass reference Kosta shared and sit as `--glass-*` variables at the top of the theme in `index.css`.

## 13. Glossary and references

| Term | Meaning |
| --- | --- |
| CA | Current Ability: type-weighted mean of attribute ratings, 1–20 |
| PA | Potential Ability: projected CA at peak age, median with P10–P90 band |
| MMP | Mean maximal power for a duration in a time window |
| CTL / ATL / TSB | Fitness (42-day load average) / fatigue (7-day) / form (CTL − ATL) |
| eFTP | intervals.icu estimated FTP from its power model |
| CP, W′ | Critical power and work capacity above it |
| Durability | Power retained after accumulated work, measured at 10/20/30 kJ/kg |
| EF | Efficiency factor: NP ÷ average HR |
| Decoupling | Drift of power-to-HR ratio between first and second half of a ride |
| ln rMSSD | Natural log of the HRV measure rMSSD |
| VLamax | Maximal lactate production rate (INSCYD), mmol/L/s |
| FatMax | Power or rate at maximal fat oxidation |
| Training age | Years of structured training, entered per rider |
| \[prior\] / \[source\] | Coach-chosen assumption / published value |

**Sources**

- Mateo-March et al. 2022, record power profile of female pros, IJSPP 17(5):682–686 — [PubMed](https://pubmed.ncbi.nlm.nih.gov/35168197/)
- Mateo-March et al. 2025, sex differences in durability in pro cyclists, J Sci Med Sport 28(8):661–665
- Van Erp & Lamberts 2022, TOP5 vs NOT-TOP5 races in female pros, IJSPP — [Human Kinetics](https://journals.humankinetics.com/view/journals/ijspp/17/7/ijspp.2021-0488.xml)
- Leo et al. 2021, U23 vs pro power profiles, Tour of the Alps, IJSPP 16(8) — [ResearchGate](https://www.researchgate.net/publication/350545456_Power_Profiling_Workload_Characteristics_and_Race_Performance_of_U23_and_Professional_Cyclists_During_the_Multistage_Race_Tour_of_the_Alps)
- De Leeuw & Kholkine 2024, age and race performance in women's road cycling, IJPAS — [Taylor & Francis](https://www.tandfonline.com/doi/abs/10.1080/24748668.2023.2301208)
- Almquist et al., junior to senior development and durability, MSSE — [Ovid](https://www.ovid.com/jnls/acsm-msse/abstract/10.1249/mss.0000000000003232~development-of-cycling-performance-variables-and-durability?redirectionsource=fulltextview)
- Pastorio et al. 2026, sex differences in durability (lab), SJMSS — [Wiley](https://onlinelibrary.wiley.com/doi/10.1111/sms.70273)
- Plews et al., HRV monitoring with 7-day ln rMSSD — [Frontiers](https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2015.00343/full)
- ICO, conditions for processing special-category data — [ico.org.uk](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/special-category-data/what-are-the-conditions-for-processing/)
- intervals.icu API access and integration cookbook — [forum](https://forum.intervals.icu/t/api-access-to-intervals-icu/609), [cookbook](https://forum.intervals.icu/t/intervals-icu-api-integration-cookbook/80090), [data model](https://forum.intervals.icu/t/server-side-data-model-for-scripts/25781)
- Supabase, scheduling Edge Functions with pg\_cron — [docs](https://supabase.com/docs/guides/functions/schedule-functions)
- Drake JP, Finke A, Ferguson RA. Modelling human endurance: power laws vs critical power. Eur J Appl Physiol 2024;124(2):507–526.
- Karsten B, et al. Validity and reliability of critical power field testing. Eur J Appl Physiol 2015;115(1):197–204.
- Karsten B, et al. Relationship between the critical power test and a 20-min functional threshold power test in cycling. Front Physiol 2021;11:613151.
- Micheli L, et al. Factors influencing the proximity and agreement between critical power and maximal lactate steady state. PeerJ 2025;13:e19060.
- Mountjoy M, et al. 2023 IOC consensus statement on Relative Energy Deficiency in Sport (REDs). Br J Sports Med 2023;57(17):1073–1098.
- Padilla S, Mujika I, Cuesta G, Goiriena JJ. Level ground and uphill cycling ability in professional road cycling. Med Sci Sports Exerc 1999;31(6):878–885.
- Pallarés JG, et al. Field-derived maximal power output in cycling: an accurate indicator of maximal performance capacity? Int J Sports Physiol Perform 2022;17(11):1558–1564.
- Puchowicz MJ, Baker J, Clarke DC. Development and field validation of an omni-domain power-duration model. J Sports Sci 2020;38(7):801–813.
- Triska C, et al. Reliability of the parameters of the power-duration relationship using maximal effort time-trials under laboratory conditions. PLoS One 2017;12(12):e0189776.

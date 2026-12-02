# Data, Schedule and Body Weight

> Every number in the dashboard comes from three inputs: rides synced from intervals.icu, entries staff make, and the seed tables of benchmarks and priors. Most power numbers are per kilogram, so the body weight behind them matters.

[Metrics index](README.md) · Next: [Power Profile →](02-power-profile.md)

## Where the Numbers Come From

| Input         | What it holds                                                                                                                | Who supplies it                       | When                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ----------------------- |
| intervals.icu | rides and races, per-ride power curves, wellness (CTL, ATL, ramp rate, eFTP, weight), planned workouts and races             | riders' head units, via intervals.icu | nightly, 02:30 UTC      |
| Tests page    | INSCYD lab and field tests, measurements (weight, height, body fat), FTP and Critical Power tests                            | coach                                 | whenever a test is done |
| Settings      | rider profiles (date of birth, training age, cohort, type override), typical error per test metric, benchmark set and priors | coach                                 | as needed               |
| Seed tables   | `benchmark_points` (pro norms), `ca_weights` (CA weight matrix), `model_priors` (every other provisional number)             | coach, through Settings               | as needed               |

## When Numbers Update

The models run once a night, straight after the sync:

```mermaid
flowchart LR
  A[02:30 UTC<br/>sync-nightly] --> B[compute-durability<br/>rides over 2 h]
  B --> C[03:15 UTC<br/>refresh-derived]
  C --> D[cp60<br/>60-day CP, W′, FTP]
  C --> E[compute-ratings<br/>1–20 per attribute]
  E --> F[compute-ca<br/>type, CA, PA]
```

| Step                       | Reads                                                                                                                                           | Writes               |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `sync-nightly` (02:30 UTC) | intervals.icu: activities and wellness from the last 4 days, power curves (42 d, 84 d, season), planned workouts and races for the next 56 days | raw tables           |
| `compute-durability`       | per-second power of new rides over 2 hours                                                                                                      | `durability_efforts` |
| `cp60` (03:15 UTC)         | best power at 2–20 min over 60 days, power tests, body mass, the previous estimate                                                              | `rider_cp_estimates` |
| `compute-ratings`          | `power_profile(as_of)`, `durability_profile(as_of)`, latest lab VO2max, the active benchmark set                                                | `rider_ratings`      |
| `compute-ca`               | that day's ratings, `ca_weights`, `model_priors`, rider profiles                                                                                | `rider_ca_pa`        |

**What this means in practice**

- A ride done today shows up the next morning, after about 04:15 in Leipzig in winter (05:15 in summer).
- A lab test, measurement or rider profile entered during the day reaches the ratings, type, CA and PA at the next nightly run.
- A rating can change overnight without a new ride: an old best drops out of the 84-day window, a new body weight arrives, or the coach changes a prior.
- When a night fails, the runbook explains how to check it and re-run it ([runbook §4 and §9](../runbook.md)).

## Data Rules

- **Strava is skipped.** Rides that reach intervals.icu only through Strava come back mostly empty and their files cannot be downloaded. Riders should connect Garmin, Wahoo, Hammerhead or Zwift to intervals.icu directly ([runbook §7](../runbook.md)).
- **Excluded accounts.** Staff and test accounts listed in `app_settings.sync_excluded_athletes` are never stored.
- **History.** The nightly sync looks back 4 days. Older rides need a backfill (`backfill` function, 30-day chunks; [runbook §3](../runbook.md)).
- **Wellness scope.** Until the privacy documents are signed off, the sync keeps the training-load fields of wellness only: CTL, ATL, ramp rate, eFTP and weight (`app_settings.wellness_scope = 'training_load'`). That is why readiness is grey ([Readiness](10-readiness.md)).

## Body Weight and W/kg

### What It Tells You

W/kg is power divided by body mass. It decides climbing speed and is the unit every power benchmark uses, so almost every rating depends on a body weight.

```math
\text{W/kg} = \frac{\text{watts}}{\text{body mass (kg)}}
```

### Which Weight Is Used

For each effort, the dashboard takes the weight **nearest the effort date**, from any of three sources. On equally near days the more reliable source wins:

| Rank | Source                      | Entered by                                    |
| ---- | --------------------------- | --------------------------------------------- |
| 1    | `lab_tests.weight_kg`       | coach (INSCYD test)                           |
| 2    | `anthropometrics.weight_kg` | coach (Tests → Measurements)                  |
| 3    | `wellness.weight`           | rider, in intervals.icu or from a smart scale |

Power tests and weekly eFTP use the weight **on or before** that day instead.

> **Example.** A rider has a lab test on 3 November at 58.4 kg and a smart-scale reading on 9 November at 57.6 kg.
>
> - Best 20-min effort on 5 November: the lab test is 2 days away, the scale 4 days. Weight 58.4 kg.
> - Effort on 8 November: the scale is nearer (1 day). Weight 57.6 kg.
> - Effort on 6 November: both are 3 days away, so the lab test wins. Weight 58.4 kg.
>
> 250 W on 6 November is 250 ÷ 58.4 = **4.28 W/kg**.

### Without a Weight

No weight means no W/kg, so no W/kg rating, no rider type and no CA. Absolute watts are still shown, and the W view ranks them within the squad ([Ratings](03-ratings.md#squad-relative-mode-and-the-w-view)). The nightly reply counts these riders under `ratings.without_weight`.

### Who Sees Weight

Kilograms and body fat are visible to coach and medical staff only (knowledge base §11). Every other role sees W/kg. In the database, client roles have column grants that leave out kg and body fat; coach and medical read kg from `v_body_mass`.

## In the Code

- `power_profile(as_of)` and `body_mass_as_of()` SQL functions (migration `20261111174852`)
- `supabase/functions/sync-nightly`, `refresh-derived`, `compute-durability`, `compute-ratings`, `compute-ca`
- Knowledge base §3–5, §11

[Metrics index](README.md) · Next: [Power Profile →](02-power-profile.md)

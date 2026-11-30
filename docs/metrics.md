# Metrics: Formulas and Concepts

How the PROLOG Team Dashboard turns training data into ratings, rider types, Current Ability (CA), Potential Ability (PA), form and readiness. Every formula here is the one the code runs. The source file is named under each heading.

- **Source of truth for rules:** [`knowledge-base.md`](knowledge-base.md). If this file and the knowledge base disagree, the knowledge base wins.
- **Numbers marked _prior_** live in the seed tables (`benchmark_points`, `ca_weights`, `model_priors`), not in code. The values below are the v1 seed as of 30 November 2026. The coach can change them, and the in-app **Metrics Guide** always shows the current ones.
- **Formulas** live in `packages/metrics` (pure functions, 100% branch coverage). The nightly Edge Functions in `supabase/functions` only gather inputs and store results.

## Contents

1. [Pipeline and Schedule](#1-pipeline-and-schedule)
2. [Body Weight and W/kg](#2-body-weight-and-wkg)
3. [Power Profile](#3-power-profile)
4. [The 1–20 Rating Scale](#4-the-120-rating-scale)
5. [Squad-Relative Ratings and the W View](#5-squad-relative-ratings-and-the-w-view)
6. [Confidence and the 28-Day Change](#6-confidence-and-the-28-day-change)
7. [Durability](#7-durability)
8. [Physiology (Lab Tests)](#8-physiology-lab-tests)
9. [Rider Type](#9-rider-type)
10. [Current Ability (CA)](#10-current-ability-ca)
11. [Potential Ability (PA)](#11-potential-ability-pa)
12. [Training Load and Form](#12-training-load-and-form)
13. [Readiness](#13-readiness)
14. [FTP and Critical Power Tests](#14-ftp-and-critical-power-tests)
15. [Status: Built, Partial and Planned](#15-status-built-partial-and-planned)
16. [Open Questions](#16-open-questions)
17. [Glossary](#17-glossary)

---

## 1. Pipeline and Schedule

```
intervals.icu ──02:30 UTC──▶ sync-nightly ──▶ activities, wellness, power curves, planned events
                                   │
                                   ▼
                           compute-durability ──▶ durability_efforts (rides over 2 h)
                                   │
                    ──03:15 UTC──▶ refresh-derived
                                   ├─▶ cp60 ────────────▶ rider_cp_estimates (60-day CP, W′, FTP)
                                   ├─▶ compute-ratings ──▶ rider_ratings (1–20 per attribute)
                                   └─▶ compute-ca ──────▶ rider_ca_pa (type, CA, PA)

Coach entries (Tests, Settings) ──▶ lab_tests, anthropometrics, power_tests, rider_profiles
```

| Step                       | What it reads                                                                                                                                             | What it writes                                       |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `sync-nightly` (02:30 UTC) | intervals.icu: athletes, activities and wellness from the last 4 days, power curves (42 d, 84 d, season), planned workouts and races for the next 56 days | raw tables                                           |
| `compute-durability`       | per-second power streams of new rides over 2 hours                                                                                                        | best 1, 5 and 20 min power after 10, 20 and 30 kJ/kg |
| `cp60` (03:15 UTC)         | `ride_power_points` over 60 days at the fit durations, power tests, body mass, the previous valid estimate, `cp60.*` priors                               | `rider_cp_estimates` (§14.1)                         |
| `compute-ratings`          | `power_profile(as_of)`, `durability_profile(as_of)`, latest lab VO2max, active benchmark set                                                              | `rider_ratings`                                      |
| `compute-ca`               | the day's `rider_ratings`, `ca_weights`, `model_priors`, rider profiles                                                                                   | `rider_ca_pa`                                        |

**Data rules**

- Activities that reach intervals.icu only through **Strava** are skipped: they come back mostly empty and their files cannot be downloaded.
- Riders listed in `app_settings.sync_excluded_athletes` (staff and test accounts) are never stored.
- History older than the nightly 4-day window needs a backfill (`backfill` function, 30-day chunks).
- Wellness keeps training-load fields only (`app_settings.wellness_scope = 'training_load'`) until the privacy documents are signed off.

---

## 2. Body Weight and W/kg

_Source: `power_profile(as_of)` SQL (migration `20261111174852`), `body_mass_as_of()`._

```math
\text{W/kg} = \frac{\text{watts}}{\text{body mass (kg)}}
```

The body mass is the weight **nearest the effort date**, from any of three sources. On equally near days the more reliable source wins:

| Rank | Source                      | Entered by                                    |
| ---- | --------------------------- | --------------------------------------------- |
| 1    | `lab_tests.weight_kg`       | coach (INSCYD test)                           |
| 2    | `anthropometrics.weight_kg` | coach (Tests → Measurements)                  |
| 3    | `wellness.weight`           | rider, in intervals.icu or from a smart scale |

- Without any weight there is no W/kg. That means no W/kg rating, so no rider type and no CA. Absolute watts are still shown, and the W view rates them (section 5).
- Power tests and weekly eFTP use the body mass **on or before** that day.
- Kilograms and body fat are visible to coach and medical staff only. Client roles have column grants that exclude them. W/kg is visible to all staff.

---

## 3. Power Profile

_Source: `power_profile(as_of)` SQL._

Six durations, each the **best mean power** in a window ending on the as-of date, taken from the per-activity power curves:

| Attribute | Duration | Label            |
| --------- | -------- | ---------------- |
| `p5s`     | 5 s      | Sprint 5 s       |
| `p30s`    | 30 s     | Anaerobic 30 s   |
| `p1m`     | 60 s     | Punch 1 min      |
| `p5m`     | 300 s    | VO2 5 min        |
| `p20m`    | 1,200 s  | Threshold 20 min |
| `p60m`    | 3,600 s  | Endurance 60 min |

For each duration the profile keeps the best over 14 days, 42 days, 84 days and the season (from `app_settings.season_start`, 1 October 2026 for the 2027 season), in W and W/kg.

```math
\text{best}_{84d}(d) = \max_{\text{rides in the last 84 days}} \text{mean power over } d
```

- **Ratings use the 84-day best** (the current lens). The season curve is shown alongside on the rider profile.
- **Capacity freshness** = 14-day best ÷ 84-day best × 100 %. It is computed in the profile but not shown yet (section 15).
- Never rate intervals.icu eFTP against the 60-min benchmark. eFTP is an estimate; the benchmarks are measured maximal mean powers.

### 3.1 Capacity and Current Lenses

_Source: `capacityValue` in `packages/metrics/src/capacity.ts`; `power_profile.capacity_w` and `capacity_wkg`; `rider_ratings.capacity_value` and `capacity_rating`; priors `capacity.*` (KB §6; lens agreed with Kosta, 30 November 2026, numbers prior)._

| Lens     | Value                                                      | Used for                            |
| -------- | ---------------------------------------------------------- | ----------------------------------- |
| Current  | the 84-day best                                            | the ratings shown, rider type, CA   |
| Capacity | the best of the last 365 days, each ride discounted by age | PA and CA in 12 months (section 11) |

```math
\text{capacity}(d) = \max_{r \in 365\,\text{days}} v_r(d) \cdot \left(1 - \frac{k}{100}\right)^{\max\left(0,\ \lfloor (\text{asOf} - \text{date}_r - g)/7 \rfloor\right)}
\qquad k = 0.5,\ g = 84
```

- Computed in SQL by `power_profile` and in TypeScript by `capacityValue`; a pgTAP test runs the same fixture through both.
- The ratings job stores `capacity_value` = max(capacity in W/kg, current rated value), so it never drops below the current lens (an untested duration's curve value, §4.4, carries into capacity). `capacity_rating` rates it with the same benchmark. For durability and VO2max, capacity equals current.
- The pro norms are record values from 1–6 seasons of files (Mateo-March et al. 2022), so capacity is the closer match for long-term judgements.
- The rider profile shows capacity beside current in the Power panel ("cap."), with the tooltip "Best of the last year, discounted by age."

> **Example.** A 5.0 W/kg best from 210 days ago is 18 full weeks past the grace period: 5.0 × 0.995¹⁸ = **4.569**. With a current 84-day best of 4.6, capacity is **4.6**. A 4.9 W/kg best from 120 days ago (5 weeks) gives **4.779**.

---

## 4. The 1–20 Rating Scale

_Source: `packages/metrics/src/rating.ts`._

Every attribute is rated 1–20. **The female-pro mean rates 15**, and one standard deviation is worth 2.5 points. A benchmark (`benchmark_points`) uses one of two methods.

### 4.1 Z-score (sets with a mean and SD)

```math
\text{rating} = \operatorname{clamp}\!\left(15 + 2.5\cdot\frac{x-\mu}{\sigma},\ 1,\ 20\right)
```

So the pro mean rates 15, +2 SD rates 20 and −2 SD rates 10.

> **Example.** A 5 s best of 16.2 W/kg with μ = 15.3 and σ = 1.8:
> 15 + 2.5 × (16.2 − 15.3) ÷ 1.8 = **16.25**.

### 4.2 Anchors (sets without an SD)

The rating is interpolated linearly between anchor points (value → rating). Below the first anchor and above the last, the nearest segment's slope is extended. The result is clamped to 1–20.

```math
\text{rating} = \operatorname{clamp}\!\left(r_{lo} + (x - v_{lo})\cdot\frac{r_{hi}-r_{lo}}{v_{hi}-v_{lo}},\ 1,\ 20\right)
```

Here (v_lo, r_lo) and (v_hi, r_hi) are the anchors either side of x, or the first or last pair when x lies outside them.

> **Example.** A 20 min best of 4.40 W/kg with anchors 4.11 → 9 and 4.63 → 12:
> 9 + (4.40 − 4.11) × (12 − 9) ÷ (4.63 − 4.11) = **10.67**.

### 4.3 Benchmark Set "Female Pro + Coggan Provisional" (v1)

| Attribute  | Method  | Values                                                            | Basis                           |
| ---------- | ------- | ----------------------------------------------------------------- | ------------------------------- |
| 5 s        | z-score | μ 15.3, σ 1.8 W/kg                                                | source: Mateo-March et al. 2022 |
| 30 s       | z-score | μ 10.3, σ 1.1 W/kg (log-interpolated between 5 s and 60 s)        | _prior_                         |
| 1 min      | z-score | μ 8.4, σ 0.8 W/kg                                                 | source: Mateo-March et al. 2022 |
| 5 min      | anchors | 4.65 → 9, 5.20 → 12, 5.80 → 15 W/kg (Coggan band mids)            | _prior_                         |
| 20 min     | anchors | 4.11 → 9, 4.63 → 12, 5.11 → 15 W/kg (Coggan FTP band mids ÷ 0.95) | _prior_                         |
| 60 min     | z-score | μ 4.2, σ 0.4 W/kg                                                 | source: Mateo-March et al. 2022 |
| Durability | anchors | 85 → 9, 90 → 12, 95 → 15, 100 → 18 % retained                     | _prior_                         |
| VO2max     | anchors | 50 → 9, 57 → 12, 63 → 15, 70 → 18 mL/kg/min                       | _prior_                         |

**Colour bands** (`RatingChip`, `--rating-band-*` tokens): 1–5 red, 6–10 amber, 11–15 green, 16–20 teal. A colour-blind-safe palette can be switched on. Chips show whole numbers; the stored rating keeps its decimals.

### 4.4 Untested Durations

_Source: `ompdPower`, `fitOmpd`, `untestedDurations` in `packages/metrics/src/curve-model.ts`; `fitRiderCurves` in `supabase/functions/_shared/ratings.ts`; priors `curve.*` (KB §6, metrics v2)._

The ratings job fits an omni-domain power–duration curve (OmPD, Puchowicz, Baker & Clarke 2020) to each rider's 84-day best power at the grid durations (1 s to 60 min, `curve.grid_s`), with TCPmax = 1,800 s:

```math
P(t) = \frac{W'}{t}\left(1 - e^{-t\,(P_{\max} - \text{CP})/W'}\right) + \text{CP}
\;-\; \begin{cases} 0 & t \le \text{TCP}_{\max} \\ A \ln(t / \text{TCP}_{\max}) & t > \text{TCP}_{\max} \end{cases}
```

**Expectile fit** _(prior: τ = 0.9)_. The curve should follow the rider's best efforts, not her average ones:

```math
\text{loss} = \sum_i w_i \left(\frac{P_i - \hat P(t_i)}{P_i}\right)^2
\qquad
w_i = \begin{cases} \tau & P_i > \hat P(t_i) \\ 1 - \tau & \text{otherwise} \end{cases}
```

- Weights start at 0.5 and are recomputed six times, each followed by a refit.
- Parameters are searched on (ln CP, ln W′, ln(Pmax − CP), ln(1 + A)) with Nelder–Mead (initial step 0.1, at most 2,000 iterations, stop when the relative spread of the simplex losses is below 10⁻¹⁰). There is no randomness.
- Start values:
  - CP and W′ come from the envelope line over the 2–20 min points (§14.1). Without one, CP is 0.9 × the longest best up to 20 min and W′ is 15,000 J.
  - Pmax is 1.1 × the shortest best.
  - A is 0.
- A is fitted only when there is a point beyond TCPmax; otherwise A = 0 and longer durations are never flagged or given a curve value.
- Fewer than 5 points: no fit.

**Untested** _(prior: ratio 0.92)_. A rated duration d is untested when

```math
\text{best}_{84\text{d}}(d) < 0.92 \times \hat P(d)
```

It is then rated on the curve value instead of the best, in W/kg with the same body mass as the best effort, at **low confidence**, with a "Modelled" badge. `rider_ratings.value` keeps the 84-day best; `curve_value` holds the curve in W/kg for every power attribute with a fit; `modelled` marks the swap. The fitted Pmax is written to that day's `rider_cp_estimates.pmax_w`.

> **Example.** With CP 240 W, W′ 15,000 J, Pmax 900 W and A 15 W, the curve gives 832.4 W at 5 s. A 5-s best of 707.6 W is 85% of that, below 92%, so the sprint is rated on 832.4 W ÷ body mass, at low confidence.

---

## 5. Squad-Relative Ratings and the W View

_Source: `squadRatings`, `squadPercentiles` in `rating.ts`; `withWattRatings` in `apps/web/src/lib/rider.ts`._

A rider's place in the squad as a fraction, with ties sharing their average rank:

```math
\text{rank} = (\#\text{riders below}) + \frac{\#\text{riders tied (incl. self)} + 1}{2}
\qquad
p = \frac{\text{rank}-1}{n-1}
```

```math
\text{squad percentile} = 100\,p \qquad \text{squad rating} = 1 + 19\,p
```

- The weakest rider rates 1 and the strongest 20.
- With fewer than two riders there is no squad rating.
- Only riders in the **Squad** cohort are ranked. Prospects and alumni get no squad rating and never move anyone else's. A rider without a profile counts as Squad.

> **Example.** Five squad riders with 20-min powers of 200, 210, 210, 230 and 250 W:
> ranks 1, 2.5, 2.5, 4, 5 → p = 0, 0.375, 0.375, 0.75, 1 → squad ratings **1, 8.1, 8.1, 15.3, 20**.

**Where it is used**

| Use                                                   | Ranked value                                                                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Squad-relative mode (Settings toggle, per viewer)     | each attribute's value (W/kg, retained %, VO2max), from the stored `squad_rating`                                         |
| **W view** (W/kg \| W switch on W, Squad and Compare) | each power attribute's absolute 84-day watts, ranked in the browser. No body weight needed, no 28-day change, no pro mean |
| Rouleur/TT type bonus                                 | squad percentile of flat-equivalent 20-min W/kg (§5.1), section 9                                                         |

CA, PA and the stored W/kg ratings are the same in every view. Since metrics v2, Rouleur/TT's CA and PA shares no longer rank riders: they use the flat-ground index below.

### 5.1 Flat-Ground Index (Rouleur/TT)

_Source: `flatEquivalentWkg` in `packages/metrics/src/flat.ts`; `rider_ratings.flat_wkg` and `flat_rating`; priors `flat.mass_exponent` and `flat.reference_mass_kg` (KB §6, agreed with Kosta, 30 November 2026)._

Level-ground ability scales with power per kg^0.32 and climbing with W/kg (Padilla et al. 1999). The flat-equivalent W/kg is the W/kg a rider of the reference mass would need on the flat:

```math
\text{W/kg}_{\text{flat}} = \text{W/kg} \times \left(\frac{m}{m_{\text{ref}}}\right)^{1 - e}
\qquad e = 0.32\ \textit{(source)},\quad m_{\text{ref}} = 60\ \text{kg}\ \textit{(prior, to confirm)}
```

- Ranking W/kg_flat is the same as ranking W · kg^−0.32.
- The ratings job writes it for 20 and 60 min only, from the rated W/kg (the curve value when modelled, §4.4) and the body mass of the best effort. `flat_rating` rates it with the same W/kg benchmark points.
- It depends on the rider alone, so removing another rider never changes her CA.

> **Example.** 52 kg at 4.40 W/kg → 4.40 × (52/60)^0.68 = **3.992**; 60 kg at 4.20 → **4.200**; 70 kg at 3.80 → **4.220**. The lightest rider has the highest W/kg but the lowest flat-equivalent value.

---

## 6. Confidence and the 28-Day Change

_Source: `power_profile(as_of)` SQL; `compute-ratings`; `apps/web/src/data/real-ratings.ts`._

**Power confidence**

```math
\text{confidence} =
\begin{cases}
\text{high} & \text{if } \#\{\text{days in 84 d with an effort} \ge 0.95 \times \text{best}_{84d}\} \ge 3 \\
\text{low} & \text{otherwise}
\end{cases}
```

The comparison uses W/kg when the effort has a body weight, otherwise watts.

| Attribute           | Confidence                                                   |
| ------------------- | ------------------------------------------------------------ |
| Power (6 durations) | rule above                                                   |
| Durability          | always **low** for now (agreed with Kosta, 23 November 2026) |
| VO2max (lab)        | high                                                         |

A low-confidence chip is drawn hatched and counts at **50 % weight in CA** (section 10).

**28-day change arrow**

```math
\Delta_{28} = \operatorname{round}(\text{rating}_{\text{today}}) - \operatorname{round}(\text{rating}_{\text{28 days ago}})
```

Whole numbers are compared because that is what the chips show. There is no arrow without a rating 28 days ago.

Since metrics v2 the arrow shows only when |Δ₂₈| ≥ 2 _(prior: `ratings.change_arrow_min`)_: one point on the 20-min scale is about 4 % of power, close to effort-to-effort variation. The exact change (unrounded) stays in the tooltip. _Source: `changeArrow` in `packages/metrics/src/rating.ts`; `ChangeArrow` in `apps/web/src/components/change-arrow.tsx`._

> **Example.** Rounded change +1 → no arrow; +2 → ↑; −3 → ↓.

---

## 7. Durability

_Source: `bestPowerAfterWork`, `retainedPct` in `packages/metrics/src/durability.ts`; `compute-durability`; `durability_profile(as_of)` SQL; `compute-ratings`._

Durability is how much fresh power a rider still has after accumulated work.

**Step 1: efforts after work** (rides over 2 hours with a per-second power stream)

```math
J(s) = \sum_{i < s} P_i \qquad
\text{start}(k) = \min\{\, s : J(s) \ge k \cdot m \cdot 1000 \,\}
```

Here P_i is the power in second i (a gap counts as 0 W), m is the body mass nearest the ride date and k is a work bucket in kJ/kg. An effort counts for bucket k when it starts at or after start(k). For each k ∈ {10, 20, 30} kJ/kg and duration d ∈ {1, 5, 20} min, the job stores the best mean power over d starting at or after start(k).

> **Example.** For a 60 kg rider, 20 kJ/kg = 1,200 kJ. Only efforts that start after the first 1,200 kJ of the ride count for that bucket.

**Step 2: retained % over 84 days**

```math
\text{retained}(k, d) = \min\!\left(100,\ 100 \cdot \frac{\max_{84d} \text{power after } k \text{ over } d}{\text{best}_{84d}(d)}\right)
```

**Step 3: the rated value**

```math
\text{durability} = \operatorname{mean}\{\text{retained}(k,d) : k \in \{20, 30\},\ d \in \{5\text{ min}, 20\text{ min}\},\ \text{present}\}
```

It is rated with the durability anchors (section 4.3) and stored as low confidence.

> **Example.** Fresh 5 min best 300 W; best 5 min after 20 kJ/kg 270 W → retained **90 %**.

**Caveat.** Training rides rarely end in a maximal effort, so retained % tends to understate durability. That is why it counts at half weight for now. How durability is measured and shown is under review (section 16).

---

## 8. Physiology (Lab Tests)

_Source: `lab_tests`; `isMeaningfulChange` in `packages/metrics/src/lab.ts`._

| Metric              | Unit      | Rated                      | Use                                   |
| ------------------- | --------- | -------------------------- | ------------------------------------- |
| VO2max              | mL/kg/min | yes, anchors (section 4.3) | 5 % of CA                             |
| VLamax              | mmol/L/s  | no                         | Sprinter bonus when ≥ 0.6 (section 9) |
| FatMax, CarbMax, AT | W, g/h    | no                         | shown and tracked                     |

- Data comes from INSCYD only: lab tests (`inscyd_lab`) and field tests (`inscyd_ppd_field`, marked "modelled"). Entered manually on the Tests page.
- The rating uses the **latest** VO2max on or before the as-of date.

**Meaningful change** between two tests:

```math
\text{meaningful} = |\Delta| > \text{typical error (Settings)}
```

There is no verdict while no typical error is set.

---

## 9. Rider Type

_Source: `riderTypeProbs`, `shapeVector`, `primaryRiderType` in `packages/metrics/src/rider-type.ts`; `compute-ca`._

The type comes from the **shape** of the power profile, not its level. It needs all six power ratings (5 s … 60 min); until a rider has them she has no type and no CA.

**Step 1: shape vector**

```math
s_j = r_j - \bar{r}, \qquad \bar{r} = \tfrac{1}{6}\textstyle\sum_{j=1}^{6} r_j
```

**Step 2: score against each prototype** _(prior)_

```math
\text{score}_t = -\sum_{j=1}^{6} (s_j - \pi_{t,j})^2 + b_t
```

| Type        | Prototype π (5 s, 30 s, 1 min, 5 min, 20 min, 60 min) | Bonus b                                                     |
| ----------- | ----------------------------------------------------- | ----------------------------------------------------------- |
| Sprinter    | +3, +2, +1, −1, −2, −3                                | +0.5 if lab VLamax ≥ 0.6 mmol/L/s                           |
| Puncheur    | 0, +1, +2, +1, −1, −2                                 | —                                                           |
| Climber     | −3, −2, −1, +1, +2.5, +2                              | — (body-mass bonus removed, 30 November 2026)               |
| Rouleur/TT  | −1, −1, −1, 0, +1.5, +2                               | +0.5 if flat-equivalent 20-min W/kg ≥ squad 60th percentile |
| All-Rounder | 0, 0, 0, 0, 0, 0                                      | —                                                           |

A bonus whose input is missing (no lab test, no flat-equivalent W/kg) is 0. Rider type reads no body mass: a weight threshold would work as a weight target (REDs risk, IOC consensus 2023), and the W/kg shape already carries climbing ability.

**Step 3: probabilities**

```math
P(t) = \frac{e^{\text{score}_t/\tau}}{\sum_{u} e^{\text{score}_u/\tau}}, \qquad \tau = 4 \ \textit{(prior)}
```

**Primary type** = the most likely type (ties go to the earlier type in the table), or the **override** from Settings. An override sets the primary type, and CA then uses that type's weights at 100 %. The stored `type_probs` stay as computed.

---

## 10. Current Ability (CA)

_Source: `currentAbility`, `caOnFmScale`, `caStars` in `packages/metrics/src/ca.ts`; `compute-ca`._

CA is a confidence-weighted mean of the ratings, with attribute weights blended by the type probabilities:

```math
w_i = \sum_{t} P(t)\, W_{t,i}
\qquad
\text{CA} = \frac{\sum_i w_i\, c_i\, r_i}{\sum_i w_i\, c_i}
\qquad
c_i = \begin{cases} 1.0 & \text{high} \\ 0.5 & \text{low} \end{cases}
```

- With an override, P = 1 for the chosen type and 0 for the others.
- An attribute without a rating (e.g. no lab test) drops out and the remaining weights renormalise.
- For **Rouleur/TT**, the 20 and 60-min shares use the **flat rating** (`flat_rating`, §5.1); every other type's share uses the W/kg rating.

**Weights W (per cent, each type sums to 100)** _(prior, agreed with Kosta)_

| Attribute    | Sprinter | Puncheur | Climber | Rouleur/TT      | All-Rounder |
| ------------ | -------- | -------- | ------- | --------------- | ----------- |
| 5 s          | 25       | 10       | 0       | 5               | 8           |
| 30 s         | 15       | 10       | 5       | 5               | 8           |
| 1 min        | 15       | 20       | 5       | 5               | 12          |
| 5 min        | 5        | 20       | 20      | 10              | 15          |
| 20 min       | 5        | 5        | 25      | 25 (flat index) | 15          |
| 60 min       | 5        | 5        | 15      | 20 (flat index) | 12          |
| Durability   | 25       | 25       | 25      | 25              | 25          |
| VO2max (lab) | 5        | 5        | 5       | 5               | 5           |

Durability is fixed at 25 % by a database check.

> **Example.** A rider overridden to Climber, ratings 5 s 8, 30 s 9, 1 min 10, 5 min 13, 20 min 14, 60 min 13, durability 11 (low), no lab test:
>
> |           | 5 s | 30 s | 1 min | 5 min | 20 min | 60 min | Dur.            |
> | --------- | --- | ---- | ----- | ----- | ------ | ------ | --------------- |
> | w · c     | 0   | 5    | 5     | 20    | 25     | 15     | 25 × 0.5 = 12.5 |
> | w · c · r | 0   | 45   | 50    | 260   | 350    | 195    | 137.5           |
>
> CA = 1,037.5 ÷ 82.5 = **12.6**. VO2max drops out.

**Display**

```math
\text{FM scale} = \operatorname{round}(10 \cdot \text{CA}) \qquad
\text{stars} = \frac{\operatorname{round}(2 \cdot \text{CA}/4)}{2}
```

The example shows as 12.6, as 126 on the FM scale and as 3 stars. CA is recalculated nightly, with its history kept in `rider_ca_pa`.

---

## 11. Potential Ability (PA)

_Source: `potentialAbility`, `annualChange`, `paSeed` in `packages/metrics/src/pa.ts`; `supabase/functions/_shared/pa.ts`; `compute-ca`._

PA is the CA a rider is projected to reach at her **peak age**: the median (P50) and a P10–P90 band from **1,000 seeded Monte Carlo draws**. It is never shown as a single number. It needs a date of birth and a training age.

**Inputs**

- Exact age: days since birth ÷ 365.25.
- Training age: the years entered at entry plus the years since entry.
- The **capacity** values (section 3.1), with today's ratings and confidence. The CA floor stays today's CA. Since metrics v2, `model_version` is `v3`.
- The CA type weights.

### 11.1 Per Draw

```math
g_0 = \tilde{g}_0 \cdot e^{\sigma z_1}, \quad \sigma = \ln(1.5)
\qquad
\text{peak} = \sum_t P(t)\,\text{peak}_t + 1.5\, z_2
\qquad
\kappa = e^{0.4\, z_3}
```

Here z₁, z₂ and z₃ are standard normal (Box–Muller from a mulberry32 stream), g̃₀ = 0.10 is the median and the peak-age noise SD is 1.5 years. κ is the draw's **cap factor** _(prior: `cap.log_sd` 0.4, metrics v2)_, shared by every attribute in the draw.

**Annual change** of an attribute in the year starting at age a, with training age t:

```math
\Delta(a, t) = g_0 \cdot e^{-0.35\, t} \cdot m \cdot f(a)
```

Here m is the duration multiplier and f the age factor:

```math
f(a) =
\begin{cases}
1 & a \le \text{peak} - 3 \\
1 - 0.7 \cdot \dfrac{a - (\text{peak}-3)}{3} & \text{peak} - 3 < a \le \text{peak} \\
0.3 \cdot \left(1 - \dfrac{a - \text{peak}}{2}\right) & \text{peak} < a < \text{peak} + 2 \\
0 & \text{otherwise}
\end{cases}
```

From age 31, once f = 0 (at or after peak + 2), every attribute **declines** by 0.75 % a year instead: Δ = −0.0075.

> **Example.** Training age 1, g₀ = 0.10, m = 1 (5 or 20 min), well before peak:
> 0.10 × e^(−0.35) ≈ **7 %** a year. Training age 4 gives ≈ 2.5 %, and 8 or more gives ≤ 0.6 %.

**Growth to the peak.** Over Y = max(1, peak − age) years (a final part-year counts pro rata), capped at the drawn cap:

```math
G = \min\!\left(\prod_{y=0}^{\lceil Y \rceil - 1} \bigl(1 + \Delta(a+y,\, t+y)\cdot \min(1, Y-y)\bigr),\ 1 + \text{cap}\cdot\kappa\right)
```

The caps below are the medians. Drawing them per simulation keeps the band widening as training age falls; with a fixed cap most young riders' draws ended on it and the band narrowed again.

**Durations, multipliers and caps** _(prior)_

| Attribute          | Multiplier m | Median cap on total gain |
| ------------------ | ------------ | ------------------------ |
| 5 s                | 0.3          | +8 %                     |
| 30 s               | 0.5          | +12 %                    |
| 1 min              | 0.7          | +12 %                    |
| 5 min              | 1.0          | +20 %                    |
| 20 min             | 1.0          | +20 %                    |
| 60 min             | 1.1          | +20 %                    |
| Post-fatigue power | 1.3          | +20 %                    |
| VO2max             | 0.8          | +10 %                    |

**Durability** grows as a ratio of two growth factors. Fresh power grows with the mean of the 5 and 20-min multipliers, post-fatigue power with 1.3:

```math
\text{retained}' = \min\!\left(\text{retained}\cdot\frac{G_{\text{post}}}{G_{\text{fresh}}},\ \max(100, \text{retained})\right)
```

**Projected CA of the draw.**

1. Every projected value is rated with the active benchmark set.
2. A Rouleur/TT's projected 20 and 60-min W/kg is also rated on the flat-ground index with her body mass held constant: projected W/kg × (flat_wkg ÷ the W/kg it came from), rated with the same benchmark. PA no longer depends on other riders.
3. CA is computed with the current type weights (section 10).
4. Modifiers are added:
   - +0.5 if the lab VO2max rating ≥ 5-min rating + 2.
   - +0.5 if training age < 3 years **and** current CA ≥ 13.

```math
\text{PA}_{\text{draw}} = \max\bigl(\text{CA}_{\text{now}},\ \min(20,\ \text{CA}_{\text{proj}} + \text{modifiers})\bigr)
```

### 11.2 Outputs

```math
\text{PA}_{P10},\ \text{PA}_{P50},\ \text{PA}_{P90} = \text{quantiles of } \{\text{PA}_{\text{draw}}\}
```

Quantiles are interpolated linearly between order statistics. The same draws are also run **one year ahead** with neither the CA floor nor the modifiers. Their median is `ca_12m_p50` ("CA in 12 months"), so declines after 31 stay visible.

**Reproducibility.** The seed is FNV-1a of `athlete_id|as_of`, so the same rider on the same day always gets the same band. `model_version` and `seed` are stored with each row.

**Peak ages** _(prior; the Sprinter and All-Rounder values have a published source)_: Sprinter 28.7, All-Rounder 27.0, Climber 27.0, Puncheur 27.5, Rouleur/TT 28.5.

**Recalibration** (planned, TODO 7.8): after each season, g̃₀ is updated by shrinkage with weight n ÷ (n + 20), where n is the number of rider-seasons.

---

## 12. Training Load and Form

_Source: `projectLoad` in `packages/metrics/src/load.ts`; intervals.icu wellness; `v_eftp_weekly`._

**CTL, ATL and TSB** come from intervals.icu wellness (`ctl`, `atl`). They are exponentially weighted averages of daily training load. The dashboard's own projection uses the same update, which matches intervals.icu to within 10⁻⁵:

```math
\text{CTL}_d = \text{CTL}_{d-1} + (L_d - \text{CTL}_{d-1})\,(1 - e^{-1/42})
\qquad
\text{ATL}_d = \text{ATL}_{d-1} + (L_d - \text{ATL}_{d-1})\,(1 - e^{-1/7})
```

```math
\text{TSB} = \text{CTL} - \text{ATL}
```

| Metric          | Definition                                                                                                                                                              |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CTL ("fitness") | 42-day weighted load                                                                                                                                                    |
| ATL ("fatigue") | 7-day weighted load                                                                                                                                                     |
| TSB ("form")    | CTL − ATL. Negative means tired, positive means fresh                                                                                                                   |
| Ramp rate       | intervals.icu `rampRate`: CTL change per week                                                                                                                           |
| eFTP            | intervals.icu estimated FTP (Ride): the latest value of each week (Monday start) over 26 weeks, in W and in W/kg with the body mass that day. A trend only, never rated |
| Indoor share    | rides marked as trainer ÷ all rides in the last 84 days                                                                                                                 |

---

## 13. Readiness

_Source: `lnRmssdStats` in `hrv.ts`, `normaliseWellness` in `wellness.ts`; readiness priors in `model_priors`._

> **Live status.** The rules below are defined, and the HRV statistics and wellness normalisation are implemented. But the live dashboard shows every readiness light **grey** while wellness beyond training load is not collected (until the privacy sign-off).

**HRV** (ln rMSSD, morning readings from one source per rider)

```math
x_i = \ln(\text{rMSSD}_i)
\qquad
\bar{x}_{7} = \operatorname{mean}_{7d}(x)
\qquad
\mu_{60},\ \sigma_{60} = \operatorname{mean},\ \operatorname{SD}_{60d}(x)
```

```math
z_7 = \frac{\bar{x}_7 - \mu_{60}}{\sigma_{60}}
\qquad
\text{CV}_7 = 100 \cdot \frac{\operatorname{SD}_{7d}(x)}{\bar{x}_7}
```

- Both windows end on the as-of date, and the 60-day baseline includes the last 7 days.
- SDs are sample SDs and need two readings.
- Raw rMSSD is never compared between riders; cross-rider views use z₇.

**Wellness composite.** Each subjective field is mapped to 0–1 (1 = best), then the fields are averaged:

```math
\text{normalised} = \frac{\text{worst} - \text{value}}{\text{worst} - \text{best}}
```

| Field                           | Best | Worst |
| ------------------------------- | ---- | ----- |
| Sleep quality, mood, motivation | 1    | 4     |
| Soreness, fatigue, stress       | 0    | 4     |
| Injury                          | 1    | 4     |

**Traffic light** _(prior)_

| Marker             | In band when                            |
| ------------------ | --------------------------------------- |
| HRV                | 7-day ln rMSSD within baseline ± 0.5 SD |
| Resting HR         | ≤ baseline + 5 bpm                      |
| Wellness composite | ≥ its 60-day mean − 1 SD                |
| Sleep              | ≥ 6.5 h                                 |

- Every marker is optional. A marker counts only with at least **3 readings in the last 7 days**; one that does not count is left out, never guessed.
- **Green:** all counted markers in band.
- **Amber:** one counted marker out.
- **Red:** 2 or more counted markers out for 2 or more consecutive days.
- **Grey:** no marker counts ("No readiness data").
- ACWR is information only, never an alert.

---

## 14. FTP and Critical Power Tests

_Source: `ftpFrom20Min`, `criticalPower` in `packages/metrics/src/power-test.ts`; `power_tests`, `v_power_tests`._

**Classic FTP test**

```math
\text{FTP} = 0.95 \times \bar{P}_{20\,\text{min}} \qquad \textit{(prior, Allen \& Coggan)}
```

**Critical Power**: the 2-parameter linear work–time model, fitted by least squares over 2–4 maximal efforts of 2–20 minutes, each a different length:

```math
W_k = \bar{P}_k\, t_k = W' + \text{CP}\cdot t_k
```

```math
\text{CP} = \frac{\sum (t_k-\bar{t})(W_k-\bar{W})}{\sum (t_k-\bar{t})^2}
\qquad
W' = \bar{W} - \text{CP}\cdot\bar{t}
\qquad
R^2 = \frac{S_{tW}^2}{S_{tt}\,S_{WW}}\ (\text{3 or more efforts})
```

- No valid result when CP ≤ 0 or W′ ≤ 0, e.g. a longer effort at higher power.
- With two efforts the line fits exactly, so there is no R².

> **Example.** 3 min at 300 W and 12 min at 240 W: work 54,000 J and 172,800 J.
> CP = (172,800 − 54,000) ÷ (720 − 180) = **220 W**; W′ = 54,000 − 220 × 180 = **14.4 kJ**.

Results are **shown and tracked only**. They do not enter ratings, rider type, CA or PA, which use the power curves. A change between tests of the same kind is meaningful only above the typical error set for FTP or CP.

### 14.1 60-Day CP and FTP Estimate

_Source: `envelopeLine`, `modelledPower`, `ftpFromModel`, `estimateCp60` in `packages/metrics/src/cp-model.ts`; priors `cp60.*` and `ftp.factor_20min` (KB §10, metrics v2)._

The same work–time model as the CP test, fitted to training data instead of entered efforts. The points are the best power at each fit duration (120, 180, 240, 300, 420, 600, 720, 900 and 1200 s) over rides, races and power tests in the **60 days** ending on the as-of day, one best per duration.

**Envelope line.** Training efforts are lower bounds of what a rider can do, so least squares would run low. The line lies on or above every point instead, with the smallest total gap:

```math
\min_{\text{CP},\,W'} \sum_d \left(W' + \text{CP}\cdot t_d - P_d\, t_d\right)
\quad\text{subject to}\quad
W' + \text{CP}\cdot t_d \ge P_d\, t_d \ \text{for every } d
```

The optimum has two unknowns, so it passes through two points ("touching" points): every pair with different durations is tried, and lines with CP ≤ 0 or W′ ≤ 0 are skipped. Ties go to the wider duration span, then to the earlier pair.

**FTP** for zones and load:

```math
\text{FTP} = f \times \left(\text{CP} + \frac{W'}{1200}\right) \qquad f = \texttt{ftp.factor\_20min} = 0.95
```

**Gates** _(prior)_. All must pass:

| Gate                | Rule                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Span                | one touching point at ≤ 300 s and one at ≥ 600 s                                                                                       |
| Distinct activities | the two touching points come from at least 2 different activities                                                                      |
| Plausibility        | CP 2.0–6.0 W/kg and W′ 80–450 J/kg, using the body mass on the as-of day; skipped without a body mass, which caps confidence at medium |

**Status and confidence**

| Status         | When                                                                                 | Confidence                                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ok`           | gates pass                                                                           | high with a maximal effort in the window (race, power test, or intervals.icu `icu_max_wbal_depletion` ≥ 0.9 × `icu_rolling_w_prime`) and a body mass; otherwise medium |
| `needs_review` | gates pass, but CP differs by more than 8% from a valid estimate at most 14 days old | as for `ok`; values still shown                                                                                                                                        |
| `fallback`     | gates fail, a previous valid estimate exists, at most 6 full weeks old               | low                                                                                                                                                                    |
| `stale`        | as `fallback`, more than 6 full weeks old: prompt to schedule a CP check             | low                                                                                                                                                                    |
| `none`         | gates fail and no previous estimate                                                  | none                                                                                                                                                                   |

**Fallback decay**, with w full weeks since the last valid estimate:

```math
\text{CP}_{\text{now}} = \text{CP}_{\text{last}} \times \left(1 - \frac{0.5}{100}\right)^{w}
```

W′ is carried over and FTP recomputed from the decayed CP.

> **Example.** Points built from CP 240 W and W′ 15,000 J at 180, 300, 720 and 1200 s (323.33, 290.00, 260.83 and 252.50 W), plus submaximal efforts at 240 s (272.25 W) and 600 s (246.45 W). The envelope runs through the four maximal points; the widest pair (180 s and 1200 s) sets it: **CP 240 W, W′ 15.0 kJ, FTP 0.95 × 252.5 = 239.9 W**. Fallback: from a last valid CP of 250 W, three full weeks with no passing fit give 250 × 0.995³ = 246.3 W (`fallback`); after seven weeks the estimate is `stale`.

The estimate is **shown and tracked only**: it does not enter ratings, rider type, CA or PA. W′ is the weak parameter (test–retest CV about 8%), so it is shown, never rated; 60-min power is never read off the CP line, as hyperbolic models overpredict long durations.

---

## 15. Status: Built, Partial and Planned

| Area                                                     | Status                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------ |
| Power profile, ratings, confidence, 28-day change        | built                                                                    |
| Squad-relative mode, W view                              | built                                                                    |
| Durability (efforts, retained %, rating)                 | built; nightly job looks back 4 days, older rides need a backfill        |
| Rider type, CA                                           | built                                                                    |
| PA Monte Carlo, CA in 12 months                          | built                                                                    |
| FTP and CP tests                                         | built                                                                    |
| CTL/ATL/TSB, ramp rate, weekly eFTP                      | built (from intervals.icu)                                               |
| HRV statistics, wellness normalisation                   | built in `packages/metrics`; not fed on live until wellness is collected |
| Readiness light                                          | rules defined; live shows grey                                           |
| Capacity freshness (14 d ÷ 84 d)                         | computed in `power_profile`, not shown                                   |
| Efficiency (EF on Z2 rides, decoupling)                  | planned (TODO 5.4)                                                       |
| Consistency (compliance, intensity distribution)         | planned (TODO 5.5)                                                       |
| Load projection (TSB fan to race day, × 0.8 / 1.0 / 1.2) | planned (TODO 7.5); `projectLoad` exists                                 |
| Capacity forecast (8-week trend, 80 % interval)          | planned (TODO 7.6)                                                       |
| Model audit, season recalibration                        | planned (TODO 7.7, 7.8)                                                  |

---

## 16. Open Questions

From [`TODO.md`](TODO.md); each needs a decision from Kosta before the model changes.

- **Durability measure.** Retained % from training rides understates durability. How should it be measured and shown?
- **How often young riders' draws end on the cap.** With `cap.log_sd` 0.4 the band widens for the youngest riders again, but for an 18-year-old with training age 0 most draws still end on their (drawn) cap: about 83 % for 5 min (89 % with a fixed cap), 65 % for 5 s, 96 % for VO2max. The build guide expected under half; a wider spread or higher median caps would be needed for that.
- **Reference mass for the flat-ground index.** 60 kg for now; confirm, or use the benchmark population's mean body mass.
- **Readiness minimum.** Whether ≥ 3 readings in 7 days fits every marker, not just HRV.
- **HRV method.** One morning chest-strap method for the squad; overnight watch HRV is not comparable.

---

## 17. Glossary

| Term            | Meaning                                                                      |
| --------------- | ---------------------------------------------------------------------------- |
| MMP             | Maximal mean power: the best average power over a duration                   |
| W/kg            | Power per kilogram of body mass                                              |
| W′              | Work capacity above Critical Power, in kJ                                    |
| CP              | Critical Power: the highest power sustainable without drawing down W′        |
| FTP             | Functional threshold power; here 95 % of a 20-min all-out effort             |
| eFTP            | intervals.icu's estimated FTP from recent rides                              |
| CTL / ATL / TSB | Chronic and acute training load, and their difference (form)                 |
| rMSSD           | Root mean square of successive heartbeat differences, an HRV measure         |
| CA / PA         | Current Ability / Potential Ability, after Football Manager                  |
| Prior           | A provisional assumption kept in a seed table and recalibrated on squad data |
| Squad cohort    | Riders ranked in squad-relative views; prospects and alumni are not          |

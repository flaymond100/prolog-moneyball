# Potential Ability (PA)

> The CA a rider is projected to reach at their peak age. It is a range, not a promise: the median (P50) with a P10–P90 band from 1,000 simulated careers. **PA is never shown as a single number.**

[Metrics index](README.md) · [← Current Ability (CA)](07-current-ability.md) · Next: [Training Load and Form →](09-training-load.md)

**Where you see it:** Rider profile header (PA band bar and "CA in 12 months"); Squad → General (Potential Ability (P50)); Scatter.

## How to Read It

PA is written as **"PA 14.3 (13.4–15.4)"**:

| Part | Meaning                                                              |
| ---- | -------------------------------------------------------------------- |
| 14.3 | the median projection (P50): half the simulated careers end above it |
| 13.4 | P10: only 1 in 10 simulated careers ends below it                    |
| 15.4 | P90: only 1 in 10 ends above it                                      |

- **A wide band** means an uncertain future: a young rider with few years of structured training could develop a lot or very little.
- **A narrow band close to CA** means little room left: an experienced rider at or past their peak age.
- **PA is never below today's CA.** For riders past their peak, PA equals CA, and "CA in 12 months" shows the decline.
- **PA needs a date of birth and a training age** in Settings → Rider Profiles. Without them there is no band.
- **The model is provisional.** No published model gives women's annual gains by training age, so every number below is a _prior_, to be recalibrated on squad data after each season.

## Example

> The rider from [Current Ability](07-current-ability.md#example) (CA 12.34, All-Rounder-leaning, VO2max 12.5) at different ages and training ages, with the same power profile:
>
> | Age | Training age | PA (P50, P10–P90)    | CA in 12 months | Reading                                                          |
> | --- | ------------ | -------------------- | --------------- | ---------------------------------------------------------------- |
> | 19  | 0.5 years    | **15.2** (14.2–16.8) | 13.9            | young and untrained: large gains, wide band                      |
> | 23  | 2 years      | **14.3** (13.4–15.4) | 13.2            | still developing                                                 |
> | 23  | 6 years      | **12.9** (12.6–13.3) | 12.6            | same age, but most of the easy gains are already made            |
> | 29  | 8 years      | **12.3** (12.3–12.4) | 12.3            | at peak + 2 for an all-rounder: no growth left                   |
> | 32  | 10 years     | **12.3** (12.3–12.3) | **12.2**        | past 31: PA stays at CA, CA in 12 months shows the 0.75% decline |
>
> Raising this rider's 5-min **capacity** from 5.00 to 5.10 W/kg (a stronger best from earlier in the year) moves the 23-year-old's PA from 14.3 to 14.4.

## What Drives PA

**Training age matters more than age.** The expected yearly gain falls fast with years of structured training:

| Training age                                | 0   | 1    | 2    | 3    | 4    | 6    | 8      |
| ------------------------------------------- | --- | ---- | ---- | ---- | ---- | ---- | ------ |
| Gain per year, 5–20 min power (before peak) | 10% | 7.0% | 5.0% | 3.5% | 2.5% | 1.2% | ≤ 0.6% |

**Then age.** Gains run at full rate until 3 years before the peak age, taper to 30% at the peak, and stop 2 years after it. From 31, every attribute declines by 0.75% a year.

**Short efforts grow less.** Sprint power grows at 0.3 × the rate of 5–20 min power, 60-min power at 1.1 ×.

**Each simulated career is different.** Each draw picks its own gain rate (median 10%, roughly ±50%), its own peak age (±1.5 years) and its own ceiling on total gains.

## How It Is Calculated

### Inputs

- Exact age: days since birth ÷ 365.25.
- Training age: the years entered at entry plus the years since entry.
- The **capacity** values of every attribute ([Power Profile](02-power-profile.md#current-and-capacity-lenses)), with today's ratings and confidence. The CA floor stays today's CA.
- The type probabilities and CA weights ([CA](07-current-ability.md)).

### Per Draw

```math
g_0 = \tilde{g}_0 \cdot e^{\sigma z_1}, \quad \sigma = \ln(1.5)
\qquad
\text{peak} = \sum_t P(t)\,\text{peak}_t + 1.5\, z_2
\qquad
\kappa = e^{0.4\, z_3}
```

z₁, z₂ and z₃ are standard normal (Box–Muller from a mulberry32 stream), g̃₀ = 0.10 is the median gain, the peak-age noise SD is 1.5 years and κ is the draw's **cap factor**, shared by every attribute in the draw.

**Annual change** of an attribute in the year starting at age a, with training age t:

```math
\Delta(a, t) = g_0 \cdot e^{-0.35\, t} \cdot m \cdot f(a)
```

m is the duration multiplier (table below) and f the age factor:

```math
f(a) =
\begin{cases}
1 & a \le \text{peak} - 3 \\
1 - 0.7 \cdot \dfrac{a - (\text{peak}-3)}{3} & \text{peak} - 3 < a \le \text{peak} \\
0.3 \cdot \left(1 - \dfrac{a - \text{peak}}{2}\right) & \text{peak} < a < \text{peak} + 2 \\
0 & \text{otherwise}
\end{cases}
```

From age 31, once f = 0, every attribute declines by 0.75% a year instead: Δ = −0.0075.

**Growth to the peak.** Over Y = max(1, peak − age) years (a final part-year counts pro rata), capped at the drawn cap:

```math
G = \min\!\left(\prod_{y=0}^{\lceil Y \rceil - 1} \bigl(1 + \Delta(a+y,\, t+y)\cdot \min(1, Y-y)\bigr),\ 1 + \text{cap}\cdot\kappa\right)
```

Drawing the cap per simulation keeps the band widening as training age falls; with a fixed cap most young riders' draws ended on it and the band narrowed again.

| Attribute          | Multiplier m | Median cap on total gain |
| ------------------ | ------------ | ------------------------ |
| 5 s                | 0.3          | +8%                      |
| 30 s               | 0.5          | +12%                     |
| 1 min              | 0.7          | +12%                     |
| 5 min              | 1.0          | +20%                     |
| 20 min             | 1.0          | +20%                     |
| 60 min             | 1.1          | +20%                     |
| Post-fatigue power | 1.3          | +20%                     |
| VO2max             | 0.8          | +10%                     |

**Durability** grows as a ratio: fresh power grows with the mean of the 5 and 20-min multipliers, post-fatigue power with 1.3.

```math
\text{retained}' = \min\!\left(\text{retained}\cdot\frac{G_{\text{post}}}{G_{\text{fresh}}},\ \max(100, \text{retained})\right)
```

### Projected CA of a Draw

1. Every projected value is rated with the active benchmark set.
2. A Rouleur/TT share of projected 20 and 60-min W/kg is rated on the flat-ground index with body mass held constant: projected W/kg × (flat_wkg ÷ the W/kg it came from). PA never depends on other riders.
3. CA is computed with the current type weights.
4. Modifiers are added (below).

```math
\text{PA}_{\text{draw}} = \max\bigl(\text{CA}_{\text{now}},\ \min(20,\ \text{CA}_{\text{proj}} + \text{modifiers})\bigr)
```

### Modifiers

- **+0.5** if the lab VO2max rating ≥ the 5-min rating + 2: a big engine not yet showing in power.
- **+0.5** if training age < 3 years **and** current CA ≥ 13: a young, already strong rider.

### Outputs

```math
\text{PA}_{P10},\ \text{PA}_{P50},\ \text{PA}_{P90} = \text{quantiles of } \{\text{PA}_{\text{draw}}\}
```

Quantiles are interpolated linearly between order statistics.

### CA in 12 Months

The same draws run **one year ahead**, with neither the CA floor nor the modifiers. Their median is `ca_12m_p50`. It can be below today's CA, so declines after 31 stay visible.

### Reproducibility

The seed is FNV-1a of `athlete_id|as_of`, so the same rider on the same day always gets the same band. `model_version` (`v3` since metrics v2) and `seed` are stored with each row.

**Peak ages** _(prior; Sprinter and All-Rounder have a published source)_: Sprinter 28.7, Puncheur 27.5, Climber 27.0, Rouleur/TT 28.5, All-Rounder 27.0.

**Recalibration** (planned, TODO 7.8): after each season, g̃₀ is updated by shrinkage with weight n ÷ (n + 20), where n is the number of rider-seasons, and the change is logged in `model_priors` history.

## Limits

- Every number here is a prior until the first recalibration.
- For the youngest riders, many draws still end on their drawn cap ([Open Questions](13-reference.md#open-questions)).
- PA projects the current power profile forward. It cannot see technique, tactics, race craft or motivation.

## Settings and Priors

Coach only (Settings → PA Priors): `pa.draws`, `gain.g0_median`, `gain.g0_sigma_factor`, `gain.decay`, `peak_age.*`, `peak_age.noise_sd`, `taper.*`, `multiplier.*`, `cap.*` (including `cap.log_sd` and `cap.durability_retained_max`), `modifier.*`.

## In the Code

- `packages/metrics/src/pa.ts` (`potentialAbility`, `annualChange`, `paSeed`)
- `supabase/functions/_shared/pa.ts` (`paAttributes`, priors); `compute-ca`
- Knowledge base §8

[Metrics index](README.md) · [← Current Ability (CA)](07-current-ability.md) · Next: [Training Load and Form →](09-training-load.md)

# The 1–20 Rating Scale

> Every attribute is rated from 1 to 20, after the Football Manager scale. **A rating of 15 is the mean of female professional riders.** Higher is better.

[Metrics index](README.md) · [← Power Profile](02-power-profile.md) · Next: [Durability →](04-durability.md)

**Where you see it:** every rating chip, in the Rider profile, Squad, Compare and Scatter.

## How to Read a Rating

| Rating | Chip colour | Meaning                                    |
| ------ | ----------- | ------------------------------------------ |
| 16–20  | teal        | above the female-pro mean                  |
| 11–15  | green       | approaching or at the female-pro mean      |
| 6–10   | amber       | development level: well below the pro mean |
| 1–5    | red         | far below the pro mean                     |

For attributes rated on a z-score (5 s, 30 s, 1 min, 60 min), every 2.5 points is one standard deviation of the pro population: 15 is the pro mean, 12.5 is one SD below it, 10 is two SD below, 17.5 and 20 are one and two SD above.

**What a rating takes.** The value needed for a rating with the v1 benchmark set:

| Attribute        | Rating 10 | Rating 12 | Rating 15 | Rating 18    |
| ---------------- | --------- | --------- | --------- | ------------ |
| Sprint 5 s       | 11.7 W/kg | 13.1 W/kg | 15.3 W/kg | 17.5 W/kg    |
| Anaerobic 30 s   | 8.1 W/kg  | 9.0 W/kg  | 10.3 W/kg | 11.6 W/kg    |
| Punch 1 min      | 6.8 W/kg  | 7.4 W/kg  | 8.4 W/kg  | 9.4 W/kg     |
| VO2 5 min        | 4.83 W/kg | 5.20 W/kg | 5.80 W/kg | 6.40 W/kg    |
| Threshold 20 min | 4.28 W/kg | 4.63 W/kg | 5.11 W/kg | 5.59 W/kg    |
| Endurance 60 min | 3.40 W/kg | 3.72 W/kg | 4.20 W/kg | 4.68 W/kg    |
| Durability       | 86.7%     | 90%       | 95%       | 100%         |
| VO2max (lab)     | 52.3      | 57        | 63        | 70 mL/kg/min |

**Where our squad sits.** The squad's average FTP is about 4.1 W/kg, so a typical 20-min best is about 4.1 ÷ 0.95 = 4.32 W/kg, which rates **about 10**. Expect most squad ratings to sit below 15: a 15 marks a rider at the female-pro mean for that attribute.

**How big is a point?** On the 20-min scale near 4.4 W/kg, one point is 0.17 W/kg, about **4% of power**. That is close to normal effort-to-effort variation, so a one-point difference between two riders or two months is not a real difference on its own.

**Comparing durations within one rider.** The 5 and 20-min benchmarks are provisional anchors from Coggan's power-profile bands; 5 s, 1 min and 60 min use female-pro data; 30 s is interpolated. The bases differ, so the same rider can rate a few points higher on one duration than its neighbour. A rider who holds 4.32 W/kg for 20 minutes and 4.1 W/kg for 60 minutes rates **10.2** on 20 min and **14.4** on 60 min. Compare riders on the same attribute; read gaps between durations with care.

## Chips

| What you see     | Meaning                                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------- |
| Whole number     | the stored rating rounded; the stored value keeps its decimals                                                  |
| Hatched chip     | low confidence: counts at half weight in CA ([Power Profile](02-power-profile.md#confidence))                   |
| "Modelled" badge | rated on the fitted curve, not a best effort ([Power Profile](02-power-profile.md#untested-durations-modelled)) |
| ↑ or ↓ arrow     | the rating moved by 2 or more whole points in 28 days (below)                                                   |

Colours come from the `--rating-band-*` tokens. A colour-blind-safe palette is built in (`data-palette="colour-blind"`); the developer preview at `#/dev/palette` shows both.

## How a Value Becomes a Rating

Each benchmark in `benchmark_points` uses one of two methods.

### Z-Score (Benchmarks With a Mean and SD)

```math
\text{rating} = \operatorname{clamp}\!\left(15 + 2.5\cdot\frac{x-\mu}{\sigma},\ 1,\ 20\right)
```

> **Example.** A 5-s best of 16.2 W/kg, with μ = 15.3 and σ = 1.8:
> 15 + 2.5 × (16.2 − 15.3) ÷ 1.8 = **16.25**, shown as 16.

### Anchors (Benchmarks Without an SD)

The rating is interpolated in a straight line between anchor points (value → rating). Below the first anchor and above the last, the nearest segment's slope is extended. The result is clamped to 1–20.

```math
\text{rating} = \operatorname{clamp}\!\left(r_{lo} + (x - v_{lo})\cdot\frac{r_{hi}-r_{lo}}{v_{hi}-v_{lo}},\ 1,\ 20\right)
```

Here (v_lo, r_lo) and (v_hi, r_hi) are the anchors either side of x, or the first or last pair when x lies outside them.

> **Example.** A 20-min best of 4.40 W/kg, between the anchors 4.11 → 9 and 4.63 → 12:
> 9 + (4.40 − 4.11) × (12 − 9) ÷ (4.63 − 4.11) = **10.67**, shown as 11.

### Benchmark Set "Female Pro + Coggan Provisional" (v1)

| Attribute  | Method  | Values                                                            | Basis                             |
| ---------- | ------- | ----------------------------------------------------------------- | --------------------------------- |
| 5 s        | z-score | μ 15.3, σ 1.8 W/kg                                                | _source:_ Mateo-March et al. 2022 |
| 30 s       | z-score | μ 10.3, σ 1.1 W/kg (log-interpolated between 5 s and 60 s)        | _prior_                           |
| 1 min      | z-score | μ 8.4, σ 0.8 W/kg                                                 | _source:_ Mateo-March et al. 2022 |
| 5 min      | anchors | 4.65 → 9, 5.20 → 12, 5.80 → 15 W/kg (Coggan band mids)            | _prior_                           |
| 20 min     | anchors | 4.11 → 9, 4.63 → 12, 5.11 → 15 W/kg (Coggan FTP band mids ÷ 0.95) | _prior_                           |
| 60 min     | z-score | μ 4.2, σ 0.4 W/kg                                                 | _source:_ Mateo-March et al. 2022 |
| Durability | anchors | 85 → 9, 90 → 12, 95 → 15, 100 → 18 % retained                     | _prior_                           |
| VO2max     | anchors | 50 → 9, 57 → 12, 63 → 15, 70 → 18 mL/kg/min                       | _prior_                           |

Each rating row stores its benchmark set. Ratings from two sets are never mixed on one scale.

## 28-Day Change Arrow

**What it tells you.** Whether an attribute has really moved over the last four weeks.

**How to read it.** ↑ or ↓ appears only when the whole-number rating changed by **2 or more** points (_prior:_ `ratings.change_arrow_min`). A one-point change is within normal variation, so it gets no arrow. Hover for the exact, unrounded change. No arrow also means there was no rating 28 days ago.

```math
\Delta_{28} = \operatorname{round}(\text{rating}_{\text{today}}) - \operatorname{round}(\text{rating}_{\text{28 days ago}})
```

> **Example.** Rounded change +1 → no arrow. +2 → ↑. −3 → ↓.

## Squad-Relative Mode and the W View

The normal ratings compare a rider with professionals. Two other views compare riders with each other.

| View                    | Switch                                    | What it ranks                                  | Use it to answer                                                    |
| ----------------------- | ----------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------- |
| Pro benchmark (default) | —                                         | W/kg, retained %, VO2max against the pro norms | How good is this rider by pro standards?                            |
| Squad-relative mode     | Settings toggle, per viewer; header badge | each attribute's value within the squad        | Who is our best at each duration?                                   |
| W view                  | W/kg \| W switch on W (Squad, Compare)    | each power attribute's absolute 84-day watts   | Who produces the most raw power, e.g. on the flat or in a lead-out? |

**How it is calculated.** A rider's place in the squad as a fraction, with ties sharing their average rank:

```math
\text{rank} = (\#\text{riders below}) + \frac{\#\text{riders tied (incl. self)} + 1}{2}
\qquad
p = \frac{\text{rank}-1}{n-1}
\qquad
\text{squad rating} = 1 + 19\,p
```

> **Example.** Five squad riders with 20-min powers of 200, 210, 210, 230 and 250 W:
>
> | Power | Rank | p     | Squad rating |
> | ----- | ---- | ----- | ------------ |
> | 200 W | 1    | 0     | **1**        |
> | 210 W | 2.5  | 0.375 | **8.1**      |
> | 210 W | 2.5  | 0.375 | **8.1**      |
> | 230 W | 4    | 0.75  | **15.25**    |
> | 250 W | 5    | 1     | **20**       |

- The weakest rider always rates 1 and the strongest 20, however close they are. A squad rating says nothing about the size of the gap.
- With fewer than two riders there is no squad rating.
- Only riders in the **Squad** cohort are ranked. Prospects and alumni get no squad rating and never move anyone else's. A rider without a profile counts as Squad.
- The W view needs no body weight, so riders without one are rated too. It has no 28-day arrow and no pro mean.
- In the W view, the Compare radar shows each rider's watts as a percentage of the squad best for that duration, with the watts in the tooltip. A radar of squad ranks would only show the order, and the squad mean and best of ranks would sit at the same points for every squad.
- CA, PA and the stored W/kg ratings are the same in every view.

## Rules

- Compare maximal mean power with maximal mean power. Never rate intervals.icu eFTP against the 60-min benchmark.
- Never mix benchmark sets on one scale.

## Settings and Priors

`benchmark_points` (Settings → Benchmark Set), `ratings.change_arrow_min`.

## In the Code

- `packages/metrics/src/rating.ts` (`ratingFromZ`, `ratingFromAnchors`, `ratingFromBenchmark`, `squadRatings`, `squadPercentiles`, `changeArrow`)
- `apps/web/src/components/rating-chip.tsx`, `change-arrow.tsx`; `apps/web/src/lib/rider.ts` (`withWattRatings`)
- Knowledge base §6

[Metrics index](README.md) · [← Power Profile](02-power-profile.md) · Next: [Durability →](04-durability.md)

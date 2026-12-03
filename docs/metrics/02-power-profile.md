# Power Profile

> A rider's best average power over six durations, from a 5-second sprint to a 60-minute effort. It is the raw material for the power ratings, the rider type and most of CA.

[Metrics index](README.md) · [← Data, Schedule and Body Weight](01-data-and-body-weight.md) · Next: [The 1–20 Rating Scale →](03-ratings.md)

**Where you see it:** Rider profile → Power panel and Power–Duration Curve; Squad → Power; Compare (radar and table); Scatter.

## What It Tells You

Each duration stands for a different kind of race effort:

| Attribute | Duration | Label            | In a race                                            |
| --------- | -------- | ---------------- | ---------------------------------------------------- |
| `p5s`     | 5 s      | Sprint 5 s       | the final kick of a sprint                           |
| `p30s`    | 30 s     | Anaerobic 30 s   | a long sprint, closing a gap, a short steep ramp     |
| `p1m`     | 60 s     | Punch 1 min      | attacks and short, steep climbs                      |
| `p5m`     | 300 s    | VO2 5 min        | climbs of a few minutes, bridging across to a group  |
| `p20m`    | 1,200 s  | Threshold 20 min | long climbs and time trials                          |
| `p60m`    | 3,600 s  | Endurance 60 min | sustained efforts: long climbs, breakaways, long TTs |

Each value is the **best mean power** over that duration in a window ending today, shown in W and W/kg.

## Windows

| Window   | Use                                                                                                   |
| -------- | ----------------------------------------------------------------------------------------------------- |
| 14 days  | capacity freshness (computed, not shown yet)                                                          |
| 42 days  | shown on the Power–Duration Curve                                                                     |
| 84 days  | **the ratings**, rider type and CA (the "current" lens)                                               |
| Season   | shown alongside on the rider profile; starts on `app_settings.season_start` (1 October 2026 for 2027) |
| 365 days | the "capacity" lens behind PA (below)                                                                 |

The 84-day window is long enough to include a block of hard efforts and short enough to reflect current fitness. A best older than 84 days drops out of the ratings, so a rating can fall when nothing new has happened.

## Current and Capacity Lenses

| Lens     | Value                                                      | Used for                          |
| -------- | ---------------------------------------------------------- | --------------------------------- |
| Current  | the 84-day best                                            | the ratings shown, rider type, CA |
| Capacity | the best of the last 365 days, each ride discounted by age | PA and "CA in 12 months"          |

**Why two lenses.** The pro norms are record values from one to six seasons of files (Mateo-March et al. 2022). A rider's best from five months ago still says something about what they can do; it just says less as it ages. Capacity keeps it, discounted by 0.5% per full week once it is more than 84 days old, and never below the current value. The rider profile shows capacity beside current in the Power panel as "cap." with the tooltip "Best of the last year, discounted by age."

> **Examples** (5-min W/kg):
>
> | Best effort                         | Weeks past 84 days | Discounted value     | Capacity                    |
> | ----------------------------------- | ------------------ | -------------------- | --------------------------- |
> | 5.0 W/kg, 210 days ago; current 4.6 | 18                 | 5.0 × 0.995¹⁸ = 4.57 | **4.6** (current is higher) |
> | 4.9 W/kg, 120 days ago              | 5                  | 4.9 × 0.995⁵ = 4.78  | **4.78**                    |
> | 5.2 W/kg, 300 days ago              | 30                 | 5.2 × 0.995³⁰ = 4.47 | **4.47**                    |

```math
\text{capacity}(d) = \max_{r \in 365\,\text{days}} v_r(d) \cdot \left(1 - \frac{k}{100}\right)^{\max\left(0,\ \lfloor (\text{asOf} - \text{date}_r - g)/7 \rfloor\right)}
\qquad k = 0.5,\ g = 84 \ \textit{(prior)}
```

The ratings job stores `capacity_value` = max(capacity in W/kg, current rated value), and `capacity_rating` rates it with the same benchmark. For durability and VO2max, capacity equals current.

## Confidence

A best is only as good as the effort behind it. A power rating is **high confidence** when at least 3 different days in the 84-day window reach 95% of that window's best; otherwise **low**.

```math
\text{confidence} =
\begin{cases}
\text{high} & \text{if } \#\{\text{days in 84 d with an effort} \ge 0.95 \times \text{best}_{84d}\} \ge 3 \\
\text{low} & \text{otherwise}
\end{cases}
```

The comparison uses W/kg when the effort has a body weight, otherwise watts.

> **Example.** A rider's 20-min best is 250 W, so the bar is 237.5 W. If 240 W and 238 W on two other days are the only other efforts above it, that is 3 days: **high**. If only the 250 W day reaches it, the rating is **low**: one good day, which could be a tailwind or a one-off.

**How to read it.** A low-confidence chip is drawn hatched and counts at **half weight in CA**. It does not mean the rating is wrong, only that it rests on one or two efforts. Plan a maximal effort at that duration (a test, a race, a hard interval session) to firm it up.

## Untested Durations ("Modelled")

**What it tells you.** A rider who has not gone all out at a duration lately has a best that undersells them. A sprinter who never sprints in training would rate low on 5 s for the wrong reason. The dashboard spots this by fitting a power–duration curve to all the rider's bests and checking each one against it.

**How to read it.** A chip with a **"Modelled"** badge is rated on the fitted curve instead of the best effort, at low confidence. It is an estimate of what the rider could do, not a measured value. The fix is a maximal effort at that duration.

> **Example.** A rider's curve gives 832.4 W at 5 s (CP 240 W, W′ 15,000 J, Pmax 900 W). The 5-s best is 707.6 W, which is 85% of the curve, below the 92% bar. The sprint is rated on 832.4 W ÷ body mass, at low confidence, with a "Modelled" badge.

**How it is calculated.** The ratings job fits an omni-domain power–duration curve (OmPD, Puchowicz, Baker & Clarke 2020) to each rider's 84-day bests at the grid durations (1 s to 60 min, `curve.grid_s`), with TCPmax = 1,800 s:

```math
P(t) = \frac{W'}{t}\left(1 - e^{-t\,(P_{\max} - \text{CP})/W'}\right) + \text{CP}
\;-\; \begin{cases} 0 & t \le \text{TCP}_{\max} \\ A \ln(t / \text{TCP}_{\max}) & t > \text{TCP}_{\max} \end{cases}
```

The fit leans towards the rider's best efforts rather than their average ones (expectile fit, τ = 0.9 _prior_):

```math
\text{loss} = \sum_i w_i \left(\frac{P_i - \hat P(t_i)}{P_i}\right)^2
\qquad
w_i = \begin{cases} \tau & P_i > \hat P(t_i) \\ 1 - \tau & \text{otherwise} \end{cases}
```

- Weights start at 0.5 and are recomputed six times, each followed by a refit.
- Parameters are searched on (ln CP, ln W′, ln(Pmax − CP), ln(1 + A)) with Nelder–Mead (initial step 0.1, at most 2,000 iterations, stop when the relative spread of the simplex losses is below 10⁻¹⁰). There is no randomness.
- Start values: CP and W′ from the envelope line over the 2–20 min points ([Threshold](11-threshold.md#60-day-cp-and-ftp-estimate)); without one, CP is 0.9 × the longest best up to 20 min and W′ is 15,000 J. Pmax is 1.1 × the shortest best. A is 0.
- A is fitted only when there is a point beyond TCPmax; otherwise A = 0 and longer durations are never flagged.
- Fewer than 5 points: no fit.

A rated duration d is **untested** when

```math
\text{best}_{84\text{d}}(d) < 0.92 \times \hat P(d) \qquad \textit{(prior: curve.untested\_ratio)}
```

It is then rated on the curve value in W/kg, with the same body mass as the best effort. `rider_ratings.value` keeps the 84-day best; `curve_value` holds the curve value for every power attribute with a fit; `modelled` marks the swap. The fitted Pmax is written to that day's `rider_cp_estimates.pmax_w`.

## Capacity Freshness

14-day best ÷ 84-day best × 100%. It shows whether a rider has recently been near their best. It is computed in `power_profile` but not shown yet ([Reference](13-reference.md#build-status)).

## Limits

- **Training data understates ability.** Bests from training are lower bounds; races and tests fix that (Pallarés et al. 2022). A rider with few hard sessions will look weaker than they are, which is what confidence and "Modelled" flag.
- **Never rate eFTP against the 60-min benchmark.** eFTP is an estimate; the benchmarks are measured maximal mean powers.
- **Power meter differences.** A rider who changes power meter can step up or down by a few per cent overnight. Treat a sudden change across every duration with suspicion.

## Settings and Priors

`curve.grid_s`, `curve.tcp_max_s` (_source_), `curve.expectile_tau`, `curve.untested_ratio`, `capacity.window_days`, `capacity.grace_days`, `capacity.decay_pct_per_week`, `app_settings.season_start`.

## In the Code

- `power_profile(as_of)` SQL (capacity in `capacity_w`, `capacity_wkg`)
- `packages/metrics/src/capacity.ts` (`capacityValue`), `curve-model.ts` (`ompdPower`, `fitOmpd`, `untestedDurations`)
- `supabase/functions/_shared/ratings.ts` (`fitRiderCurves`), `compute-ratings`
- Knowledge base §6

[Metrics index](README.md) · [← Data, Schedule and Body Weight](01-data-and-body-weight.md) · Next: [The 1–20 Rating Scale →](03-ratings.md)

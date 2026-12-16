# Threshold: FTP and Critical Power

> The power a rider can sustain for a long time, used to set training zones and load. The dashboard has three ways to get it: an FTP test, a Critical Power test, and a nightly estimate from training data. All three are **shown and tracked only**: they never change ratings, rider type, CA or PA, which use the power curves.

[Metrics index](README.md) · [← Readiness](10-readiness.md) · Next: [Worked Example →](12-worked-example.md)

**Where you see it:** Rider profile → Threshold (60-Day Model); Tests → Power Tests, Change Between Tests.

## Which Number Is Which

| Number                 | Where it comes from             | Use it for                                                    |
| ---------------------- | ------------------------------- | ------------------------------------------------------------- |
| **FTP (60-day model)** | the nightly estimate below      | zones and load between tests: the team's working FTP          |
| FTP (20-min test)      | 0.95 × a 20-min all-out effort  | a quick check; compare with earlier 20-min tests only         |
| CP and W′ (test)       | 2–4 maximal efforts of 2–20 min | the most direct measure of threshold and of the work above it |
| eFTP                   | intervals.icu's model           | a trend line; shown on the Threshold card for comparison      |
| AT (lab)               | INSCYD                          | the lab's view; overlaid against eFTP                         |

**CP and FTP are not interchangeable** (Karsten et al. 2021). Compare a test only with earlier tests of the same kind.

**CP** (Critical Power) is the highest power the rider can sustain without steadily using up their anaerobic reserve. **W′** ("W prime") is the size of that reserve, in kJ: the work they can do above CP before they have to ease off. A rider with a big W′ can make more and longer surges above threshold.

## FTP Test

```math
\text{FTP} = 0.95 \times \bar{P}_{20\,\text{min}} \qquad \textit{(prior: ftp.factor\_20min, Allen \& Coggan)}
```

> **Example.** A 20-min all-out test at 260 W gives FTP = 0.95 × 260 = **247 W**.

## Critical Power Test

2–4 maximal efforts of 2–20 minutes, each a different length (for example 3 and 12 minutes). The work done in each effort lies on a straight line against its duration:

```math
W_k = \bar{P}_k\, t_k = W' + \text{CP}\cdot t_k
```

The line is fitted by least squares:

```math
\text{CP} = \frac{\sum (t_k-\bar{t})(W_k-\bar{W})}{\sum (t_k-\bar{t})^2}
\qquad
W' = \bar{W} - \text{CP}\cdot\bar{t}
\qquad
R^2 = \frac{S_{tW}^2}{S_{tt}\,S_{WW}}\ (\text{3 or more efforts})
```

> **Example, two efforts.** 3 min at 300 W and 12 min at 240 W: work 54,000 J and 172,800 J.
> CP = (172,800 − 54,000) ÷ (720 − 180) = **220 W**; W′ = 54,000 − 220 × 180 = **14.4 kJ**. Two points fit a line exactly, so there is no R².

> **Example, three efforts.** Add 7 min at 262 W: CP = **219.6 W**, W′ = **15.7 kJ**, R² = **0.999**. An R² well below that suggests one effort was not truly all-out.

- No valid result when CP ≤ 0 or W′ ≤ 0, for example a longer effort at higher power than a shorter one.
- **Plausibility warning** _(prior, the same bounds as the 60-day estimate)_: with a body mass on the test day, a result with W′ outside 80–450 J/kg or CP outside 2.0–6.0 W/kg is saved and shown, with a warning to consider a retest. A W′ that low usually means the short effort was not all-out; that high, the long one.

> **Example, a short effort that was not all-out.** 3 min at 251 W and 12 min at 246 W for a 60 kg rider: CP = (177,120 − 45,180) ÷ 540 = **244.3 W** (4.07 W/kg), W′ = 45,180 − 244.3 × 180 = **1.2 kJ** (20 J/kg). W′ is far below 80 J/kg, so the Tests page warns: the 3-min effort was probably not all-out.

### Tests Saved Automatically

A rider does not have to report the numbers. Each night, a ride counts as a CP test when it is paired in intervals.icu with a planned workout named **CP Test Day**, or when the rider has put **#cptest** in its name (within 3 days of the ride). The test is saved with the ride's best 3-min and 12-min power, worked out from its power stream, and shows an **Auto** badge on the Power Tests timeline.

- One test per rider and day: a test the coach has already entered for that day wins, and a deleted auto test does not come back.
- Rides that match but give no test are listed under **Test Rides Not Saved** with the reason (no power data, too short for a 12-min effort, efforts that give no valid CP, …).
- The best 3 minutes of the ride are not always the 3-min effort: if the rider held back in it, a stretch of the 12-min effort can be higher. The plausibility warning then usually flags W′ as too low.

- A change between tests of the same kind is meaningful only above the typical error the coach sets for FTP or CP (Settings → Typical Error per Test Metric).
- W/kg uses the body mass on or before the test day.

## 60-Day CP and FTP Estimate

**What it tells you.** A threshold that keeps itself up to date between tests, worked out every night from the last 60 days of rides, races and power tests.

**How to read the card.**

| Status shown    | Meaning                                                                                                                                  | Confidence     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| (none)          | the checks pass; values are current                                                                                                      | high or medium |
| Needs Review    | the checks pass, but CP moved more than 8% from an estimate at most 14 days old. Values still shown; check for a bad file or a real jump | high or medium |
| Carried Forward | the checks fail this time; the last valid CP is carried, reduced by 0.5% per full week                                                   | low            |
| Stale           | carried forward for more than 6 full weeks: schedule a CP check (3 + 12 min all-out, or the INSCYD PPD efforts)                          | low            |
| No Estimate     | the checks fail and there was never a valid estimate: not enough maximal efforts in the last 60 days                                     | none           |

**High confidence** needs a maximal effort in the window: a race, a power test, or a ride where intervals.icu saw W′ nearly emptied (`icu_max_wbal_depletion` ≥ 0.9 × `icu_rolling_w_prime`), plus a body weight. Otherwise **medium**.

### How It Is Calculated

The points are the best power at each fit duration (120, 180, 240, 300, 420, 600, 720, 900 and 1,200 s) over the 60 days, one best per duration.

**Envelope line.** Training efforts are lower bounds of what a rider can do, so an ordinary least-squares line would run low. Instead the line lies on or above every point, with the smallest total gap:

```math
\min_{\text{CP},\,W'} \sum_d \left(W' + \text{CP}\cdot t_d - P_d\, t_d\right)
\quad\text{subject to}\quad
W' + \text{CP}\cdot t_d \ge P_d\, t_d \ \text{for every } d
```

The optimum passes through two points ("touching" points). Every pair with different durations is tried, and lines with CP ≤ 0 or W′ ≤ 0 are skipped. Ties go to the wider duration span, then to the earlier pair.

**FTP** for zones and load:

```math
\text{FTP} = 0.95 \times \left(\text{CP} + \frac{W'}{1200}\right)
```

That is 95% of the 20-min power the CP line predicts.

**Checks** _(prior)_, all of which must pass:

| Check               | Rule                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Span                | one touching point at ≤ 300 s and one at ≥ 600 s                                                                                       |
| Distinct activities | the two touching points come from at least 2 different activities                                                                      |
| Plausibility        | CP 2.0–6.0 W/kg and W′ 80–450 J/kg, using the body mass on the as-of day; skipped without a body mass, which caps confidence at medium |

**Fallback**, with w full weeks since the last valid estimate:

```math
\text{CP}_{\text{now}} = \text{CP}_{\text{last}} \times \left(1 - \frac{0.5}{100}\right)^{w}
```

W′ is carried over and FTP recomputed from the decayed CP.

> **Example.** Bests over 60 days of 323.3 W (3 min), 290.0 W (5 min), 260.8 W (12 min) and 252.5 W (20 min) all lie on the line for CP 240 W and W′ 15,000 J. Two easier efforts, 272.3 W (4 min) and 246.5 W (10 min), sit below it. The widest pair (3 and 20 min) sets the envelope: **CP 240 W, W′ 15.0 kJ, FTP 0.95 × 252.5 = 239.9 W**.
>
> **Fallback.** From a last valid CP of 250 W, three full weeks with no passing fit give 250 × 0.995³ = **246.3 W** (Carried Forward). After seven weeks the estimate is **Stale**.

### Why It Is Not Rated

- W′ is the weak parameter (test–retest variation about 8%, Triska et al. 2017), so it is shown, never rated.
- 60-min power is never read off the CP line: hyperbolic models overpredict long durations (Drake et al. 2024).
- 60 days of training-only data underestimate CP; races fix it (Pallarés et al. 2022). Field CP from 3, 7 and 12-min bests is valid (Karsten et al. 2015).

## Settings and Priors

`ftp.factor_20min`, `cp60.window_days`, `cp60.durations_s`, `cp60.short_max_s`, `cp60.long_min_s`, `cp60.min_activities`, `cp60.cp_wkg_min`, `cp60.cp_wkg_max`, `cp60.wprime_jkg_min`, `cp60.wprime_jkg_max`, `cp60.jump_review_pct`, `cp60.jump_review_days`, `cp60.maximal_wbal_fraction`, `cp60.fallback_decay_pct_per_week`, `cp60.stale_after_weeks`; typical errors in Settings.

## In the Code

- `packages/metrics/src/power-test.ts` (`ftpFrom20Min`, `criticalPower`), `cp-model.ts` (`cpPlausibility`, `envelopeLine`, `modelledPower`, `ftpFromModel`, `estimateCp60`); the test warning in `apps/web/src/data/power-tests.ts` (`cpTestWarning`); automatic tests in `supabase/functions/_shared/cp-test-detect.ts` (the `cp_tests` step of `refresh-derived`)
- `power_tests` (`source`), `v_power_tests`, `power_test_detections`, `rider_cp_estimates`; the `cp_tests` and `cp60` steps of `refresh-derived`
- Checking it against exported real data: [runbook §14](../runbook.md)
- Knowledge base §10

[Metrics index](README.md) · [← Readiness](10-readiness.md) · Next: [Worked Example →](12-worked-example.md)

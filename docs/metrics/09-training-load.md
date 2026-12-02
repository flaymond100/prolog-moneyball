# Training Load and Form

> How much a rider has been training (fitness), how much of it they are still carrying (fatigue), and the balance between the two (form). These numbers come from intervals.icu and are shown and tracked only: they never change a rating, CA or PA.

[Metrics index](README.md) · [← Potential Ability (PA)](08-potential-ability.md) · Next: [Readiness →](10-readiness.md)

**Where you see it:** Form board (one card per rider: TSB, eFTP sparkline, next race); Rider profile → Training strip; Squad → Training.

## The Metrics

| Metric       | Also called | What it tells you                                                                                                                     |
| ------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| CTL          | fitness     | training load averaged over about 6 weeks: the base the rider has built                                                               |
| ATL          | fatigue     | training load averaged over about 1 week: what the rider is carrying now                                                              |
| TSB          | form        | CTL − ATL. **Negative means tired, positive means fresh**                                                                             |
| Ramp rate    |             | how fast CTL is changing, per week (intervals.icu `rampRate`)                                                                         |
| eFTP         |             | intervals.icu's estimated FTP: the latest value of each week (Monday start) over 26 weeks, in W and in W/kg with that day's body mass |
| Indoor share | Indoor %    | rides marked as trainer ÷ all rides in the last 84 days                                                                               |

Daily load is the sum of intervals.icu's training load (`icu_training_load`) for that day's activities.

## How to Read It

- **CTL** rises slowly with consistent training and falls slowly with rest. Compare a rider with their own history, not with another rider: load depends on each rider's FTP.
- **ATL** reacts within days. A hard week pushes it well above CTL.
- **TSB** goes negative in a training block and back towards zero or above in a taper. Look at where it will be on race day, not just today.
- **Ramp rate** shows whether fitness is being built (positive), held (around zero) or lost (negative).
- **eFTP** is a trend line only. It is an estimate from intervals.icu's model and is **never rated**; the 20 and 60-min ratings use measured best efforts.

## Examples

> **A training block.** A rider at CTL 60 and ATL 60 (TSB 0) does 7 days of 110 load each:
>
> | Day | CTL  | ATL  | TSB       |
> | --- | ---- | ---- | --------- |
> | 1   | 61.2 | 66.7 | −5.5      |
> | 3   | 63.5 | 77.4 | −14.0     |
> | 5   | 65.6 | 85.5 | −19.9     |
> | 7   | 67.7 | 91.6 | **−23.9** |
>
> Fitness rose by about 8 points; fatigue by over 30. Form is deep in the negative: the rider is tired, as a block should leave them.

> **A taper.** The same rider, now at CTL 60 and ATL 80 (TSB −20), does 7 easy days of 40 load:
>
> | Day | CTL  | ATL  | TSB      |
> | --- | ---- | ---- | -------- |
> | 1   | 59.5 | 74.7 | −15.2    |
> | 3   | 58.6 | 66.1 | −7.4     |
> | 6   | 57.3 | 57.0 | +0.4     |
> | 7   | 56.9 | 54.7 | **+2.2** |
>
> Fatigue drops fast while fitness barely moves, so form turns positive on day 6.

## How It Is Calculated

CTL and ATL come from intervals.icu wellness (`ctl`, `atl`). Both are exponentially weighted averages of daily load L, with time constants of 42 and 7 days. The dashboard's own projection uses the same update, which matches intervals.icu to within 10⁻⁵:

```math
\text{CTL}_d = \text{CTL}_{d-1} + (L_d - \text{CTL}_{d-1})\,(1 - e^{-1/42})
\qquad
\text{ATL}_d = \text{ATL}_{d-1} + (L_d - \text{ATL}_{d-1})\,(1 - e^{-1/7})
```

```math
\text{TSB} = \text{CTL} - \text{ATL}
```

Rest days are a load of 0.

## Not Built Yet

| Feature                                                                         | Status                                                        |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Load projection: TSB fan to race day, planned load × 0.8 / 1.0 / 1.2            | planned (TODO 7.5); the calculation (`projectLoad`) exists    |
| Compliance (12 weeks), intensity distribution                                   | planned (TODO 5.5); the Compliance column is empty until then |
| Efficiency factor on Z2 rides, decoupling on rides over 2 h                     | planned (TODO 5.4)                                            |
| Capacity forecast: 8-week trend of eFTP and 5/20-min power with an 80% interval | planned (TODO 7.6)                                            |
| ACWR                                                                            | never used for alerts (knowledge base §9)                     |

The Banister impulse-response model is out of v1.

## In the Code

- `packages/metrics/src/load.ts` (`projectLoad`, `CTL_DAYS`, `ATL_DAYS`)
- intervals.icu wellness; `v_eftp_weekly`
- Knowledge base §9

[Metrics index](README.md) · [← Potential Ability (PA)](08-potential-ability.md) · Next: [Readiness →](10-readiness.md)

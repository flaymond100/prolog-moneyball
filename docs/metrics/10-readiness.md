# Readiness

> A traffic light for whether a rider's body is coping with training today, from heart-rate variability (HRV), resting heart rate, sleep and how they say they feel. It is a prompt for a conversation, not a diagnosis.

[Metrics index](README.md) · [← Training Load and Form](09-training-load.md) · Next: [Threshold: FTP and Critical Power →](11-threshold.md)

**Where you see it:** Form board (light with reasons, ln rMSSD band chart); Squad → Readiness.

> **Live status.** The rules below are defined, and the HRV statistics and wellness scoring are implemented. But every readiness light on the live dashboard is **grey** until the privacy documents are signed off, because until then the sync keeps training-load wellness only ([Data](01-data-and-body-weight.md#data-rules)).

## How to Read the Light

| Light | Meaning                                                              |
| ----- | -------------------------------------------------------------------- |
| Green | every marker that counts is in its normal band                       |
| Amber | one counted marker is out of its band                                |
| Red   | 2 or more counted markers out of band for 2 or more consecutive days |
| Grey  | "No readiness data": no marker has enough readings to count          |

The card lists the reasons (for example "HRV low 3 days, soreness high") and which markers counted.

- **Every marker is optional.** Not every rider wears a device. A marker counts only with **at least 3 readings in the last 7 days**; a marker that does not count is left out, never guessed.
- **One marker can only give green or amber.** Red needs two markers out together.
- **Compared with the rider's own normal**, never with other riders.
- **ACWR** (acute-to-chronic workload ratio) is never used for alerts.

## The Markers

| Marker             | In band when                                 |
| ------------------ | -------------------------------------------- |
| HRV                | 7-day mean ln rMSSD within baseline ± 0.5 SD |
| Resting HR         | no more than 5 bpm above the 60-day baseline |
| Wellness composite | not more than 1 SD below its 60-day mean     |
| Sleep              | at least 6.5 hours                           |

All four thresholds are _priors_.

### HRV

**What it tells you.** rMSSD is a measure of beat-to-beat variation in heart rate, taken on waking. A drop below the rider's normal often goes with accumulated fatigue, illness or stress. Its natural log (ln rMSSD) is used because it behaves better statistically.

**Rules for riders who measure it:** one method for the whole squad: a morning reading on waking, lying down, with the same app and chest strap, at least 3 times a week. Overnight watch HRV measures something different and is not mixed in. Readings from a different source than the rider's baseline are excluded.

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

- Both windows end on the as-of date; the 60-day baseline includes the last 7 days.
- SDs are sample SDs and need two readings.
- Raw rMSSD is never compared between riders; cross-rider views use z₇.

> **Example.** Over 60 days a rider's morning rMSSD averages about 67 ms: ln rMSSD baseline **4.21**, SD **0.113**. In the last 7 days it has dropped to about 51 ms: 7-day mean ln rMSSD **3.93**.
>
> z₇ = (3.93 − 4.21) ÷ 0.113 = **−2.5**. The band is ±0.5 SD, so HRV is **out of band** (low).

### Wellness Composite

**What it tells you.** How the rider says they feel, as one number from 0 (worst) to 1 (best). Each field is first turned round so that higher is always better, because intervals.icu scales run in different directions:

| Field                           | Best | Worst |
| ------------------------------- | ---- | ----- |
| Sleep quality, mood, motivation | 1    | 4     |
| Soreness, fatigue, stress       | 0    | 4     |
| Injury                          | 1    | 4     |

```math
\text{normalised} = \frac{\text{worst} - \text{value}}{\text{worst} - \text{best}}
```

The composite is the mean of the normalised fields the rider logged.

> **Example.** Sleep quality 2, mood 1, motivation 2, soreness 3, fatigue 2, stress 1:
>
> | Field         | Raw | Normalised |
> | ------------- | --- | ---------- |
> | Sleep quality | 2   | 0.67       |
> | Mood          | 1   | 1.00       |
> | Motivation    | 2   | 0.67       |
> | Soreness      | 3   | 0.25       |
> | Fatigue       | 2   | 0.50       |
> | Stress        | 1   | 0.75       |
>
> Composite = **0.64**. Whether that is in band depends on the rider's own 60-day mean and SD.

## Light Examples

| Rider | Markers that count              | Out of band                        | Light                                  |
| ----- | ------------------------------- | ---------------------------------- | -------------------------------------- |
| A     | HRV, sleep, wellness            | none                               | **Green**                              |
| B     | HRV, sleep                      | HRV, today                         | **Amber**                              |
| C     | HRV, resting HR, sleep          | HRV and resting HR, 2 days running | **Red**                                |
| D     | sleep only                      | sleep, 4 days running              | **Amber** (one marker cannot give red) |
| E     | none (2 HRV readings this week) | —                                  | **Grey**                               |

## Settings and Priors

`readiness.ln_rmssd_band_sd`, `readiness.resting_hr_rise_max`, `readiness.wellness_band_sd`, `readiness.sleep_min_hours`, `readiness.min_hrv_readings_7d`, `readiness.red_min_markers`, `readiness.red_min_days`.

## In the Code

- `packages/metrics/src/hrv.ts` (`lnRmssdStats`), `wellness.ts` (`normaliseWellness`, `WELLNESS_SCALES`)
- `apps/web/src/components/readiness-light.tsx`
- Knowledge base §9–11

[Metrics index](README.md) · [← Training Load and Form](09-training-load.md) · Next: [Threshold: FTP and Critical Power →](11-threshold.md)

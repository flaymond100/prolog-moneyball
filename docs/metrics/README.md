# Metrics Documentation

What every number in the PROLOG Moneyball dashboard means, how to read it, and how it is calculated. Each page starts in plain language for staff, then gives a worked example, then the exact formula the code runs.

- **Rules:** [`knowledge-base.md`](../knowledge-base.md) is the source of truth. If a page here and the knowledge base disagree, the knowledge base wins.
- **Numbers marked _prior_** are provisional choices stored in the seed tables (`benchmark_points`, `ca_weights`, `model_priors`), not in code. The values here are the v1 seed as of 2 December 2026. The coach can change them in Settings, and the in-app **Metrics Guide** always shows the current ones.
- **Numbers marked _source_** come from published research ([Reference](13-reference.md#sources)).
- **Formulas** live in `packages/metrics` as pure functions. Every worked example in these pages was computed with those functions.

## Pages

| #   | Page                                                         | Read it to understand                                                     |
| --- | ------------------------------------------------------------ | ------------------------------------------------------------------------- |
| 1   | [Data, Schedule and Body Weight](01-data-and-body-weight.md) | where the numbers come from, when they update, and how W/kg is worked out |
| 2   | [Power Profile](02-power-profile.md)                         | the six power durations, the 84-day window, confidence and "Modelled"     |
| 3   | [The 1–20 Rating Scale](03-ratings.md)                       | what a rating of 12 means, chip colours, the arrow, squad and W views     |
| 4   | [Durability](04-durability.md)                               | how much power a rider keeps after hours of work                          |
| 5   | [Physiology (Lab Tests)](05-physiology.md)                   | VO2max, VLamax and the other INSCYD values                                |
| 6   | [Rider Type](06-rider-type.md)                               | Sprinter, Puncheur, Climber, Rouleur/TT, All-Rounder                      |
| 7   | [Current Ability (CA)](07-current-ability.md)                | the single "how good now" number, stars and the 0–200 scale               |
| 8   | [Potential Ability (PA)](08-potential-ability.md)            | the projected peak, its band and "CA in 12 months"                        |
| 9   | [Training Load and Form](09-training-load.md)                | CTL, ATL, TSB, ramp rate and eFTP                                         |
| 10  | [Readiness](10-readiness.md)                                 | the traffic light, HRV and the wellness composite                         |
| 11  | [Threshold: FTP and Critical Power](11-threshold.md)         | FTP and CP tests, and the nightly 60-day estimate                         |
| 12  | [Worked Example: One Rider End to End](12-worked-example.md) | every step above applied to one fictional rider                           |
| 13  | [Reference](13-reference.md)                                 | glossary, priors index, build status, open questions, sources             |

**New to the dashboard?** Read 3 (ratings), then 12 (worked example), then the page for whichever number you are looking at.

## How the Numbers Fit Together

```mermaid
flowchart LR
  subgraph Inputs
    I[intervals.icu<br/>rides, power curves, wellness]
    S[Staff entries<br/>lab tests, weights, power tests, profiles]
    P[Seed tables<br/>benchmarks, CA weights, priors]
  end
  I --> PP[Power profile<br/>best 5 s … 60 min]
  I --> D[Durability<br/>retained %]
  S --> BW[Body weight]
  BW --> PP
  BW --> D
  S --> L[Lab VO2max]
  PP --> R[Ratings 1–20]
  D --> R
  L --> R
  P --> R
  R --> T[Rider type]
  T --> CA[Current Ability]
  R --> CA
  CA --> PA[Potential Ability]
  S -->|age, training age| PA
  I --> F[Training load<br/>CTL · ATL · TSB]
  I --> TH[60-day CP and FTP]
  S --> RD[Readiness<br/>grey until wellness is collected]
```

Ratings feed rider type and CA; CA feeds PA. Training load, readiness and the threshold estimate are shown and tracked only: they never change a rating, a type, CA or PA.

## Quick Reference

| Metric          | Scale                   | Where you see it                         | Updates           | Page                                         |
| --------------- | ----------------------- | ---------------------------------------- | ----------------- | -------------------------------------------- |
| Power ratings   | 1–20 (15 = pro mean)    | Rider profile, Squad, Compare, Scatter   | nightly           | [3](03-ratings.md)                           |
| Durability      | % retained, rated 1–20  | Rider profile, Squad → Durability        | nightly           | [4](04-durability.md)                        |
| VO2max          | mL/kg/min, rated 1–20   | Rider profile, Squad → Physiology, Tests | on entry          | [5](05-physiology.md)                        |
| Rider type      | probabilities over 5    | Rider profile header, Squad, Scatter     | nightly           | [6](06-rider-type.md)                        |
| CA              | 1–20, 0–200, 0–5 stars  | Rider profile header, Squad → General    | nightly           | [7](07-current-ability.md)                   |
| PA              | median and P10–P90 band | Rider profile header, Squad → General    | nightly           | [8](08-potential-ability.md)                 |
| CA in 12 months | 1–20                    | Rider profile header                     | nightly           | [8](08-potential-ability.md#ca-in-12-months) |
| CTL, ATL, TSB   | load points             | Form board, Rider profile → Training     | nightly           | [9](09-training-load.md)                     |
| Readiness       | green, amber, red, grey | Form board, Squad → Readiness            | nightly           | [10](10-readiness.md)                        |
| CP, W′, FTP     | W, kJ, W/kg             | Rider profile → Threshold, Tests         | nightly, on entry | [11](11-threshold.md)                        |

## Keeping These Pages Up to Date

These pages document formulas **as implemented**. When a change to `packages/metrics`, a seed table or a nightly job changes what a number means, update the matching page in the same PR, and the in-app Metrics Guide (`apps/web/src/pages/guide.tsx`) where it explains the same thing. Recompute any worked example the change affects.

The dashboard shows these same files under **Documentation** (`apps/web/src/pages/docs.tsx`), bundled at build time, so a merged change here reaches the app with the next deploy. Links between pages and `#anchors` work in both places; links to other repo files open on GitHub. A new page needs no code change: name it `NN-slug.md` and it appears in the app at `#/docs/slug`.

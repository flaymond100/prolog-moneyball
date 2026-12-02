# Reference

Glossary, where each prior lives, what is built, open questions and sources.

[Metrics index](README.md) · [← Worked Example](12-worked-example.md)

## Glossary

| Term                  | Meaning                                                                                       | Page                                                  |
| --------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 84-day best           | the best mean power over a duration in the last 84 days; the "current" lens                   | [2](02-power-profile.md)                              |
| Anchors               | benchmark points (value → rating) joined by straight lines                                    | [3](03-ratings.md)                                    |
| ATL                   | acute training load ("fatigue"): 7-day weighted load                                          | [9](09-training-load.md)                              |
| CA                    | Current Ability: type-weighted mean of the attribute ratings, 1–20                            | [7](07-current-ability.md)                            |
| CA in 12 months       | median CA one year ahead from the PA simulation, without the floor                            | [8](08-potential-ability.md#ca-in-12-months)          |
| Capacity              | best of the last 365 days, discounted by age; used by PA                                      | [2](02-power-profile.md#current-and-capacity-lenses)  |
| Cohort                | Squad, prospect or alumni; only Squad riders are ranked in squad views                        | [3](03-ratings.md#squad-relative-mode-and-the-w-view) |
| Confidence            | high when 3+ days in 84 reach 95% of the best; low counts at half weight in CA                | [2](02-power-profile.md#confidence)                   |
| CP                    | Critical Power: the highest power sustainable without steadily drawing down W′                | [11](11-threshold.md)                                 |
| CTL                   | chronic training load ("fitness"): 42-day weighted load                                       | [9](09-training-load.md)                              |
| Durability            | power retained after 20 and 30 kJ/kg of work, as a % of fresh power                           | [4](04-durability.md)                                 |
| eFTP                  | intervals.icu's estimated FTP from its power model; a trend only, never rated                 | [9](09-training-load.md)                              |
| Flat-ground index     | W/kg converted to a 60-kg reference rider on the flat; Rouleur/TT only                        | [6](06-rider-type.md#flat-ground-index-rouleurtt)     |
| FM scale              | CA × 10 on a 0–200 scale, after Football Manager                                              | [7](07-current-ability.md)                            |
| FTP                   | functional threshold power; here 95% of a 20-min effort, or of the CP line's 20-min power     | [11](11-threshold.md)                                 |
| kJ/kg                 | work done per kg of body weight; the unit of the durability buckets                           | [4](04-durability.md)                                 |
| ln rMSSD              | natural log of rMSSD, a heart-rate variability measure                                        | [10](10-readiness.md)                                 |
| MMP                   | maximal mean power: the best average power over a duration                                    | [2](02-power-profile.md)                              |
| Modelled              | rated on the fitted power–duration curve because the best effort is well below it             | [2](02-power-profile.md#untested-durations-modelled)  |
| OmPD                  | omni-domain power–duration model (Puchowicz et al. 2020)                                      | [2](02-power-profile.md#untested-durations-modelled)  |
| P10, P50, P90         | 10th, 50th (median) and 90th percentiles of the PA simulation                                 | [8](08-potential-ability.md)                          |
| PA                    | Potential Ability: projected CA at peak age, median with a P10–P90 band                       | [8](08-potential-ability.md)                          |
| Prior                 | a provisional number chosen by the coach, kept in a seed table and recalibrated on squad data | [README](README.md)                                   |
| Ramp rate             | change in CTL per week                                                                        | [9](09-training-load.md)                              |
| Retained %            | post-fatigue best ÷ fresh best for the same duration                                          | [4](04-durability.md)                                 |
| Shape vector          | the six power ratings minus their mean; decides rider type                                    | [6](06-rider-type.md)                                 |
| Source                | a value from published research                                                               | [README](README.md)                                   |
| Squad-relative rating | rank within the squad mapped to 1–20                                                          | [3](03-ratings.md#squad-relative-mode-and-the-w-view) |
| Training age          | years of structured training: entered at entry, plus years since                              | [8](08-potential-ability.md)                          |
| TSB                   | training stress balance ("form"): CTL − ATL                                                   | [9](09-training-load.md)                              |
| VLamax                | maximal lactate production rate (INSCYD), mmol/L/s                                            | [5](05-physiology.md)                                 |
| VO2max                | maximal oxygen uptake, mL/kg/min                                                              | [5](05-physiology.md)                                 |
| W view                | ratings from absolute watts ranked within the squad                                           | [3](03-ratings.md#squad-relative-mode-and-the-w-view) |
| W′                    | work capacity above CP, in kJ                                                                 | [11](11-threshold.md)                                 |
| Z-score               | distance from the pro mean in standard deviations; 2.5 rating points per SD                   | [3](03-ratings.md)                                    |

## Priors Index

Every number marked _prior_ lives in a seed table. Change them in Settings; the in-app Metrics Guide shows the current values.

| Table / key prefix                                                               | What it sets                          | Page                                                               |
| -------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------ |
| `benchmark_points`                                                               | rating benchmarks per attribute       | [3](03-ratings.md#benchmark-set-female-pro--coggan-provisional-v1) |
| `ca_weights`                                                                     | CA weight matrix                      | [7](07-current-ability.md)                                         |
| `ratings.*`                                                                      | 28-day arrow threshold                | [3](03-ratings.md#28-day-change-arrow)                             |
| `curve.*`                                                                        | untested durations (OmPD fit)         | [2](02-power-profile.md#untested-durations-modelled)               |
| `capacity.*`                                                                     | capacity lens                         | [2](02-power-profile.md#current-and-capacity-lenses)               |
| `flat.*`                                                                         | flat-ground index                     | [6](06-rider-type.md#flat-ground-index-rouleurtt)                  |
| `type.*`                                                                         | rider-type prototypes, τ and bonuses  | [6](06-rider-type.md)                                              |
| `pa.*`, `gain.*`, `peak_age.*`, `taper.*`, `multiplier.*`, `cap.*`, `modifier.*` | PA simulation (coach only)            | [8](08-potential-ability.md)                                       |
| `readiness.*`                                                                    | readiness bands and light rules       | [10](10-readiness.md)                                              |
| `ftp.*`, `cp60.*`                                                                | FTP factor and the 60-day CP estimate | [11](11-threshold.md)                                              |

## Build Status

| Area                                                     | Status                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------ |
| Power profile, ratings, confidence, 28-day change        | built                                                                    |
| Untested durations, capacity lens, flat-ground index     | built (metrics v2)                                                       |
| Squad-relative mode, W view                              | built                                                                    |
| Durability (efforts, retained %, rating)                 | built; the nightly job looks back 4 days, older rides need a backfill    |
| Rider type, CA                                           | built                                                                    |
| PA Monte Carlo, CA in 12 months                          | built                                                                    |
| FTP and CP tests, 60-day CP and FTP estimate             | built                                                                    |
| CTL/ATL/TSB, ramp rate, weekly eFTP, indoor share        | built (from intervals.icu)                                               |
| HRV statistics, wellness normalisation                   | built in `packages/metrics`; not fed on live until wellness is collected |
| Readiness light                                          | rules defined; live shows grey                                           |
| Capacity freshness (14 d ÷ 84 d)                         | computed in `power_profile`, not shown                                   |
| Efficiency (EF on Z2 rides, decoupling)                  | planned (TODO 5.4)                                                       |
| Consistency (compliance, intensity distribution)         | planned (TODO 5.5)                                                       |
| Load projection (TSB fan to race day, × 0.8 / 1.0 / 1.2) | planned (TODO 7.5); `projectLoad` exists                                 |
| Capacity forecast (8-week trend, 80% interval)           | planned (TODO 7.6)                                                       |
| Model audit, season recalibration                        | planned (TODO 7.7, 7.8)                                                  |

## Open Questions

Each needs a decision from Kosta before the model changes ([TODO](../TODO.md)).

- **Durability measure.** Retained % from training rides understates durability. How should it be measured and shown?
- **How often young riders' draws end on the cap.** With `cap.log_sd` 0.4 the band widens for the youngest riders again, but for an 18-year-old with training age 0 most draws still end on their drawn cap: about 83% for 5 min (89% with a fixed cap), 65% for 5 s, 96% for VO2max. The build guide expected under half; a wider spread or higher median caps would be needed for that.
- **Reference mass for the flat-ground index.** 60 kg for now; confirm, or use the benchmark population's mean body mass.
- **Readiness minimum.** Whether ≥ 3 readings in 7 days fits every marker, not just HRV.
- **HRV method.** One morning chest-strap method for the squad; overnight watch HRV is not comparable.
- **Mixed benchmark bases** (raised in the documentation review, 2 December 2026). The 5 and 20-min benchmarks are Coggan-based anchors; 5 s, 1 min and 60 min are female-pro z-scores. A rider holding 4.32 W/kg for 20 min and 4.1 W/kg for 60 min rates 10.2 and 14.4. The gap feeds the shape vector, so it can tilt rider type, and through type, CA. Is that intended, or should the 5 and 20-min anchors be recalibrated against the same population?

## Sources

- Mateo-March et al. 2022, record power profile of female pros, IJSPP 17(5):682–686 — [PubMed](https://pubmed.ncbi.nlm.nih.gov/35168197/)
- Mateo-March et al. 2025, sex differences in durability in pro cyclists, J Sci Med Sport 28(8):661–665
- Van Erp & Lamberts 2022, TOP5 vs NOT-TOP5 races in female pros, IJSPP — [Human Kinetics](https://journals.humankinetics.com/view/journals/ijspp/17/7/ijspp.2021-0488.xml)
- Leo et al. 2021, U23 vs pro power profiles, Tour of the Alps, IJSPP 16(8)
- De Leeuw & Kholkine 2024, age and race performance in women's road cycling, IJPAS — [Taylor & Francis](https://www.tandfonline.com/doi/abs/10.1080/24748668.2023.2301208)
- Almquist et al., junior to senior development and durability, MSSE
- Pastorio et al. 2026, sex differences in durability (lab), SJMSS — [Wiley](https://onlinelibrary.wiley.com/doi/10.1111/sms.70273)
- Plews et al., HRV monitoring with 7-day ln rMSSD — [Frontiers](https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2015.00343/full)
- Drake JP, Finke A, Ferguson RA. Modelling human endurance: power laws vs critical power. Eur J Appl Physiol 2024;124(2):507–526.
- Karsten B, et al. Validity and reliability of critical power field testing. Eur J Appl Physiol 2015;115(1):197–204.
- Karsten B, et al. Relationship between the critical power test and a 20-min functional threshold power test in cycling. Front Physiol 2021;11:613151.
- Mountjoy M, et al. 2023 IOC consensus statement on Relative Energy Deficiency in Sport (REDs). Br J Sports Med 2023;57(17):1073–1098.
- Padilla S, Mujika I, Cuesta G, Goiriena JJ. Level ground and uphill cycling ability in professional road cycling. Med Sci Sports Exerc 1999;31(6):878–885.
- Pallarés JG, et al. Field-derived maximal power output in cycling: an accurate indicator of maximal performance capacity? Int J Sports Physiol Perform 2022;17(11):1558–1564.
- Puchowicz MJ, Baker J, Clarke DC. Development and field validation of an omni-domain power-duration model. J Sports Sci 2020;38(7):801–813.
- Triska C, et al. Reliability of the parameters of the power-duration relationship using maximal effort time-trials under laboratory conditions. PLoS One 2017;12(12):e0189776.

The knowledge base (§13) holds the full list, including privacy and API references.

[Metrics index](README.md) · [← Worked Example](12-worked-example.md)

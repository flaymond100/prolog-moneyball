# Physiology (Lab Tests)

> The engine behind the power numbers, measured in INSCYD tests: how much oxygen a rider can use (VO2max), how fast they produce lactate (VLamax), and how they burn fat and carbohydrate. Only VO2max is rated; the rest is shown and tracked.

[Metrics index](README.md) · [← Durability](04-durability.md) · Next: [Rider Type →](06-rider-type.md)

**Where you see it:** Rider profile → Physiology panel and lab test timeline; Squad → Physiology; Tests (entry form, slope charts, Delta Table, VO2max × VLamax quadrant).

## The Values

| Metric  | Unit      | What it tells you                                                                                                | In the models                               |
| ------- | --------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| VO2max  | mL/kg/min | the aerobic ceiling: the most oxygen the rider can use per kg per minute                                         | rated 1–20; **5% of CA**                    |
| VLamax  | mmol/L/s  | the maximal rate of lactate production. Higher suits sprints and punchy efforts; lower suits long steady efforts | nudges rider type towards Sprinter at ≥ 0.6 |
| FatMax  | W, g/h    | the power and rate at which the rider burns the most fat                                                         | shown and tracked                           |
| CarbMax | g/h       | carbohydrate use at the top end                                                                                  | shown and tracked                           |
| AT      | W         | anaerobic threshold (maximal lactate steady state)                                                               | shown; overlaid against intervals.icu eFTP  |

**Sources.** Entered by the coach on the Tests page:

- `inscyd_lab`: an INSCYD lab test.
- `lab_step_test`: a lab step test with gas exchange (e.g. SCYENCE). It also records the lactate thresholds LT1 and LT2 (watts and heart rate), MAP (maximal aerobic power) and max heart rate; LT2 is entered as AT too. "Blood lactate measured" says whether lactate was taken. Its VO2max is measured and is rated like an INSCYD lab test.
- `inscyd_ppd_field`: a field test (power performance decoder). Its values are **modelled estimates** and carry a "modelled" badge.

On one day, a measured test (INSCYD lab or step test) beats a modelled field test for the rating.

The rating uses the **latest** VO2max on or before the as-of date. Without a lab test, VO2max drops out of CA and the other weights renormalise ([CA](07-current-ability.md)).

## How to Read VO2max

| VO2max (mL/kg/min) | Rating                |
| ------------------ | --------------------- |
| 70                 | 18                    |
| 63                 | 15 (pro-level anchor) |
| 57                 | 12                    |
| 50                 | 9                     |

> **Example.** A VO2max of 58 mL/kg/min sits between the anchors 57 → 12 and 63 → 15:
> 12 + (58 − 57) × 3 ÷ 6 = **12.5**.

**VO2max against the 5-min rating.** If a rider's VO2max rating is 2 or more points above their 5-min power rating, their engine is bigger than their current 5-min power shows. PA adds a small bonus for that ([Potential Ability](08-potential-ability.md#modifiers)).

## Meaningful Change Between Tests

Lab values move a little from test to test even when nothing has changed. A change counts as **meaningful** only when it is larger than the typical error the coach sets for that metric (Settings → Typical Error per Test Metric):

```math
\text{meaningful} = |\Delta| > \text{typical error}
```

There is no verdict while no typical error is set.

> **Example** (the typical error here is for illustration, not a recommendation). With a typical error of 1.5 mL/kg/min for VO2max, a change from 58.0 to 59.2 (+1.2) is **not meaningful**; a change to 60.0 (+2.0) is.

## Valid Ranges

The database rejects values outside these ranges:

| Field                                    | Unit      | Valid range           |
| ---------------------------------------- | --------- | --------------------- |
| `vo2max_ml_kg_min`                       | mL/kg/min | 30–90                 |
| `vo2max_l_min`                           | L/min     | 1.5–6.0               |
| `vlamax_mmol_l_s`                        | mmol/L/s  | 0.1–1.5               |
| `fatmax_w` / `fatmax_g_h`                | W / g/h   | 50–400 / 10–120       |
| `carbmax_g_h`                            | g/h       | 20–200                |
| `at_w`                                   | W         | 100–450               |
| `lt1_w`, `lt2_w`                         | W         | 50–450                |
| `lt1_hr`, `lt2_hr`, `hr_max`             | bpm       | 100–220               |
| `map_w`                                  | W         | 100–600               |
| `weight_kg`, `height_cm`, `body_fat_pct` | kg, cm, % | 35–100, 140–200, 5–40 |

`test_date` cannot be in the future. Each rider has at most one test per date and method. The weight from a lab test is the most trusted source for W/kg ([Body Weight](01-data-and-body-weight.md#body-weight-and-wkg)); it is visible to coach and medical staff only.

## In the Code

- `lab_tests` table; `packages/metrics/src/lab.ts` (`isMeaningfulChange`)
- Knowledge base §6, §10

[Metrics index](README.md) · [← Durability](04-durability.md) · Next: [Rider Type →](06-rider-type.md)

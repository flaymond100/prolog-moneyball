# Worked Example: One Rider End to End

> Every step from raw best efforts to CA and PA, for one fictional rider. All numbers were computed with the functions in `packages/metrics` and the v1 seed values.

[Metrics index](README.md) · [← Threshold: FTP and Critical Power](11-threshold.md) · Next: [Reference →](13-reference.md)

## The Rider

"Rider A" is fictional.

| Input                   | Value                                                                            |
| ----------------------- | -------------------------------------------------------------------------------- |
| Age, training age       | 23 years; 2 years of structured training                                         |
| Body mass               | 58 kg                                                                            |
| 84-day best power       | 5 s 850 W · 30 s 560 W · 1 min 450 W · 5 min 290 W · 20 min 250 W · 60 min 225 W |
| Confidence              | high everywhere except 30 s (only 2 days near the best)                          |
| Durability (retained %) | 5 min: 91 after 20 kJ/kg, 88 after 30 · 20 min: 93 after 20, 90 after 30         |
| Lab (INSCYD)            | VO2max 58 mL/kg/min, VLamax 0.45 mmol/L/s                                        |
| Squad                   | flat-equivalent 20-min W/kg at the squad's 40th percentile                       |
| Capacity                | no better efforts earlier in the year, so capacity = current                     |

## Step 1: W/kg

Each best ÷ 58 kg ([Body Weight](01-data-and-body-weight.md#body-weight-and-wkg)):

| 5 s        | 30 s      | 1 min     | 5 min     | 20 min    | 60 min    |
| ---------- | --------- | --------- | --------- | --------- | --------- |
| 14.66 W/kg | 9.66 W/kg | 7.76 W/kg | 5.00 W/kg | 4.31 W/kg | 3.88 W/kg |

## Step 2: Ratings

With the v1 benchmark set ([Ratings](03-ratings.md)):

| Attribute  | Value      | Method  | Rating | Chip                     |
| ---------- | ---------- | ------- | ------ | ------------------------ |
| 5 s        | 14.66 W/kg | z-score | 14.1   | 14, green                |
| 30 s       | 9.66 W/kg  | z-score | 13.5   | 14, green, hatched (low) |
| 1 min      | 7.76 W/kg  | z-score | 13.0   | 13, green                |
| 5 min      | 5.00 W/kg  | anchors | 10.9   | 11, green                |
| 20 min     | 4.31 W/kg  | anchors | 10.2   | 10, amber                |
| 60 min     | 3.88 W/kg  | z-score | 13.0   | 13, green                |
| Durability | 90.5%      | anchors | 12.3   | 12, green, hatched (low) |
| VO2max     | 58         | anchors | 12.5   | 13, green                |

Flat-ground index ([Rider Type](06-rider-type.md#flat-ground-index-rouleurtt)): 20 min 4.31 × (58/60)^0.68 = 4.21 W/kg → 9.6; 60 min → 3.79 W/kg → 12.4. These only matter for the Rouleur/TT share.

**Reading.** Close to pro level over 5 s, near it over 30 s–1 min, and furthest from it at 5–20 min. The 20-min chip is amber.

## Step 3: Rider Type

Shape (ratings minus their mean, 12.45): +1.66, +1.09, +0.55, −1.54, −2.29, +0.55. No bonuses (VLamax below 0.6; flat index below the 60th percentile).

| All-Rounder | Sprinter | Puncheur | Rouleur/TT | Climber |
| ----------- | -------- | -------- | ---------- | ------- |
| **63.8%**   | 25.6%    | 10.2%    | 0.4%       | 0.0%    |

Badge: **All-Rounder**, leaning Sprinter ([Rider Type](06-rider-type.md#example)).

## Step 4: Current Ability

Weights blended by type probability, low-confidence attributes (30 s, durability) at half weight ([CA](07-current-ability.md#example)):

**CA 12.3** · **123** on the FM scale · **3 stars**.

## Step 5: Potential Ability

Age 23, training age 2, All-Rounder-leaning peak age about 27.5 ([PA](08-potential-ability.md#example)):

**PA 14.3 (13.4–15.4)** · **CA in 12 months 13.2**.

## How the Rider Appears

| Header          | Value            |
| --------------- | ---------------- |
| Type            | All-Rounder      |
| CA              | 12.3 (123, ★★★)  |
| PA              | 14.3 (13.4–15.4) |
| CA in 12 months | 13.2 (median)    |

## What If?

How CA (12.34 today) responds to improvements, each computed with every other input unchanged:

| Change                                   | Ratings that move       | Type mix                          | CA        | Change in CA |
| ---------------------------------------- | ----------------------- | --------------------------------- | --------- | ------------ |
| 20 min 250 → 265 W (+6%)                 | 20 min 10.2 → 11.7      | All-Rounder 85%, Sprinter 8%      | 12.42     | +0.08        |
| 5 min 290 → 305 W and 20 min 250 → 265 W | 5 min 12.3, 20 min 11.7 | All-Rounder 85%                   | 12.65     | +0.31        |
| … and 60 min 225 → 238 W                 | 60 min 14.4             | All-Rounder 92%                   | 12.81     | +0.47        |
| Durability 90.5% → 95%                   | durability 12.3 → 15.0  | unchanged                         | 12.75     | +0.41        |
| 5 s 850 → 900 W (+6%)                    | 5 s 14.1 → 15.3         | **Sprinter 68%**, All-Rounder 28% | **12.97** | **+0.63**    |

**What this shows.**

- **CA rewards a clear strength.** Six per cent more sprint power moves the type towards Sprinter, whose weights favour exactly the attributes this rider is best at, so CA rises the most.
- **Fixing a weakness moves CA less than the rating suggests.** A 1.5-point gain on 20 min also makes the profile flatter, so the type moves towards All-Rounder and the weights spread out. The rider is better, but CA rises by less than 0.1.
- **Durability pays even at half weight,** because it always carries 25%.
- CA is a summary. For decisions about a specific race or role, look at the attribute ratings and Compare, not CA alone.

[Metrics index](README.md) · [← Threshold: FTP and Critical Power](11-threshold.md) · Next: [Reference →](13-reference.md)

# Rider Type

> What kind of rider someone is, read from the **shape** of their power profile, not its level. A rider who rates low overall can still clearly be a climber. The type decides which attributes matter most in CA.

[Metrics index](README.md) · [← Physiology (Lab Tests)](05-physiology.md) · Next: [Current Ability (CA) →](07-current-ability.md)

**Where you see it:** Rider profile header (type badge) and Terrain map (shaded by type probability); Squad → General (Rider Type); Scatter (colour = rider type).

## The Five Types

| Type        | Profile shape                                 | Typical terrain               |
| ----------- | --------------------------------------------- | ----------------------------- |
| Sprinter    | strongest at 5 s–1 min, falling off to 60 min | flat sprint finishes          |
| Puncheur    | peak at 1 min, strong 30 s and 5 min          | punchy finishes, short climbs |
| Climber     | weak short efforts, strong 5–60 min           | long climbs                   |
| Rouleur/TT  | flat short end, strongest at 20–60 min        | time trials, flat and rolling |
| All-Rounder | no clear peak                                 | any                           |

## How to Read It

The type is a **probability** over all five, not a single label. The badge shows the most likely type. A rider at 64% All-Rounder and 26% Sprinter is an all-rounder with a sprinter's lean, and CA weighs the rider's attributes with that mix.

- **"No Type Yet"**: the rider does not have all six power ratings yet (often no body weight, or no efforts at one duration in 84 days). No type also means no CA.
- **Override**: the coach can set a type in Settings → Rider Profiles. It replaces the computed type, and CA then uses that type's weights at 100%. The computed probabilities are kept and still shown.

## Example

> A rider has these power ratings:
>
> | 5 s  | 30 s  | 1 min | 5 min | 20 min | 60 min |
> | ---- | ----- | ----- | ----- | ------ | ------ |
> | 14.1 | 13.53 | 13.0  | 10.91 | 10.16  | 13.0   |
>
> **Step 1, shape.** The mean is 12.45. Subtracting it gives the shape: **+1.66, +1.09, +0.55, −1.54, −2.29, +0.55**. Strong at the short end, weak at 5–20 min.
>
> **Step 2, scores.** Each type's score is minus the squared distance from its prototype. No bonuses apply (VLamax 0.45, flat-ground index below the squad's 60th percentile):
>
> | Type        | Score  | Probability |
> | ----------- | ------ | ----------- |
> | All-Rounder | −12.15 | **63.8%**   |
> | Sprinter    | −15.81 | 25.6%       |
> | Puncheur    | −19.47 | 10.2%       |
> | Rouleur/TT  | −32.66 | 0.4%        |
> | Climber     | −65.12 | 0.0%        |
>
> **Result.** Primary type **All-Rounder**, with a clear lean towards Sprinter. The 60-min rating of 13.0 keeps the profile from falling off like a sprinter's (see the note on mixed benchmark bases in [Ratings](03-ratings.md#how-to-read-a-rating)).

## How It Is Calculated

The six power ratings are 5 s, 30 s, 1 min, 5 min, 20 min and 60 min, in that order.

**Step 1: shape vector**

```math
s_j = r_j - \bar{r}, \qquad \bar{r} = \tfrac{1}{6}\textstyle\sum_{j=1}^{6} r_j
```

**Step 2: score against each prototype** _(prior)_

```math
\text{score}_t = -\sum_{j=1}^{6} (s_j - \pi_{t,j})^2 + b_t
```

| Type        | Prototype π (5 s, 30 s, 1 min, 5 min, 20 min, 60 min) | Bonus b                                                     |
| ----------- | ----------------------------------------------------- | ----------------------------------------------------------- |
| Sprinter    | +3, +2, +1, −1, −2, −3                                | +0.5 if lab VLamax ≥ 0.6 mmol/L/s                           |
| Puncheur    | 0, +1, +2, +1, −1, −2                                 | —                                                           |
| Climber     | −3, −2, −1, +1, +2.5, +2                              | — (body-mass bonus removed, 30 November 2026)               |
| Rouleur/TT  | −1, −1, −1, 0, +1.5, +2                               | +0.5 if flat-equivalent 20-min W/kg ≥ squad 60th percentile |
| All-Rounder | 0, 0, 0, 0, 0, 0                                      | —                                                           |

A bonus whose input is missing (no lab test, no flat-equivalent W/kg) is 0.

**Step 3: probabilities** (softmax)

```math
P(t) = \frac{e^{\text{score}_t/\tau}}{\sum_{u} e^{\text{score}_u/\tau}}, \qquad \tau = 4 \ \textit{(prior)}
```

A larger τ spreads the probabilities out; a smaller one makes the top type dominate.

**Primary type** = the most likely type (ties go to the earlier type in the table), or the override.

**Why no body-mass rule.** Rider type reads no body mass. A weight threshold would work as a weight target (REDs risk, IOC consensus 2023), and the W/kg shape already carries climbing ability.

## Flat-Ground Index (Rouleur/TT)

**What it tells you.** On a climb, speed follows W/kg. On the flat, a heavier rider needs more watts but not in proportion to their weight: level-ground ability scales with power per kg^0.32 (Padilla et al. 1999). The flat-ground index converts W/kg into the W/kg a rider of a reference mass would need on the flat, so heavier riders are not undersold for time trials.

**Where it is used.**

- the Rouleur/TT bonus above (squad 60th percentile of flat-equivalent 20-min W/kg);
- Rouleur/TT's 20 and 60-min shares of CA and PA ([CA](07-current-ability.md)).

Every other type uses plain W/kg.

```math
\text{W/kg}_{\text{flat}} = \text{W/kg} \times \left(\frac{m}{m_{\text{ref}}}\right)^{1 - e}
\qquad e = 0.32\ \textit{(source)},\quad m_{\text{ref}} = 60\ \text{kg}\ \textit{(prior, to confirm)}
```

> **Example.** Three riders' 20-min power:
>
> | Body mass | W/kg | Watts | Flat-equivalent W/kg | W/kg rating | Flat rating |
> | --------- | ---- | ----- | -------------------- | ----------- | ----------- |
> | 52 kg     | 4.40 | 229 W | **3.99**             | 10.7        | 8.3         |
> | 60 kg     | 4.20 | 252 W | **4.20**             | 9.5         | 9.5         |
> | 70 kg     | 3.80 | 266 W | **4.22**             | 7.2         | 9.6         |
>
> The lightest rider has the highest W/kg but the lowest flat-equivalent value. The heaviest rider has the lowest W/kg but the best flat index.

- The ratings job writes it for 20 and 60 min only, from the rated W/kg (the curve value when modelled) and the body mass of the best effort. `flat_rating` rates it with the same W/kg benchmark points.
- It depends on the rider alone, so adding or removing another rider never changes a CA.

## Settings and Priors

`type.prototype.*`, `type.softmax_tau`, `type.bonus.sprinter`, `type.bonus.sprinter_vlamax_min`, `type.bonus.rouleur_tt`, `type.bonus.rouleur_tt_abs20_percentile_min`, `flat.mass_exponent` (_source_), `flat.reference_mass_kg`; override in Settings → Rider Profiles.

## In the Code

- `packages/metrics/src/rider-type.ts` (`shapeVector`, `riderTypeProbs`, `primaryRiderType`), `flat.ts` (`flatEquivalentWkg`)
- `rider_ratings.flat_wkg`, `flat_rating`; `rider_ca_pa.type_probs`; `compute-ca`
- Knowledge base §6–7

[Metrics index](README.md) · [← Physiology (Lab Tests)](05-physiology.md) · Next: [Current Ability (CA) →](07-current-ability.md)

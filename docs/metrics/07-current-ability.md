# Current Ability (CA)

> One number for how good a rider is **now**, at what their type needs. It is a weighted mean of their ratings, on the same 1–20 scale, where 15 is the female-pro mean.

[Metrics index](README.md) · [← Rider Type](06-rider-type.md) · Next: [Potential Ability (PA) →](08-potential-ability.md)

**Where you see it:** Rider profile header (CA, stars); Squad → General (Current Ability); Scatter.

## How to Read It

CA is shown three ways. They carry the same information:

| Form     | Example | How it is made                      |
| -------- | ------- | ----------------------------------- |
| 1–20     | 12.3    | one decimal                         |
| FM scale | 123     | CA × 10, rounded (0–200)            |
| Stars    | ★★★     | CA ÷ 4, rounded to the nearest half |

- **CA is type-aware.** A sprinter's CA leans on 5 s–1 min, a climber's on 5–60 min. Comparing two riders' CA compares how good each is **at their own role**, not who is faster on a given climb. Use the attribute ratings or Compare for that.
- **Durability always counts for 25%,** at half weight while it is low confidence.
- **Hatched (low-confidence) ratings count at half weight,** so one lucky effort moves CA less.
- **No type, no CA.** A rider without all six power ratings has no CA.

## Example

> The rider from [Rider Type](06-rider-type.md#example), with durability 12.3 (low confidence), lab VO2max 12.5, and a low-confidence 30-s rating:
>
> **Step 1, blend the weights** by type probability (63.8% All-Rounder, 25.6% Sprinter, 10.2% Puncheur, 0.4% Rouleur/TT):
>
> |              | 5 s  | 30 s | 1 min | 5 min | 20 min | 60 min | Durability | VO2max |
> | ------------ | ---- | ---- | ----- | ----- | ------ | ------ | ---------- | ------ |
> | Rating       | 14.1 | 13.5 | 13.0  | 10.9  | 10.2   | 13.0   | 12.3       | 12.5   |
> | Confidence   | high | low  | high  | high  | high   | high   | low        | high   |
> | Blended w, % | 12.5 | 10.0 | 13.6  | 12.9  | 11.5   | 9.5    | 25         | 5      |
>
> **Step 2, weighted mean** with low-confidence attributes at half weight: CA = **12.34**, shown as **12.3**, **123** and **3 stars**.
>
> **The same rider under each type override:**
>
> | Type used              | CA        |
> | ---------------------- | --------- |
> | computed mix (default) | **12.34** |
> | Sprinter               | 12.95     |
> | Rouleur/TT             | 11.57     |
> | Climber                | 11.55     |
>
> The override changes CA because it changes what counts. Set one only when the coach is sure of the rider's role.
>
> **Without the lab test** VO2max drops out and the other weights renormalise: CA = 12.33.

A second example, with every step written out:

> A rider overridden to Climber, ratings 5 s 8, 30 s 9, 1 min 10, 5 min 13, 20 min 14, 60 min 13, durability 11 (low), no lab test:
>
> |           | 5 s | 30 s | 1 min | 5 min | 20 min | 60 min | Durability      |
> | --------- | --- | ---- | ----- | ----- | ------ | ------ | --------------- |
> | w · c     | 0   | 5    | 5     | 20    | 25     | 15     | 25 × 0.5 = 12.5 |
> | w · c · r | 0   | 45   | 50    | 260   | 350    | 195    | 137.5           |
>
> CA = 1,037.5 ÷ 82.5 = **12.6** (FM 126, 3 stars).

## How It Is Calculated

```math
w_i = \sum_{t} P(t)\, W_{t,i}
\qquad
\text{CA} = \frac{\sum_i w_i\, c_i\, r_i}{\sum_i w_i\, c_i}
\qquad
c_i = \begin{cases} 1.0 & \text{high confidence} \\ 0.5 & \text{low confidence} \end{cases}
```

- P(t) is the type probability ([Rider Type](06-rider-type.md)). With an override, P = 1 for the chosen type and 0 for the others.
- An attribute without a rating (e.g. no lab test) drops out and the remaining weights renormalise.
- For **Rouleur/TT**, the 20 and 60-min shares use the **flat rating** ([Flat-Ground Index](06-rider-type.md#flat-ground-index-rouleurtt)); every other type's share uses the W/kg rating.
- CA uses current values (84-day bests). It is recalculated nightly, with its history kept in `rider_ca_pa`.

**Weights W (per cent, each type sums to 100)** _(prior, agreed with Kosta)_

| Attribute    | Sprinter | Puncheur | Climber | Rouleur/TT      | All-Rounder |
| ------------ | -------- | -------- | ------- | --------------- | ----------- |
| 5 s          | 25       | 10       | 0       | 5               | 8           |
| 30 s         | 15       | 10       | 5       | 5               | 8           |
| 1 min        | 15       | 20       | 5       | 5               | 12          |
| 5 min        | 5        | 20       | 20      | 10              | 15          |
| 20 min       | 5        | 5        | 25      | 25 (flat index) | 15          |
| 60 min       | 5        | 5        | 15      | 20 (flat index) | 12          |
| Durability   | 25       | 25       | 25      | 25              | 25          |
| VO2max (lab) | 5        | 5        | 5       | 5               | 5           |

Durability is fixed at 25% by a database check.

**Display**

```math
\text{FM scale} = \operatorname{round}(10 \cdot \text{CA}) \qquad
\text{stars} = \frac{\operatorname{round}(2 \cdot \text{CA}/4)}{2}
```

## Settings and Priors

`ca_weights` (Settings → CA Weights); type override in Settings → Rider Profiles.

## In the Code

- `packages/metrics/src/ca.ts` (`currentAbility`, `caOnFmScale`, `caStars`)
- `supabase/functions/compute-ca`; `rider_ca_pa`
- Knowledge base §7

[Metrics index](README.md) · [← Rider Type](06-rider-type.md) · Next: [Potential Ability (PA) →](08-potential-ability.md)

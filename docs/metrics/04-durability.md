# Durability

> How much of their fresh power a rider still has after hours of hard work. Races are usually decided in the final, after three or four hours, so a rider who keeps their power late is worth more than their fresh numbers suggest.

[Metrics index](README.md) · [← The 1–20 Rating Scale](03-ratings.md) · Next: [Physiology (Lab Tests) →](05-physiology.md)

**Where you see it:** Rider profile → Durability panel and Durability Funnel; Squad → Durability; Compare (durability bubbles: fresh → 10 → 20 → 30 kJ/kg).

## How to Read It

Durability is shown as **retained %**: the best power after a given amount of work, as a share of the fresh best for the same duration.

| Retained | Rating | Reading                       |
| -------- | ------ | ----------------------------- |
| 100%     | 18     | no drop at all after the work |
| 95%      | 15     | the pro-level anchor          |
| 90%      | 12     |                               |
| 85%      | 9      | a clear drop late in a ride   |

Work is counted in **kJ per kg** of body weight, so riders of different sizes are compared at the same relative load. As a rough guide, for a 58-kg rider averaging 180 W:

| Bucket   | Work for 58 kg | Reached after about |
| -------- | -------------- | ------------------- |
| 10 kJ/kg | 580 kJ         | 54 minutes          |
| 20 kJ/kg | 1,160 kJ       | 1 h 47 min          |
| 30 kJ/kg | 1,740 kJ       | 2 h 41 min          |

**The funnel.** On the rider profile, the Durability Funnel shows the best 5-min and 20-min power (W/kg) fresh and after 10, 20 and 30 kJ/kg, over the last 84 days. A narrow funnel means a durable rider; a funnel that drops sharply after 20 kJ/kg shows where the rider fades.

## Example

> A rider's fresh 84-day bests are 300 W for 5 min and 250 W for 20 min. Late in long rides over the last 84 days:
>
> |        | After 20 kJ/kg    | After 30 kJ/kg  |
> | ------ | ----------------- | --------------- |
> | 5 min  | 273 W → **91%**   | 264 W → **88%** |
> | 20 min | 232.5 W → **93%** | 225 W → **90%** |
>
> Durability = mean of the four = (91 + 93 + 88 + 90) ÷ 4 = **90.5%**, which rates **12.3** with the durability anchors.

## How It Is Calculated

**Step 1: efforts after work.** For rides over 2 hours with a per-second power stream, the work done is added up second by second:

```math
J(s) = \sum_{i < s} P_i \qquad
\text{start}(k) = \min\{\, s : J(s) \ge k \cdot m \cdot 1000 \,\}
```

P_i is the power in second i (a gap counts as 0 W), m is the body mass nearest the ride date and k is a work bucket in kJ/kg. An effort counts for bucket k when it starts at or after start(k). For each k ∈ {10, 20, 30} kJ/kg and duration d ∈ {1, 5, 20} min, the job stores the best mean power starting at or after start(k).

> For a 60-kg rider, 20 kJ/kg = 1,200 kJ. Only efforts that start after the first 1,200 kJ of the ride count for that bucket.

**Step 2: retained % over 84 days.**

```math
\text{retained}(k, d) = \min\!\left(100,\ 100 \cdot \frac{\max_{84d} \text{power after } k \text{ over } d}{\text{best}_{84d}(d)}\right)
```

**Step 3: the rated value**, the mean of whichever of these four the rider has:

```math
\text{durability} = \operatorname{mean}\{\text{retained}(k,d) : k \in \{20, 30\},\ d \in \{5\text{ min}, 20\text{ min}\}\}
```

It is rated with the durability anchors ([Ratings](03-ratings.md#benchmark-set-female-pro--coggan-provisional-v1)) and stored as **low confidence**.

## Limits

- **It understates durability.** It measures what a rider did late in their rides, not what they could do. Training rides rarely end in a maximal effort, so retained % tends to run low. That is why durability is always low confidence for now and counts at half weight in CA (agreed with Kosta, 23 November 2026). At full weight it would carry 25% of CA.
- **Long rides only.** Riders who rarely ride over 2 hours, or whose long rides have no power stream, have little or no durability data.
- **Needs a body weight** to convert kJ/kg into a point in the ride.
- **Nightly window.** The nightly job looks back 4 days; older rides need a durability backfill ([runbook §10](../runbook.md)).
- **Under review.** How durability is measured and shown is an open question ([Reference](13-reference.md#open-questions)).

## In PA

PA grows durability as a ratio of two growth rates: fresh power grows with the mean of the 5 and 20-min multipliers, post-fatigue power with 1.3. Retained % is never projected above 100 ([Potential Ability](08-potential-ability.md)).

## In the Code

- `packages/metrics/src/durability.ts` (`bestPowerAfterWork`, `retainedPct`)
- `supabase/functions/compute-durability`; `durability_profile(as_of)` SQL; `compute-ratings`
- Knowledge base §6

[Metrics index](README.md) · [← The 1–20 Rating Scale](03-ratings.md) · Next: [Physiology (Lab Tests) →](05-physiology.md)

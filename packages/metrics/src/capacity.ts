// Capacity lens (KB §6, metrics v2; lens agreed with Kosta 30 November 2026,
// numbers [prior]). The best of the last year, each effort discounted by age:
// full value for the grace days, then (1 − k/100) per full week. PA and CA in
// 12 months use it; the ratings shown, rider type and CA use the 84-day best.
// power_profile computes the same in SQL (capacity_w, capacity_wkg).

export interface CapacityPriors {
  windowDays: number
  graceDays: number
  decayPctPerWeek: number
}

/** One effort's value (W or W/kg) and its age in days on the as-of day (0 = that day). */
export interface AgedEffort {
  daysOld: number
  value: number
}

/** max over efforts in the window of value × (1 − k/100)^max(0, ⌊(daysOld − grace) / 7⌋); null without any. */
export function capacityValue(
  efforts: readonly AgedEffort[],
  priors: CapacityPriors,
): number | null {
  let best: number | null = null
  for (const e of efforts) {
    if (e.daysOld < 0 || e.daysOld >= priors.windowDays) continue
    const weeks = Math.max(0, Math.floor((e.daysOld - priors.graceDays) / 7))
    const discounted = e.value * (1 - priors.decayPctPerWeek / 100) ** weeks
    if (best === null || discounted > best) best = discounted
  }
  return best
}

// 60-day Critical Power and FTP estimate from training data (KB §10, metrics v2).
// Training efforts are lower bounds of what a rider can do, so the work–time line
// is fitted as an envelope (on or above every point) rather than by least squares.
// Every threshold comes in through `Cp60Priors` from `model_priors`.

import { daysBetween } from './date.ts'

/** FTP is defined on 20-min power. */
export const FTP_DURATION_S = 1200

/** Slack for "on or above" in joules, so points the line passes through count as touching. */
const WORK_TOLERANCE_J = 1e-6

/** One point on the work–time plane: the best power at a duration, from one activity. */
export interface WorkPoint {
  durationS: number
  watts: number
  activityId: string
}

export interface EnvelopeFit<P extends WorkPoint = WorkPoint> {
  cp: number
  wPrime: number
  /** The two points the line passes through, shorter duration first. */
  touching: [P, P]
  /** Σ (W′ + CP · t − work) over every point, in J. */
  totalGap: number
}

/**
 * The line work = W′ + CP · t lying on or above every point with the smallest
 * total gap. The optimum of this linear programme passes through two points, so
 * every pair with different durations is tried. Ties go to the wider duration
 * span, then to the earlier pair in input order. Null with fewer than two
 * distinct durations or when no line has CP > 0 and W′ > 0.
 */
export function envelopeLine<P extends WorkPoint>(points: readonly P[]): EnvelopeFit<P> | null {
  let best: EnvelopeFit<P> | null = null
  let bestSpan = 0
  for (const [i, a] of points.entries()) {
    for (const b of points.slice(i + 1)) {
      if (a.durationS === b.durationS) continue
      const cp = (b.watts * b.durationS - a.watts * a.durationS) / (b.durationS - a.durationS)
      const wPrime = a.watts * a.durationS - cp * a.durationS
      if (!(cp > 0) || !(wPrime > 0)) continue
      let totalGap = 0
      let feasible = true
      for (const p of points) {
        const gap = wPrime + cp * p.durationS - p.watts * p.durationS
        if (gap < -WORK_TOLERANCE_J) {
          feasible = false
          break
        }
        totalGap += gap
      }
      if (!feasible) continue
      const span = Math.abs(b.durationS - a.durationS)
      const tie = best !== null && Math.abs(totalGap - best.totalGap) <= WORK_TOLERANCE_J
      if (best === null || (!tie && totalGap < best.totalGap) || (tie && span > bestSpan)) {
        best = { cp, wPrime, touching: a.durationS < b.durationS ? [a, b] : [b, a], totalGap }
        bestSpan = span
      }
    }
  }
  return best
}

/** Two-parameter model power at a duration: CP + W′/t (valid for about 2–20 min). */
export function modelledPower(cp: number, wPrime: number, durationS: number): number {
  return cp + wPrime / durationS
}

/** FTP from the model: factor × modelled power at the FTP duration (0.95 × 20-min power). */
export function ftpFromModel(
  cp: number,
  wPrime: number,
  factor: number,
  durationS: number,
): number {
  return factor * modelledPower(cp, wPrime, durationS)
}

/** One activity's best power at one fit duration inside the window. */
export interface Cp60Effort {
  activityId: string
  /** ISO date of the activity. */
  date: string
  durationS: number
  watts: number
  /** A race, a power test, or an intervals.icu-confirmed maximal effort. */
  maximal: boolean
}

export type Cp60Status = 'ok' | 'needs_review' | 'fallback' | 'stale' | 'none'
export type Cp60Confidence = 'high' | 'medium' | 'low'

export interface Cp60Estimate {
  /** ISO date the estimate is for. */
  asOf: string
  status: Cp60Status
  /** Null only with status `none`. */
  confidence: Cp60Confidence | null
  cp: number | null
  wPrime: number | null
  ftp: number | null
  /** The points that set the line, with their dates. */
  efforts: { activityId: string; date: string; durationS: number; watts: number }[]
  /** Failed gates and notes, in plain words for the app. */
  reasons: string[]
}

export interface Cp60Input {
  asOf: string
  efforts: readonly Cp60Effort[]
  bodyMassKg: number | null
  /** The last stored estimate with status `ok` or `needs_review`, before `asOf`. */
  previous: Cp60Estimate | null
}

/** The plausibility bounds per kg (`cp60.cp_wkg_*`, `cp60.wprime_jkg_*`). */
export interface CpPlausibilityBounds {
  cpWkgMin: number
  cpWkgMax: number
  wPrimeJkgMin: number
  wPrimeJkgMax: number
}

export type CpPlausibilityIssue = 'cp_low' | 'cp_high' | 'w_prime_low' | 'w_prime_high'

/**
 * Which per-kg values fall outside the plausibility bounds (KB §10): one gate of
 * the 60-day estimate, and a warning on a Critical Power test. A W′ below the
 * bounds usually means the short effort was not all-out; above, the long one.
 */
export function cpPlausibility(
  cpWkg: number,
  wPrimeJkg: number,
  bounds: CpPlausibilityBounds,
): CpPlausibilityIssue[] {
  const issues: CpPlausibilityIssue[] = []
  if (cpWkg < bounds.cpWkgMin) issues.push('cp_low')
  else if (cpWkg > bounds.cpWkgMax) issues.push('cp_high')
  if (wPrimeJkg < bounds.wPrimeJkgMin) issues.push('w_prime_low')
  else if (wPrimeJkg > bounds.wPrimeJkgMax) issues.push('w_prime_high')
  return issues
}

/** Mirrors the `cp60.*` priors, plus `ftp.factor_20min`. No defaults of its own. */
export interface Cp60Priors extends CpPlausibilityBounds {
  windowDays: number
  durationsS: readonly number[]
  shortMaxS: number
  longMinS: number
  minActivities: number
  jumpReviewPct: number
  jumpReviewDays: number
  fallbackDecayPctPerWeek: number
  staleAfterWeeks: number
  ftpFactor: number
}

function range(min: number, max: number, decimals: number): string {
  return `${min.toFixed(decimals)}–${max.toFixed(decimals)}`
}

/**
 * The 60-day estimate: the best effort per fit duration in the window, the
 * envelope line through them, then the gates (span, distinct activities,
 * plausibility per kg), the jump guard and the confidence. Without a passing fit
 * the last valid estimate decays per full week (`fallback`, then `stale`).
 */
export function estimateCp60(input: Cp60Input, priors: Cp60Priors): Cp60Estimate {
  const { asOf, bodyMassKg, previous } = input
  const durations = new Set(priors.durationsS)
  const inWindow = input.efforts.filter((e) => {
    const age = daysBetween(e.date, asOf)
    return age >= 0 && age < priors.windowDays && durations.has(e.durationS)
  })

  // Best effort per duration; on equal power the first in input order.
  const bestByDuration = new Map<number, Cp60Effort>()
  for (const e of inWindow) {
    const current = bestByDuration.get(e.durationS)
    if (current === undefined || e.watts > current.watts) bestByDuration.set(e.durationS, e)
  }
  const points = [...bestByDuration.values()]
  const fit = envelopeLine(points)

  const reasons: string[] = []
  if (fit === null) {
    reasons.push('not enough efforts')
  } else {
    const [short, long] = fit.touching
    if (!(short.durationS <= priors.shortMaxS && long.durationS >= priors.longMinS)) {
      reasons.push('efforts too close in duration')
    }
    if (new Set(fit.touching.map((p) => p.activityId)).size < priors.minActivities) {
      reasons.push('both efforts from one ride')
    }
    if (bodyMassKg !== null) {
      const issues = cpPlausibility(fit.cp / bodyMassKg, fit.wPrime / bodyMassKg, priors)
      if (issues.includes('cp_low') || issues.includes('cp_high')) {
        reasons.push(`CP outside ${range(priors.cpWkgMin, priors.cpWkgMax, 1)} W/kg`)
      }
      if (issues.includes('w_prime_low') || issues.includes('w_prime_high')) {
        reasons.push(`W′ outside ${range(priors.wPrimeJkgMin, priors.wPrimeJkgMax, 0)} J/kg`)
      }
    }
  }
  const passed = fit !== null && reasons.length === 0
  if (bodyMassKg === null) reasons.push('no body mass')

  if (passed) {
    const maximal = inWindow.some((e) => e.maximal)
    const confidence: Cp60Confidence = maximal && bodyMassKg !== null ? 'high' : 'medium'
    let status: Cp60Status = 'ok'
    if (
      previous?.cp != null &&
      daysBetween(previous.asOf, asOf) <= priors.jumpReviewDays &&
      (Math.abs(fit.cp - previous.cp) / previous.cp) * 100 > priors.jumpReviewPct
    ) {
      status = 'needs_review'
      reasons.push(
        `CP changed more than ${String(priors.jumpReviewPct)}% in under ${String(priors.jumpReviewDays)} days`,
      )
    }
    return {
      asOf,
      status,
      confidence,
      cp: fit.cp,
      wPrime: fit.wPrime,
      ftp: ftpFromModel(fit.cp, fit.wPrime, priors.ftpFactor, FTP_DURATION_S),
      efforts: fit.touching.map((e) => ({
        activityId: e.activityId,
        date: e.date,
        durationS: e.durationS,
        watts: e.watts,
      })),
      reasons,
    }
  }

  if (previous?.cp == null || previous.wPrime == null) {
    return {
      asOf,
      status: 'none',
      confidence: null,
      cp: null,
      wPrime: null,
      ftp: null,
      efforts: [],
      reasons,
    }
  }
  const weeks = Math.max(0, Math.floor(daysBetween(previous.asOf, asOf) / 7))
  const cp = previous.cp * (1 - priors.fallbackDecayPctPerWeek / 100) ** weeks
  return {
    asOf,
    status: weeks > priors.staleAfterWeeks ? 'stale' : 'fallback',
    confidence: 'low',
    cp,
    wPrime: previous.wPrime,
    ftp: ftpFromModel(cp, previous.wPrime, priors.ftpFactor, FTP_DURATION_S),
    efforts: previous.efforts,
    reasons,
  }
}

// compute-cp60 (TODO 12.2, KB §10): the 60-day CP, W′ and FTP estimate per
// squad rider from training data, written to rider_cp_estimates.
//
// The model lives in @prolog/metrics (estimateCp60); this file only gathers its
// inputs. Storage sits behind Cp60Store, so there is no IO here. Show and track
// only: nothing downstream reads the estimate.

import { estimateCp60, type Cp60Effort, type Cp60Estimate, type Cp60Priors } from '@prolog/metrics'
import { priorNumbers, type PriorRow } from './pa.ts'
import type { Rider } from './ratings.ts'
import { addDays } from './sync.ts'

export const CP60_MODEL_VERSION = 'cp60-1'

// Inputs --------------------------------------------------------------------

/** A ride_power_points row: one ride's best power at one fit duration. */
export interface RidePowerPoint {
  athlete_id: string
  activity_id: string
  ride_date: string
  race: boolean
  trainer: boolean
  duration_s: number
  watts: number
  maximal_wbal: boolean
}

/** A power_tests row in the window. */
export interface PowerTestRow {
  id: string
  athlete_id: string
  test_date: string
  activity_id: string | null
  durations_s: number[]
  watts: number[]
}

/** A stored estimate with status ok or needs_review: the previous valid one. */
export interface StoredEstimate {
  athlete_id: string
  as_of: string
  status: Cp60Estimate['status']
  confidence: Cp60Estimate['confidence']
  cp_w: number | null
  w_prime_j: number | null
  ftp_w: number | null
  efforts: Cp60Estimate['efforts']
  reasons: string[]
}

// Output --------------------------------------------------------------------

/** A rider_cp_estimates row (pmax_w is left to the ratings job). */
export interface Cp60Row {
  athlete_id: string
  as_of: string
  status: Cp60Estimate['status']
  confidence: Cp60Estimate['confidence']
  cp_w: number | null
  w_prime_j: number | null
  ftp_w: number | null
  efforts: Cp60Estimate['efforts']
  reasons: string[]
  window_days: number
  model_version: string
  computed_at: string
}

export interface Cp60Store {
  /** The `cp_model` priors and `ftp.factor_20min`. */
  cp60Priors(): Promise<PriorRow[]>
  riders(): Promise<Rider[]>
  bodyMass(asOf: string): Promise<Map<string, number>>
  /** Per rider, the newest estimate before `asOf` with status ok or needs_review. */
  previousEstimates(asOf: string): Promise<Map<string, StoredEstimate>>
  ridePowerPoints(from: string, to: string, secs: readonly number[]): Promise<RidePowerPoint[]>
  powerTests(from: string, to: string): Promise<PowerTestRow[]>
  /** Upserts the rows, then deletes the day's rows computed before `computedAt`. */
  replaceEstimates(asOf: string, computedAt: string, rows: Cp60Row[]): Promise<number>
}

export interface Cp60Result {
  as_of: string
  riders: number
  deleted: number
  /** Riders per status. */
  by_status: Record<Cp60Estimate['status'], number>
}

// Priors --------------------------------------------------------------------

/** The estimate's priors from model_priors; throws when one is missing or malformed. */
export function parseCp60Priors(rows: readonly PriorRow[]): Cp60Priors {
  const number = priorNumbers(rows)
  const durations = rows.find((row) => row.key === 'cp60.durations_s')?.value
  if (
    !Array.isArray(durations) ||
    durations.length < 2 ||
    !durations.every((d): d is number => typeof d === 'number' && Number.isInteger(d) && d > 0)
  ) {
    throw new Error('model_priors cp60.durations_s must be at least two whole seconds')
  }
  const windowDays = number('cp60.window_days')
  if (!(windowDays >= 1)) throw new Error('model_priors cp60.window_days must be at least 1')
  return {
    windowDays,
    durationsS: durations,
    shortMaxS: number('cp60.short_max_s'),
    longMinS: number('cp60.long_min_s'),
    minActivities: number('cp60.min_activities'),
    cpWkgMin: number('cp60.cp_wkg_min'),
    cpWkgMax: number('cp60.cp_wkg_max'),
    wPrimeJkgMin: number('cp60.wprime_jkg_min'),
    wPrimeJkgMax: number('cp60.wprime_jkg_max'),
    jumpReviewPct: number('cp60.jump_review_pct'),
    jumpReviewDays: number('cp60.jump_review_days'),
    fallbackDecayPctPerWeek: number('cp60.fallback_decay_pct_per_week'),
    staleAfterWeeks: number('cp60.stale_after_weeks'),
    ftpFactor: number('ftp.factor_20min'),
  }
}

// Efforts -------------------------------------------------------------------

/**
 * Each rider's efforts in the window. A ride is maximal when it is a race,
 * intervals.icu saw W′ nearly emptied, or a power test was done in it; a test
 * without a ride adds its own efforts as a maximal activity `test:<id>`.
 */
export function effortsByRider(
  points: readonly RidePowerPoint[],
  tests: readonly PowerTestRow[],
): Map<string, Cp60Effort[]> {
  const testRides = new Set(tests.flatMap((t) => (t.activity_id === null ? [] : [t.activity_id])))
  const efforts = new Map<string, Cp60Effort[]>()
  const add = (athleteId: string, effort: Cp60Effort) => {
    const own = efforts.get(athleteId)
    if (own) own.push(effort)
    else efforts.set(athleteId, [effort])
  }
  for (const p of points) {
    add(p.athlete_id, {
      activityId: p.activity_id,
      date: p.ride_date,
      durationS: p.duration_s,
      watts: p.watts,
      maximal: p.race || p.maximal_wbal || testRides.has(p.activity_id),
    })
  }
  for (const t of tests) {
    if (t.activity_id !== null) continue
    for (const [i, durationS] of t.durations_s.entries()) {
      const watts = t.watts[i]
      if (watts === undefined) continue
      add(t.athlete_id, {
        activityId: `test:${t.id}`,
        date: t.test_date,
        durationS,
        watts,
        maximal: true,
      })
    }
  }
  return efforts
}

function previousEstimate(row: StoredEstimate | undefined): Cp60Estimate | null {
  if (!row) return null
  return {
    asOf: row.as_of,
    status: row.status,
    confidence: row.confidence,
    cp: row.cp_w,
    wPrime: row.w_prime_j,
    ftp: row.ftp_w,
    efforts: row.efforts,
    reasons: row.reasons,
  }
}

// Job -----------------------------------------------------------------------

/** Estimates CP, W′ and FTP for every active squad rider and replaces the day's rows. */
export async function runComputeCp60(options: {
  store: Cp60Store
  asOf: string
  now: Date
}): Promise<Cp60Result> {
  const { store, asOf } = options
  const priors = parseCp60Priors(await store.cp60Priors())
  const from = addDays(asOf, -(priors.windowDays - 1))
  const [riders, bodyMass, previous, points, tests] = await Promise.all([
    store.riders(),
    store.bodyMass(asOf),
    store.previousEstimates(asOf),
    store.ridePowerPoints(from, asOf, priors.durationsS),
    store.powerTests(from, asOf),
  ])
  const efforts = effortsByRider(points, tests)
  const computedAt = options.now.toISOString()
  const byStatus: Cp60Result['by_status'] = {
    ok: 0,
    needs_review: 0,
    fallback: 0,
    stale: 0,
    none: 0,
  }
  const rows: Cp60Row[] = riders
    .filter((rider) => rider.in_squad)
    .map((rider) => {
      const estimate = estimateCp60(
        {
          asOf,
          efforts: efforts.get(rider.athlete_id) ?? [],
          bodyMassKg: bodyMass.get(rider.athlete_id) ?? null,
          previous: previousEstimate(previous.get(rider.athlete_id)),
        },
        priors,
      )
      byStatus[estimate.status]++
      return {
        athlete_id: rider.athlete_id,
        as_of: asOf,
        status: estimate.status,
        confidence: estimate.confidence,
        cp_w: estimate.cp,
        w_prime_j: estimate.wPrime,
        ftp_w: estimate.ftp,
        efforts: estimate.efforts,
        reasons: estimate.reasons,
        window_days: priors.windowDays,
        model_version: CP60_MODEL_VERSION,
        computed_at: computedAt,
      }
    })
  const deleted = await store.replaceEstimates(asOf, computedAt, rows)
  return { as_of: asOf, riders: rows.length, deleted, by_status: byStatus }
}

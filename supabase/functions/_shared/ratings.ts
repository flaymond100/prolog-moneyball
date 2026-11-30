// compute-ratings (TODO 7.1, KB §6): rates each rider's attributes 1–20 with
// the active benchmark set and squad-relative, and writes rider_ratings.
//
// The formulas live in @prolog/metrics; this file only gathers their inputs.
// Storage sits behind RatingsStore, so there is no IO here.

import {
  fitOmpd,
  flatEquivalentWkg,
  mean,
  ompdPower,
  ratingFromBenchmark,
  squadRatings,
  untestedDurations,
  type Benchmark,
  type OmpdFit,
} from '@prolog/metrics'
import type { RidePowerPoint } from './cp60.ts'
import { priorNumbers, type PriorRow } from './pa.ts'
import { addDays } from './sync.ts'

export type RatingAttribute =
  'p5s' | 'p30s' | 'p1m' | 'p5m' | 'p20m' | 'p60m' | 'durability' | 'vo2max'
export type Confidence = 'high' | 'low'

/** Effort duration of each power attribute (KB §6). */
const POWER_SECS: ReadonlyMap<RatingAttribute, number> = new Map([
  ['p5s', 5],
  ['p30s', 30],
  ['p1m', 60],
  ['p5m', 300],
  ['p20m', 1200],
  ['p60m', 3600],
])
/** The power–duration curve is fitted to the bests of the last 84 days, like the ratings. */
const CURVE_WINDOW_DAYS = 84

/**
 * Rouleur/TT attributes: rated on the flat-ground index for CA and PA (KB §6–7),
 * and on absolute watts within the squad for the app's W view.
 */
const ROULEUR_ATTRIBUTES: ReadonlySet<RatingAttribute> = new Set(['p20m', 'p60m'])

/**
 * The retained-% values behind the durability rating: 5 and 20 min after 20
 * and 30 kJ/kg (KB §6). The rating uses the mean of those the rider has
 * (agreed with Kosta, 12 November 2026).
 */
const DURABILITY_DURATIONS_S: readonly number[] = [300, 1200]
const DURABILITY_BUCKETS_KJ_KG: readonly number[] = [20, 30]

// Inputs --------------------------------------------------------------------

export interface BenchmarkSet {
  set_id: string
  points: ReadonlyMap<RatingAttribute, Benchmark>
}
/** An active athlete; `in_squad` is false for prospects and alumni. */
export interface Rider {
  athlete_id: string
  in_squad: boolean
}
/** A power_profile(as_of) row: the 84-day bests the ratings use. */
export interface PowerProfileRow {
  athlete_id: string
  attribute: RatingAttribute
  best_84d_w: number | null
  best_84d_wkg: number | null
  confidence: Confidence | null
  /** Best of the last 365 days in W/kg, discounted by age (KB §6 capacity lens). */
  capacity_wkg: number | null
}
/** A durability_profile(as_of) row: retained % of fresh power after work, over 84 days. */
export interface DurabilityProfileRow {
  athlete_id: string
  kj_kg_bucket: number
  duration_s: number
  retained_pct: number | null
}
/** A rider's latest lab VO2max on or before the day. */
export interface Vo2maxRow {
  athlete_id: string
  vo2max_ml_kg_min: number
}

// Output --------------------------------------------------------------------

/** A rider_ratings row. */
export interface RatingRow {
  athlete_id: string
  as_of: string
  set_id: string
  attribute: RatingAttribute
  value: number
  rating: number
  squad_rating: number | null
  confidence: Confidence
  watts: number | null
  watts_squad_rating: number | null
  /** Rated on the fitted curve: no maximal effort at this duration in 84 days (KB §6). */
  modelled: boolean
  /** Flat-equivalent W/kg of the rated value and its rating; 20 and 60 min only (KB §6). */
  flat_wkg: number | null
  flat_rating: number | null
  /** The fitted curve's value in the attribute's unit; null without a fit. */
  curve_value: number | null
  /** Capacity lens (KB §6): never below the rated value; equals it for durability and VO2max. */
  capacity_value: number
  capacity_rating: number
  computed_at: string
}

export interface RatingsStore {
  /** The active benchmark set with its points, or null when no set is active. */
  activeBenchmarks(): Promise<BenchmarkSet | null>
  riders(): Promise<Rider[]>
  powerProfile(asOf: string): Promise<PowerProfileRow[]>
  durabilityProfile(asOf: string): Promise<DurabilityProfileRow[]>
  latestVo2max(asOf: string): Promise<Vo2maxRow[]>
  /** The `curve` and `ratings` priors (KB §6). */
  ratingPriors(): Promise<PriorRow[]>
  ridePowerPoints(from: string, to: string, secs: readonly number[]): Promise<RidePowerPoint[]>
  /** Writes the fitted Pmax into the day's rider_cp_estimates rows that exist. */
  updateCpPmax(asOf: string, pmax: ReadonlyMap<string, number>): Promise<void>
  /**
   * Upserts the rows, then deletes the day's other rows for the set (those
   * computed before `computedAt`); returns how many it deleted.
   */
  replaceRatings(
    asOf: string,
    setId: string,
    computedAt: string,
    rows: RatingRow[],
  ): Promise<number>
}

export interface RatingsResult {
  as_of: string
  set_id: string
  riders: number
  ratings: number
  deleted: number
  /** Power bests left unrated because the rider has no body weight for W/kg. */
  without_weight: number
  /** Attributes with values but no benchmark in the active set. */
  without_benchmark: RatingAttribute[]
  /** Ratings taken from the fitted curve (untested durations). */
  modelled: number
}

// Power–duration curve (KB §6, metrics v2) ------------------------------------

export interface CurvePriors {
  tcpMaxS: number
  tau: number
  gridS: number[]
  untestedRatio: number
}

/** The curve priors from model_priors; throws when one is missing or malformed. */
export function parseCurvePriors(rows: readonly PriorRow[]): CurvePriors {
  const number = priorNumbers(rows)
  const grid = rows.find((row) => row.key === 'curve.grid_s')?.value
  if (
    !Array.isArray(grid) ||
    !grid.every((d): d is number => typeof d === 'number' && Number.isInteger(d) && d > 0)
  ) {
    throw new Error('model_priors curve.grid_s must be whole seconds')
  }
  return {
    tcpMaxS: number('curve.tcp_max_s'),
    tau: number('curve.expectile_tau'),
    gridS: grid,
    untestedRatio: number('curve.untested_ratio'),
  }
}

export interface FlatPriors {
  massExponent: number
  referenceMassKg: number
}

/** The flat-ground index priors from model_priors; throws when one is missing. */
export function parseFlatPriors(rows: readonly PriorRow[]): FlatPriors {
  const number = priorNumbers(rows)
  return {
    massExponent: number('flat.mass_exponent'),
    referenceMassKg: number('flat.reference_mass_kg'),
  }
}

/** One rider's fitted curve: its watts at the rated durations and the untested ones. */
export interface RiderCurve {
  fit: OmpdFit
  curveWatts: ReadonlyMap<RatingAttribute, number>
  untested: ReadonlySet<RatingAttribute>
}

/**
 * Fits each rider's curve to her best power per grid duration over the points
 * given (the 84-day window) and flags the rated durations whose best is below
 * the untested ratio of the curve. Beyond TCPmax the curve counts only when A
 * was fitted.
 */
export function fitRiderCurves(
  points: readonly RidePowerPoint[],
  priors: CurvePriors,
): Map<string, RiderCurve> {
  const grid = new Set(priors.gridS)
  const bests = new Map<string, Map<number, number>>()
  for (const p of points) {
    if (!grid.has(p.duration_s)) continue
    const own = bests.get(p.athlete_id) ?? new Map<number, number>()
    own.set(p.duration_s, Math.max(own.get(p.duration_s) ?? 0, p.watts))
    bests.set(p.athlete_id, own)
  }
  const curves = new Map<string, RiderCurve>()
  for (const [athleteId, best] of bests) {
    const fit = fitOmpd(
      [...best].map(([durationS, watts]) => ({ durationS, watts })),
      { tau: priors.tau, tcpMaxS: priors.tcpMaxS },
    )
    if (!fit) continue
    const curveWatts = new Map<RatingAttribute, number>()
    const rated: { durationS: number; watts: number }[] = []
    for (const [attribute, secs] of POWER_SECS) {
      if (fit.aFitted || secs <= fit.tcpMaxS) {
        curveWatts.set(attribute, ompdPower(secs, fit, fit.tcpMaxS))
      }
      const watts = best.get(secs)
      if (watts !== undefined) rated.push({ durationS: secs, watts })
    }
    const untestedSecs = new Set(untestedDurations(rated, fit, priors.untestedRatio))
    const untested = new Set(
      [...POWER_SECS].flatMap(([attribute, secs]) => (untestedSecs.has(secs) ? [attribute] : [])),
    )
    curves.set(athleteId, { fit, curveWatts, untested })
  }
  return curves
}

// Rating --------------------------------------------------------------------

interface Rated {
  athlete_id: string
  attribute: RatingAttribute
  /** The measured value (84-day best, retained %, VO2max). */
  value: number
  /** The value the rating is taken from: the curve value for an untested duration. */
  ratedValue: number
  curveValue: number | null
  modelled: boolean
  confidence: Confidence
  watts: number | null
  /** Flat-equivalent W/kg of the rated value (20 and 60 min). */
  flatWkg: number | null
  /** The capacity lens value (KB §6). */
  capacityValue: number
}

/** The squad-relative rating of each squad rider's value; null for everyone else. */
function withinSquad(
  rows: readonly Rated[],
  squad: ReadonlySet<string>,
  pick: (row: Rated) => number | null,
): (number | null)[] {
  return squadRatings(rows.map((row) => (squad.has(row.athlete_id) ? pick(row) : null)))
}

/**
 * Rating rows for one day. Every active rider is rated against the benchmark;
 * squad-relative ratings rank squad riders only, so a prospect never moves
 * them. A power best without W/kg is left out, as is an attribute the set
 * has no benchmark for.
 */
export function rateRiders(input: {
  asOf: string
  computedAt: string
  benchmarks: BenchmarkSet
  riders: readonly Rider[]
  powerProfile: readonly PowerProfileRow[]
  durability: readonly DurabilityProfileRow[]
  vo2max: readonly Vo2maxRow[]
  /** Fitted curves per rider; a rider without one is rated on her bests alone. */
  curves?: ReadonlyMap<string, RiderCurve>
  /** Flat-ground index priors; without them no flat rating is written. */
  flat?: FlatPriors
}): { rows: RatingRow[]; withoutWeight: number; withoutBenchmark: RatingAttribute[] } {
  const { asOf, computedAt, benchmarks } = input
  const active = new Set(input.riders.map((rider) => rider.athlete_id))
  const squad = new Set(input.riders.filter((r) => r.in_squad).map((r) => r.athlete_id))

  const byAttribute = new Map<RatingAttribute, Rated[]>()
  const add = (row: Rated) => {
    if (!active.has(row.athlete_id)) return
    const rows = byAttribute.get(row.attribute)
    if (rows) rows.push(row)
    else byAttribute.set(row.attribute, [row])
  }

  let withoutWeight = 0
  for (const row of input.powerProfile) {
    if (row.best_84d_w === null || row.confidence === null) continue // no ride in the window
    if (row.best_84d_wkg === null) {
      if (active.has(row.athlete_id)) withoutWeight++
      continue
    }
    // The curve in W/kg with the body mass of the best effort; an untested
    // duration is rated on it at low confidence (KB §6).
    const curve = input.curves?.get(row.athlete_id)
    const curveWatts = curve?.curveWatts.get(row.attribute)
    const curveValue =
      curveWatts === undefined ? null : (curveWatts * row.best_84d_wkg) / row.best_84d_w
    const modelled = curveValue !== null && curve?.untested.has(row.attribute) === true
    const ratedValue = modelled ? curveValue : row.best_84d_wkg
    // Flat-ground index with the body mass of the best effort (KB §6).
    const flat = input.flat
    const flatWkg =
      flat && ROULEUR_ATTRIBUTES.has(row.attribute)
        ? flatEquivalentWkg(
            ratedValue,
            row.best_84d_w / row.best_84d_wkg,
            flat.massExponent,
            flat.referenceMassKg,
          )
        : null
    add({
      athlete_id: row.athlete_id,
      attribute: row.attribute,
      value: row.best_84d_wkg,
      ratedValue,
      curveValue,
      modelled,
      confidence: modelled ? 'low' : row.confidence,
      watts: ROULEUR_ATTRIBUTES.has(row.attribute) ? row.best_84d_w : null,
      flatWkg,
      // The year's discounted best, never below the current rated value, so an
      // untested duration's curve value carries into capacity too.
      capacityValue: Math.max(row.capacity_wkg ?? ratedValue, ratedValue),
    })
  }
  const retained = new Map<string, number[]>()
  for (const row of input.durability) {
    if (
      row.retained_pct === null ||
      !DURABILITY_DURATIONS_S.includes(row.duration_s) ||
      !DURABILITY_BUCKETS_KJ_KG.includes(row.kj_kg_bucket)
    ) {
      continue
    }
    const own = retained.get(row.athlete_id)
    if (own) own.push(row.retained_pct)
    else retained.set(row.athlete_id, [row.retained_pct])
  }
  for (const [athleteId, values] of retained) {
    const value = mean(values)
    if (value === null) continue
    // Always low for now (agreed with Kosta, 23 November 2026): training rides
    // rarely end in a maximal effort, so retained % tends to understate durability.
    // Low counts at 50% in CA and renders hatched (KB §6).
    add({
      athlete_id: athleteId,
      attribute: 'durability',
      value,
      ratedValue: value,
      curveValue: null,
      modelled: false,
      confidence: 'low',
      watts: null,
      flatWkg: null,
      capacityValue: value,
    })
  }
  for (const row of input.vo2max) {
    add({
      athlete_id: row.athlete_id,
      attribute: 'vo2max',
      value: row.vo2max_ml_kg_min,
      ratedValue: row.vo2max_ml_kg_min,
      curveValue: null,
      modelled: false,
      // As for durability: no confidence rule in KB §6.
      confidence: 'high',
      watts: null,
      flatWkg: null,
      capacityValue: row.vo2max_ml_kg_min,
    })
  }

  const rows: RatingRow[] = []
  const withoutBenchmark: RatingAttribute[] = []
  for (const [attribute, rated] of byAttribute) {
    const benchmark = benchmarks.points.get(attribute)
    if (!benchmark) {
      withoutBenchmark.push(attribute)
      continue
    }
    const squadRating = withinSquad(rated, squad, (row) => row.ratedValue)
    const wattsSquadRating = withinSquad(rated, squad, (row) => row.watts)
    for (const [i, row] of rated.entries()) {
      rows.push({
        athlete_id: row.athlete_id,
        as_of: asOf,
        set_id: benchmarks.set_id,
        attribute,
        value: row.value,
        rating: ratingFromBenchmark(row.ratedValue, benchmark),
        squad_rating: squadRating[i] ?? null,
        confidence: row.confidence,
        watts: row.watts,
        watts_squad_rating: wattsSquadRating[i] ?? null,
        modelled: row.modelled,
        curve_value: row.curveValue,
        flat_wkg: row.flatWkg,
        flat_rating: row.flatWkg === null ? null : ratingFromBenchmark(row.flatWkg, benchmark),
        capacity_value: row.capacityValue,
        capacity_rating: ratingFromBenchmark(row.capacityValue, benchmark),
        computed_at: computedAt,
      })
    }
  }
  return { rows, withoutWeight, withoutBenchmark }
}

// Request -------------------------------------------------------------------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * The day to rate from a request body: `{"as_of": "YYYY-MM-DD"}`, or today
 * when the body has no `as_of`. A future day is refused.
 */
export function parseAsOf(
  body: unknown,
  today: string,
): { ok: true; asOf: string } | { ok: false; error: string } {
  if (body === null || typeof body !== 'object' || !('as_of' in body)) {
    return { ok: true, asOf: today }
  }
  const asOf = body.as_of
  if (typeof asOf !== 'string' || !ISO_DATE.test(asOf) || Number.isNaN(Date.parse(asOf))) {
    return { ok: false, error: 'as_of must be a date, YYYY-MM-DD' }
  }
  if (asOf > today) return { ok: false, error: 'as_of must not be in the future' }
  return { ok: true, asOf }
}

// Job -----------------------------------------------------------------------

/** Rates every active rider as of a day and replaces that day's rider_ratings. */
export async function runComputeRatings(options: {
  store: RatingsStore
  asOf: string
  now: Date
}): Promise<RatingsResult> {
  const { store, asOf } = options
  const benchmarks = await store.activeBenchmarks()
  if (!benchmarks) throw new Error('No benchmark set is active')

  const priorRows = await store.ratingPriors()
  const curvePriors = parseCurvePriors(priorRows)
  const flat = parseFlatPriors(priorRows)
  const [riders, powerProfile, durability, vo2max, points] = await Promise.all([
    store.riders(),
    store.powerProfile(asOf),
    store.durabilityProfile(asOf),
    store.latestVo2max(asOf),
    store.ridePowerPoints(addDays(asOf, -(CURVE_WINDOW_DAYS - 1)), asOf, curvePriors.gridS),
  ])
  const curves = fitRiderCurves(points, curvePriors)
  const computedAt = options.now.toISOString()
  const { rows, withoutWeight, withoutBenchmark } = rateRiders({
    asOf,
    computedAt,
    benchmarks,
    riders,
    powerProfile,
    durability,
    vo2max,
    curves,
    flat,
  })
  const deleted = await store.replaceRatings(asOf, benchmarks.set_id, computedAt, rows)
  await store.updateCpPmax(
    asOf,
    new Map([...curves].map(([athleteId, curve]) => [athleteId, curve.fit.pmax])),
  )
  return {
    as_of: asOf,
    set_id: benchmarks.set_id,
    riders: new Set(rows.map((row) => row.athlete_id)).size,
    ratings: rows.length,
    deleted,
    without_weight: withoutWeight,
    without_benchmark: withoutBenchmark,
    modelled: rows.filter((row) => row.modelled).length,
  }
}

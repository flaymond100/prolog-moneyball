// Test doubles for the sync: an in-memory SyncStore and a scripted intervals.icu.
// Imported by *.test.ts only.

import { IcuClient } from './icu.ts'
import {
  activityVersion,
  type ActivityPowerCurveRow,
  type ActivityRow,
  type AthleteRow,
  type CycleDataRow,
  type IntervalRow,
  type PlannedEventRow,
  type PowerCurveRow,
  type RunResult,
  type SyncStore,
  type WellnessRow,
  type WellnessScope,
} from './sync.ts'

// In-memory store keyed like the tables ---------------------------------------

export class FakeStore implements SyncStore {
  runs = new Map<number, { job: string; params: unknown; result?: RunResult }>()
  athletes = new Map<string, AthleteRow>()
  activities = new Map<string, ActivityRow>()
  intervals = new Map<string, IntervalRow[]>()
  wellness = new Map<string, WellnessRow>()
  cycle = new Map<string, CycleDataRow>()
  curves = new Map<string, PowerCurveRow>()
  activityCurves = new Map<string, ActivityPowerCurveRow>()
  events = new Map<string, PlannedEventRow>()
  season = '2026-10-01'
  consents = new Set<string>()
  activityWrites = 0

  startRun(job: string, params: unknown) {
    const id = this.runs.size + 1
    this.runs.set(id, { job, params })
    return Promise.resolve(id)
  }
  callsTodayValue = 0
  callsToday() {
    return Promise.resolve(this.callsTodayValue)
  }
  finishRun(runId: number, result: RunResult) {
    const run = this.runs.get(runId)
    if (run) run.result = result
    return Promise.resolve()
  }
  seasonStart() {
    return Promise.resolve(this.season)
  }
  cycleConsentAthletes() {
    return Promise.resolve(this.consents)
  }
  // 'all' so most tests see whole records; the scope tests switch it.
  scope: WellnessScope = 'all'
  wellnessScope() {
    return Promise.resolve(this.scope)
  }
  excluded = new Set<string>()
  excludedAthletes() {
    return Promise.resolve(this.excluded)
  }
  upsertAthletes(rows: AthleteRow[]) {
    for (const row of rows) this.athletes.set(row.id, row)
    return Promise.resolve()
  }
  deactivateAthletesExcept(ids: string[]) {
    let n = 0
    for (const row of this.athletes.values()) {
      if (row.active && !ids.includes(row.id)) {
        row.active = false
        n++
      }
    }
    return Promise.resolve(n)
  }
  activityVersions(ids: string[]) {
    const found = new Map<string, string | null>()
    for (const id of ids) {
      const row = this.activities.get(id)
      if (row) found.set(id, activityVersion(row.raw))
    }
    return Promise.resolve(found)
  }
  upsertActivity(row: ActivityRow, intervals: IntervalRow[]) {
    this.activityWrites++
    this.activities.set(row.id, row)
    this.intervals.set(row.id, intervals)
    return Promise.resolve()
  }
  upsertWellness(rows: WellnessRow[]) {
    for (const row of rows) this.wellness.set(`${row.athlete_id}/${row.date}`, row)
    return Promise.resolve()
  }
  upsertCycleData(rows: CycleDataRow[]) {
    for (const row of rows) this.cycle.set(`${row.athlete_id}/${row.date}`, row)
    return Promise.resolve()
  }
  upsertPowerCurves(rows: PowerCurveRow[]) {
    for (const row of rows)
      this.curves.set(`${row.athlete_id}/${row.as_of}/${row.time_window}`, row)
    return Promise.resolve()
  }
  upsertActivityPowerCurves(rows: ActivityPowerCurveRow[]) {
    for (const row of rows) this.activityCurves.set(row.activity_id, row)
    return Promise.resolve()
  }
  replacePlannedEvents(
    athleteId: string,
    from: string,
    toExclusive: string,
    rows: PlannedEventRow[],
  ) {
    for (const row of rows) this.events.set(row.id, row)
    const keep = new Set(rows.map((r) => r.id))
    let deleted = 0
    for (const [id, row] of this.events) {
      const day = row.start_date_local.slice(0, 10)
      if (row.athlete_id === athleteId && day >= from && day < toExclusive && !keep.has(id)) {
        this.events.delete(id)
        deleted++
      }
    }
    return Promise.resolve(deleted)
  }
}

// Scripted intervals.icu ------------------------------------------------------

/** Answers a request from its URL; undefined means "no such route". */
export type Resolver = (url: URL, path: string) => unknown

// Each path maps to a JSON body, or to a Response for error cases. Paths not
// listed go to `fallback` when given; anything unanswered is a 404.
export function api(routes: Record<string, unknown>, fallback?: Resolver) {
  const requests: URL[] = []
  const fetch = (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : input)
    requests.push(url)
    const path = url.pathname.replace('/api/v1', '')
    const route = path in routes ? routes[path] : fallback?.(url, path)
    if (route === undefined) return Promise.resolve(new Response('not found', { status: 404 }))
    if (route instanceof Response) return Promise.resolve(route.clone())
    return Promise.resolve(Response.json(route))
  }
  const client = new IcuClient({
    apiKey: 'test-key',
    fetch,
    sleep: () => Promise.resolve(),
    maxRetries: 0,
    log: () => undefined,
  })
  return { client, requests }
}

// KB §8 PA priors, as seeded in model_priors ----------------------------------

export const PA_PRIOR_ROWS: { key: string; value: unknown }[] = Object.entries({
  'peak_age.sprinter': 28.7,
  'peak_age.all_rounder': 27.0,
  'peak_age.climber': 27.0,
  'peak_age.puncheur': 27.5,
  'peak_age.rouleur_tt': 28.5,
  'peak_age.noise_sd': 1.5,
  'gain.g0_median': 0.1,
  'gain.g0_sigma_factor': 1.5,
  'gain.decay': 0.35,
  'cap.log_sd': 0.4,
  'multiplier.p5s': 0.3,
  'multiplier.p30s': 0.5,
  'multiplier.p1m': 0.7,
  'multiplier.p5m': 1.0,
  'multiplier.p20m': 1.0,
  'multiplier.p60m': 1.1,
  'multiplier.post_fatigue': 1.3,
  'multiplier.vo2max': 0.8,
  'taper.full_years_before_peak': 3,
  'taper.factor_at_peak': 0.3,
  'taper.zero_years_after_peak': 2,
  'taper.decline_from_age': 31,
  'taper.decline_pct_per_year': 0.75,
  'cap.p5m_p60m': 20,
  'cap.p30s_p1m': 12,
  'cap.p5s': 8,
  'cap.vo2max': 10,
  'cap.durability_retained_max': 100,
  'modifier.vo2max_rating_gap': 2,
  'modifier.vo2max_bonus': 0.5,
  'modifier.young_training_age_below': 3,
  'modifier.young_ca_min': 13,
  'modifier.young_bonus': 0.5,
  'pa.draws': 1000,
  'recalibration.shrinkage_n': 20,
}).map(([key, value]) => ({ key, value }))

/** The cp60.* priors from the metrics review (KB §10), plus ftp.factor_20min. */
export const CP60_PRIOR_ROWS: { key: string; value: unknown }[] = Object.entries({
  'cp60.window_days': 60,
  'cp60.durations_s': [120, 180, 240, 300, 420, 600, 720, 900, 1200],
  'cp60.short_max_s': 300,
  'cp60.long_min_s': 600,
  'cp60.min_activities': 2,
  'cp60.cp_wkg_min': 2.0,
  'cp60.cp_wkg_max': 6.0,
  'cp60.wprime_jkg_min': 80,
  'cp60.wprime_jkg_max': 450,
  'cp60.jump_review_pct': 8,
  'cp60.jump_review_days': 14,
  'cp60.fallback_decay_pct_per_week': 0.5,
  'cp60.stale_after_weeks': 6,
  'ftp.factor_20min': 0.95,
}).map(([key, value]) => ({ key, value }))

/** The curve.* priors from the metrics review (KB §6). */
export const CURVE_PRIOR_ROWS: { key: string; value: unknown }[] = Object.entries({
  'curve.tcp_max_s': 1800,
  'curve.expectile_tau': 0.9,
  'curve.grid_s': [
    1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600, 720, 900, 1200, 1800, 2400,
    3600,
  ],
  'curve.untested_ratio': 0.92,
}).map(([key, value]) => ({ key, value }))

/** The flat-ground index priors (KB §6). */
export const FLAT_PRIOR_ROWS: { key: string; value: unknown }[] = [
  { key: 'flat.mass_exponent', value: 0.32 },
  { key: 'flat.reference_mass_kg', value: 60 },
]

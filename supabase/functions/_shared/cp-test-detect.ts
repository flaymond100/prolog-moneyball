// CP test detection (TODO 12.12, KB §10; agreed with Kosta, 16 December 2026):
// saves a Critical Power test on its own for a ride that is paired with the
// planned workout "CP Test Day" or has "#cptest" in its name. The efforts are
// the ride's best power at the test's durations (3 and 12 min), worked out
// from its power stream, so laps and skipped steps do not matter. One
// intervals.icu call per matching ride.
//
// Each ride is looked at once and logged in power_test_detections, so a test the
// coach deletes is not saved again. A ride whose stream cannot be read is left
// for the next night. Storage sits behind CpTestStore, so there is no IO here.

import { bestPowerAfterWork, criticalPower } from '@prolog/metrics'
import { isPerSecond } from './durability.ts'
import { icuStreamsSchema, type IcuClient } from './icu.ts'
import { LOOKBACK_DAYS, addDays, type SyncError } from './sync.ts'

/** app_settings.cp_test_detection. */
export interface CpTestDetectionSetting {
  workoutName: string
  hashtag: string
  /** The test's efforts in seconds, shortest first. */
  durationsS: number[]
}

/** A synced ride in the window that the detection has not looked at yet. */
export interface CandidateRide {
  activity_id: string
  athlete_id: string
  ride_date: string
  name: string | null
  /** The name of the planned workout the ride is paired with, if it is stored. */
  paired_workout_name: string | null
}

export type DetectionTrigger = 'workout' | 'hashtag'

/** A power_test_detections row. */
export interface DetectionRow {
  activity_id: string
  athlete_id: string
  ride_date: string
  trigger: DetectionTrigger
  outcome: 'saved' | 'skipped'
  reason: string | null
  power_test_id: string | null
}

/** A power_tests row the detection saves. */
export interface AutoPowerTest {
  athlete_id: string
  test_date: string
  method: 'cp'
  durations_s: number[]
  watts: number[]
  activity_id: string
  notes: string
  source: 'auto'
}

export interface CpTestStore {
  /** The raw app_settings.cp_test_detection value. */
  cpTestDetection(): Promise<unknown>
  /** Rides dated `from`–`to` with no power_test_detections row. */
  candidateRides(from: string, to: string): Promise<CandidateRide[]>
  /** `athlete_id|test_date` of the CP tests dated `from`–`to`. */
  cpTestDays(from: string, to: string): Promise<Set<string>>
  /** Inserts the test; returns its id. */
  saveTest(test: AutoPowerTest): Promise<string>
  recordDetection(row: DetectionRow): Promise<void>
}

export interface CpTestResult {
  /** Rides that matched the workout or the hashtag this run. */
  matched: number
  saved: number
  skipped: number
  /** Matched but the stream could not be read: tried again next night. */
  waiting: number
  errors: SyncError[]
}

/** The detection setting; throws when it is missing or malformed. */
export function parseCpTestDetection(value: unknown): CpTestDetectionSetting {
  const v = (value ?? {}) as Record<string, unknown>
  const text = (key: string): string => {
    const t = v[key]
    if (typeof t !== 'string' || t.trim() === '') {
      throw new Error(`app_settings cp_test_detection.${key} must be text`)
    }
    return t.trim()
  }
  const workoutName = text('workout_name')
  const hashtag = text('hashtag')
  const durations = v.durations_s
  if (
    !Array.isArray(durations) ||
    durations.length < 2 ||
    !durations.every(
      (d, i): d is number =>
        typeof d === 'number' &&
        Number.isInteger(d) &&
        d >= 120 &&
        d <= 1200 &&
        (i === 0 || d > (durations[i - 1] as number)),
    )
  ) {
    throw new Error(
      'app_settings cp_test_detection.durations_s must be 2–20 min efforts, shortest first',
    )
  }
  return { workoutName, hashtag, durationsS: durations }
}

/** Why a ride counts as a test: its paired workout first, then the hashtag; null if neither. */
export function detectionTrigger(
  ride: Pick<CandidateRide, 'name' | 'paired_workout_name'>,
  setting: Pick<CpTestDetectionSetting, 'workoutName' | 'hashtag'>,
): DetectionTrigger | null {
  const has = (text: string | null, part: string) =>
    text?.toLowerCase().includes(part.toLowerCase()) === true
  if (has(ride.paired_workout_name, setting.workoutName)) return 'workout'
  if (has(ride.name, setting.hashtag)) return 'hashtag'
  return null
}

function minutes(seconds: number): string {
  return seconds % 60 === 0 ? `${String(seconds / 60)}-min` : `${String(seconds)}-s`
}

/**
 * Looks at the rides of the sync's lookback window (the days it re-reads, so a
 * hashtag added later is still seen) and saves a CP test for each one that
 * matches, or logs why not.
 */
export async function runDetectCpTests(options: {
  store: CpTestStore
  client: IcuClient
  asOf: string
}): Promise<CpTestResult> {
  const { store, client, asOf } = options
  const setting = parseCpTestDetection(await store.cpTestDetection())
  const from = addDays(asOf, -LOOKBACK_DAYS)
  const [rides, testDays] = await Promise.all([
    store.candidateRides(from, asOf),
    store.cpTestDays(from, asOf),
  ])

  const result: CpTestResult = { matched: 0, saved: 0, skipped: 0, waiting: 0, errors: [] }
  const ordered = [...rides].sort(
    (a, b) => a.ride_date.localeCompare(b.ride_date) || a.activity_id.localeCompare(b.activity_id),
  )
  for (const ride of ordered) {
    const trigger = detectionTrigger(ride, setting)
    if (trigger === null) continue
    result.matched++
    const base = {
      activity_id: ride.activity_id,
      athlete_id: ride.athlete_id,
      ride_date: ride.ride_date,
      trigger,
    }
    const skip = async (reason: string) => {
      await store.recordDetection({ ...base, outcome: 'skipped', reason, power_test_id: null })
      result.skipped++
    }

    const day = `${ride.athlete_id}|${ride.ride_date}`
    if (testDays.has(day)) {
      await skip('a CP test is already saved for that day')
      continue
    }

    let watts: (number | null)[]
    let time: (number | null)[] | null | undefined
    try {
      const streams = await client.get(
        `/activity/${encodeURIComponent(ride.activity_id)}/streams.json`,
        icuStreamsSchema,
        { types: 'watts,time' },
      )
      watts = streams.find((st) => st.type === 'watts')?.data ?? []
      time = streams.find((st) => st.type === 'time')?.data
    } catch (error) {
      result.waiting++
      result.errors.push({
        athlete_id: ride.athlete_id,
        step: 'cp_tests',
        message: `${ride.activity_id}: ${error instanceof Error ? error.message : String(error)}`,
      })
      continue
    }
    if (!watts.some((w) => w !== null && w > 0)) {
      await skip('no power data in the ride')
      continue
    }
    if (time && !isPerSecond(time)) {
      await skip('the ride is not recorded every second')
      continue
    }

    // Mass does not matter at 0 kJ/kg: these are the ride's fresh bests.
    const efforts = bestPowerAfterWork(watts, 1, [0], setting.durationsS).map((b) => ({
      durationS: b.durationS,
      power: b.watts,
    }))
    const found = new Set(efforts.map((e) => e.durationS))
    const missing = setting.durationsS.filter((d) => !found.has(d))
    if (missing.length > 0) {
      await skip(`the ride is too short for a ${missing.map(minutes).join(' or ')} effort`)
      continue
    }
    if (!criticalPower(efforts)) {
      await skip('the efforts give no valid CP (a longer effort at higher power)')
      continue
    }
    const id = await store.saveTest({
      athlete_id: ride.athlete_id,
      test_date: ride.ride_date,
      method: 'cp',
      durations_s: setting.durationsS,
      // Whole watts, as the coach would enter them.
      watts: efforts.map((e) => Math.round(e.power)),
      activity_id: ride.activity_id,
      notes:
        trigger === 'workout'
          ? `Detected: planned workout "${setting.workoutName}"`
          : `Detected: ${setting.hashtag} in the ride name`,
      source: 'auto',
    })
    testDays.add(day)
    await store.recordDetection({ ...base, outcome: 'saved', reason: null, power_test_id: id })
    result.saved++
  }
  return result
}

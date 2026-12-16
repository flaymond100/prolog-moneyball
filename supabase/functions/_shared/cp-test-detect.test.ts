import { describe, expect, it } from 'vitest'
import {
  detectionTrigger,
  parseCpTestDetection,
  runDetectCpTests,
  type AutoPowerTest,
  type CandidateRide,
  type CpTestStore,
  type DetectionRow,
} from './cp-test-detect.ts'
import { api } from './test-helpers.ts'

const AS_OF = '2026-12-16'
const SETTING = { workout_name: 'CP Test Day', hashtag: '#cptest', durations_s: [180, 720] }

function ride(id: string, patch: Partial<CandidateRide> = {}): CandidateRide {
  return {
    activity_id: id,
    athlete_id: 'a',
    ride_date: '2026-12-15',
    name: 'Morning Ride',
    paired_workout_name: null,
    ...patch,
  }
}

const repeat = (seconds: number, watts: number | null) =>
  Array.from({ length: seconds }, () => watts)

/** The test as ridden: warm-up, 3 min at `p3`, 30 min easy, 12 min at `p12`, cool-down. */
function testRide(p3: number, p12: number): (number | null)[] {
  return [
    ...repeat(1200, 140),
    ...repeat(180, p3),
    ...repeat(1800, 120),
    ...repeat(720, p12),
    ...repeat(600, 100),
  ]
}

function streams(watts: (number | null)[], time = watts.map((_, i) => i)) {
  return [
    { type: 'watts', data: watts },
    { type: 'time', data: time },
  ]
}

class FakeStore implements CpTestStore {
  setting: unknown = SETTING
  rides: CandidateRide[] = []
  days = new Set<string>()
  saved: AutoPowerTest[] = []
  detections: DetectionRow[] = []
  windows: string[] = []

  cpTestDetection() {
    return Promise.resolve(this.setting)
  }
  candidateRides(from: string, to: string) {
    this.windows.push(`${from}..${to}`)
    return Promise.resolve(this.rides)
  }
  cpTestDays() {
    return Promise.resolve(this.days)
  }
  saveTest(test: AutoPowerTest) {
    this.saved.push(test)
    return Promise.resolve(`t${String(this.saved.length)}`)
  }
  recordDetection(row: DetectionRow) {
    this.detections.push(row)
    return Promise.resolve()
  }
}

function detect(store: FakeStore, routes: Record<string, unknown> = {}) {
  const { client, requests } = api(routes)
  return { run: runDetectCpTests({ store, client, asOf: AS_OF }), requests }
}

describe('parseCpTestDetection', () => {
  it('reads the setting, trimmed', () => {
    expect(parseCpTestDetection({ ...SETTING, workout_name: ' CP Test Day ' })).toEqual({
      workoutName: 'CP Test Day',
      hashtag: '#cptest',
      durationsS: [180, 720],
    })
  })

  it('throws on a missing setting, empty text or bad durations', () => {
    expect(() => parseCpTestDetection(null)).toThrow('cp_test_detection.workout_name')
    expect(() => parseCpTestDetection({ ...SETTING, hashtag: ' ' })).toThrow(
      'cp_test_detection.hashtag',
    )
    for (const durations of [[180], [720, 180], [60, 720], [180, 1800], [180, 720.5], 'x']) {
      expect(() => parseCpTestDetection({ ...SETTING, durations_s: durations })).toThrow(
        'durations_s',
      )
    }
  })
})

describe('detectionTrigger', () => {
  const setting = { workoutName: 'CP Test Day', hashtag: '#cptest' }

  it('matches the paired workout first, whatever its capitals', () => {
    expect(
      detectionTrigger({ name: 'x #cptest', paired_workout_name: 'cp test day (retest)' }, setting),
    ).toBe('workout')
  })

  it('then the hashtag in the ride name', () => {
    expect(
      detectionTrigger({ name: 'Zwift - #CPtest', paired_workout_name: 'Endurance' }, setting),
    ).toBe('hashtag')
  })

  it('is null for any other ride', () => {
    expect(detectionTrigger({ name: 'CP test', paired_workout_name: null }, setting)).toBeNull()
    expect(detectionTrigger({ name: null, paired_workout_name: null }, setting)).toBeNull()
  })
})

describe('runDetectCpTests', () => {
  it('saves a test from the paired workout ride, with its best 3 and 12-min power', async () => {
    const store = new FakeStore()
    store.rides = [ride('r1', { paired_workout_name: 'CP Test Day' }), ride('r2')]
    const { run, requests } = detect(store, {
      '/activity/r1/streams.json': streams(testRide(300, 240)),
    })
    const result = await run

    expect(result).toEqual({ matched: 1, saved: 1, skipped: 0, waiting: 0, errors: [] })
    // The sync's lookback days; only the matching ride's stream is read.
    expect(store.windows).toEqual(['2026-12-12..2026-12-16'])
    expect(requests.map((r) => r.pathname)).toEqual(['/api/v1/activity/r1/streams.json'])
    expect(store.saved).toEqual([
      {
        athlete_id: 'a',
        test_date: '2026-12-15',
        method: 'cp',
        durations_s: [180, 720],
        watts: [300, 240],
        activity_id: 'r1',
        notes: 'Detected: planned workout "CP Test Day"',
        source: 'auto',
      },
    ])
    expect(store.detections).toEqual([
      {
        activity_id: 'r1',
        athlete_id: 'a',
        ride_date: '2026-12-15',
        trigger: 'workout',
        outcome: 'saved',
        reason: null,
        power_test_id: 't1',
      },
    ])
  })

  it('saves from the hashtag, rounds to whole watts, and saves one test per rider and day', async () => {
    const store = new FakeStore()
    store.rides = [ride('r2', { name: 'Again #cptest' }), ride('r1', { name: 'Test #cptest' })]
    const watts = testRide(300, 240)
    watts[1200] = 301 // 3-min mean 300.006 W
    const { run, requests } = detect(store, { '/activity/r1/streams.json': streams(watts) })
    const result = await run

    expect(result).toMatchObject({ matched: 2, saved: 1, skipped: 1, waiting: 0 })
    expect(store.saved[0]).toMatchObject({
      activity_id: 'r1',
      watts: [300, 240],
      notes: 'Detected: #cptest in the ride name',
    })
    expect(store.detections.map((d) => [d.activity_id, d.trigger, d.outcome, d.reason])).toEqual([
      ['r1', 'hashtag', 'saved', null],
      ['r2', 'hashtag', 'skipped', 'a CP test is already saved for that day'],
    ])
    // A day already tested needs no stream.
    expect(requests).toHaveLength(1)
  })

  it('leaves a ride whose stream cannot be read for the next night, and reports it', async () => {
    const store = new FakeStore()
    store.rides = [ride('r1', { name: '#cptest' })]
    const { run } = detect(store)
    const result = await run

    expect(result).toMatchObject({ matched: 1, saved: 0, skipped: 0, waiting: 1 })
    expect(result.errors).toEqual([
      { athlete_id: 'a', step: 'cp_tests', message: expect.stringContaining('r1: ') as string },
    ])
    expect(store.detections).toEqual([])
  })

  it('skips, with the reason, rides that cannot give a test', async () => {
    const store = new FakeStore()
    const riders = ['b', 'c', 'd', 'e', 'f', 'g']
    store.rides = riders.map((athlete, i) =>
      ride(`r${String(i + 1)}`, { name: '#cptest', athlete_id: athlete }),
    )
    store.days.add('b|2026-12-15')
    const { run, requests } = detect(store, {
      '/activity/r2/streams.json': streams(repeat(3600, null)),
      '/activity/r3/streams.json': streams(
        testRide(300, 240),
        testRide(300, 240).map((_, i) => i * 2),
      ),
      '/activity/r4/streams.json': streams(repeat(600, 250)),
      '/activity/r5/streams.json': streams(testRide(240, 250)),
      // No time stream: taken as one sample per second.
      '/activity/r6/streams.json': [{ type: 'watts', data: testRide(300, 240) }],
    })
    const result = await run

    expect(result).toMatchObject({ matched: 6, saved: 1, skipped: 5, waiting: 0 })
    expect(store.detections.map((d) => [d.activity_id, d.reason])).toEqual([
      ['r1', 'a CP test is already saved for that day'],
      ['r2', 'no power data in the ride'],
      ['r3', 'the ride is not recorded every second'],
      ['r4', 'the ride is too short for a 12-min effort'],
      ['r5', 'the efforts give no valid CP (a longer effort at higher power)'],
      ['r6', null],
    ])
    expect(requests).toHaveLength(5)
  })

  it('names efforts that are not whole minutes in seconds', async () => {
    const store = new FakeStore()
    store.setting = { ...SETTING, durations_s: [150, 3000 / 3] }
    store.rides = [ride('r1', { name: '#cptest' })]
    const { run } = detect(store, { '/activity/r1/streams.json': streams(repeat(600, 250)) })
    await run

    expect(store.detections[0]?.reason).toBe('the ride is too short for a 1000-s effort')
  })

  it('throws on a broken setting before reading any ride', async () => {
    const store = new FakeStore()
    store.setting = { hashtag: '#cptest' }
    await expect(detect(store).run).rejects.toThrow('workout_name')
    expect(store.windows).toEqual([])
  })
})

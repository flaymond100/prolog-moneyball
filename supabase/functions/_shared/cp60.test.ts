import { modelledPower } from '@prolog/metrics'
import { describe, expect, it } from 'vitest'
import {
  CP60_MODEL_VERSION,
  effortsByRider,
  parseCp60Priors,
  runComputeCp60,
  type Cp60Row,
  type Cp60Store,
  type PowerTestRow,
  type RidePowerPoint,
  type StoredEstimate,
} from './cp60.ts'
import type { Rider } from './ratings.ts'
import { CP60_PRIOR_ROWS } from './test-helpers.ts'

const AS_OF = '2026-11-30'
const NOW = new Date('2026-11-30T03:15:00.000Z')

function point(
  athleteId: string,
  activityId: string,
  durationS: number,
  watts: number,
  flags: Partial<RidePowerPoint> = {},
): RidePowerPoint {
  return {
    athlete_id: athleteId,
    activity_id: activityId,
    ride_date: '2026-11-20',
    race: false,
    trainer: false,
    duration_s: durationS,
    watts,
    maximal_wbal: false,
    ...flags,
  }
}

class FakeCp60Store implements Cp60Store {
  priorRows = CP60_PRIOR_ROWS
  riderRows: Rider[] = [
    { athlete_id: 'a', in_squad: true },
    { athlete_id: 'b', in_squad: true },
    { athlete_id: 'p', in_squad: false },
  ]
  mass = new Map([['a', 60]])
  previous = new Map<string, StoredEstimate>()
  points: RidePowerPoint[] = []
  tests: PowerTestRow[] = []
  calls: { from: string; to: string; secs: readonly number[] }[] = []
  written: Cp60Row[] = []

  cp60Priors() {
    return Promise.resolve(this.priorRows)
  }
  riders() {
    return Promise.resolve(this.riderRows)
  }
  bodyMass() {
    return Promise.resolve(this.mass)
  }
  previousEstimates() {
    return Promise.resolve(this.previous)
  }
  ridePowerPoints(from: string, to: string, secs: readonly number[]) {
    this.calls.push({ from, to, secs })
    return Promise.resolve(this.points)
  }
  powerTests(from: string, to: string) {
    this.calls.push({ from, to, secs: [] })
    return Promise.resolve(this.tests)
  }
  replaceEstimates(_asOf: string, _computedAt: string, rows: Cp60Row[]) {
    this.written = rows
    return Promise.resolve(1)
  }
}

describe('parseCp60Priors', () => {
  it('reads every prior', () => {
    const priors = parseCp60Priors(CP60_PRIOR_ROWS)
    expect(priors).toMatchObject({ windowDays: 60, ftpFactor: 0.95, staleAfterWeeks: 6 })
    expect(priors.durationsS).toHaveLength(9)
  })

  it('throws on missing or malformed priors', () => {
    const without = (key: string) => CP60_PRIOR_ROWS.filter((row) => row.key !== key)
    const withValue = (key: string, value: unknown) =>
      CP60_PRIOR_ROWS.map((row) => (row.key === key ? { key, value } : row))
    expect(() => parseCp60Priors(without('cp60.durations_s'))).toThrow('cp60.durations_s')
    expect(() => parseCp60Priors(withValue('cp60.durations_s', [300]))).toThrow('cp60.durations_s')
    expect(() => parseCp60Priors(withValue('cp60.durations_s', [300, 1.5]))).toThrow(
      'cp60.durations_s',
    )
    expect(() => parseCp60Priors(withValue('cp60.window_days', 0))).toThrow('cp60.window_days')
    expect(() => parseCp60Priors(without('ftp.factor_20min'))).toThrow('ftp.factor_20min')
  })
})

describe('effortsByRider', () => {
  it('flags races, W′bal depletion and test rides as maximal, and adds tests without a ride', () => {
    const efforts = effortsByRider(
      [
        point('a', 'r1', 180, 320, { race: true }),
        point('a', 'r2', 180, 310, { maximal_wbal: true }),
        point('a', 'r3', 1200, 250),
        point('a', 'r4', 1200, 245),
        point('b', 'r5', 300, 280),
      ],
      [
        {
          id: 't1',
          athlete_id: 'a',
          test_date: '2026-11-25',
          activity_id: 'r3',
          durations_s: [1200],
          watts: [250],
        },
        {
          id: 't2',
          athlete_id: 'c',
          test_date: '2026-11-26',
          activity_id: null,
          durations_s: [180, 720],
          watts: [330],
        },
      ],
    )
    expect(efforts.get('a')?.map((e) => [e.activityId, e.maximal])).toEqual([
      ['r1', true],
      ['r2', true],
      ['r3', true],
      ['r4', false],
    ])
    expect(efforts.get('b')).toHaveLength(1)
    // A malformed test (one watts value for two efforts) keeps the effort it can.
    expect(efforts.get('c')).toEqual([
      { activityId: 'test:t2', date: '2026-11-26', durationS: 180, watts: 330, maximal: true },
    ])
  })
})

describe('runComputeCp60', () => {
  it('estimates every squad rider over the window and writes one row each', async () => {
    const store = new FakeCp60Store()
    const p = (t: number) => modelledPower(240, 15000, t)
    store.points = [point('a', 'r1', 180, p(180), { race: true }), point('a', 'r2', 1200, p(1200))]
    // b: no efforts, but a previous estimate four weeks old.
    store.previous.set('b', {
      athlete_id: 'b',
      as_of: '2026-11-02',
      status: 'ok',
      confidence: 'medium',
      cp_w: 250,
      w_prime_j: 18000,
      ftp_w: 251.8,
      efforts: [],
      reasons: [],
    })
    const result = await runComputeCp60({ store, asOf: AS_OF, now: NOW })

    expect(store.calls[0]).toEqual({
      from: '2026-10-02',
      to: AS_OF,
      secs: [120, 180, 240, 300, 420, 600, 720, 900, 1200],
    })
    expect(result).toEqual({
      as_of: AS_OF,
      riders: 2,
      deleted: 1,
      by_status: { ok: 1, needs_review: 0, fallback: 1, stale: 0, none: 0 },
    })
    const [a, b] = store.written
    expect(a).toMatchObject({
      athlete_id: 'a',
      as_of: AS_OF,
      status: 'ok',
      confidence: 'high',
      reasons: [],
      window_days: 60,
      model_version: CP60_MODEL_VERSION,
      computed_at: NOW.toISOString(),
    })
    expect(a?.cp_w).toBeCloseTo(240, 6)
    expect(a?.ftp_w).toBeCloseTo(239.875, 6)
    expect(b).toMatchObject({ athlete_id: 'b', status: 'fallback', confidence: 'low' })
    expect(b?.cp_w).toBeCloseTo(250 * 0.995 ** 4, 6)
    expect(b?.reasons).toEqual(['not enough efforts', 'no body mass'])
  })

  it('writes status none for a squad rider with nothing to go on', async () => {
    const store = new FakeCp60Store()
    store.riderRows = [{ athlete_id: 'a', in_squad: true }]
    await runComputeCp60({ store, asOf: AS_OF, now: NOW })
    expect(store.written).toEqual([
      expect.objectContaining({ athlete_id: 'a', status: 'none', confidence: null, cp_w: null }),
    ])
  })
})

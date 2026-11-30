import { describe, expect, it } from 'vitest'
import {
  MIN_CURVE_POINTS,
  fitOmpd,
  ompdPower,
  untestedDurations,
  type CurvePoint,
  type OmpdParams,
} from './curve-model.ts'

// curve.* priors from the metrics review (KB §6).
const TCP_MAX = 1800
const TAU = 0.9
const RATIO = 0.92
const GRID = [
  1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600, 720, 900, 1200, 1800, 2400,
  3600,
]
const RATED = [5, 30, 60, 300, 1200, 3600]

// Fixture 6: CP 240 W, W′ 15,000 J, Pmax 900 W, A 15 W.
const TRUE: OmpdParams = { cp: 240, wPrime: 15000, pmax: 900, a: 15 }
const curve = (durations: number[], params = TRUE): CurvePoint[] =>
  durations.map((t) => ({ durationS: t, watts: ompdPower(t, params, TCP_MAX) }))

describe('ompdPower', () => {
  it('fixture 6: matches the published values', () => {
    const expected: [number, number][] = [
      [1, 885.69],
      [5, 832.44],
      [15, 723.15],
      [30, 606.43],
      [60, 472.16],
      [120, 364.36],
      [300, 290.0],
      [600, 265.0],
      [1200, 252.5],
      [1800, 248.33],
      [3600, 233.77],
    ]
    for (const [t, watts] of expected) expect(ompdPower(t, TRUE, TCP_MAX)).toBeCloseTo(watts, 2)
  })
})

describe('fitOmpd', () => {
  it('fixture 6: recovers every parameter within 1% from the noiseless grid', () => {
    const fit = fitOmpd(curve(GRID), { tau: TAU, tcpMaxS: TCP_MAX })
    expect(fit).not.toBeNull()
    expect(fit?.aFitted).toBe(true)
    for (const key of ['cp', 'wPrime', 'pmax', 'a'] as const) {
      expect(Math.abs((fit?.[key] ?? 0) - TRUE[key]) / TRUE[key]).toBeLessThan(0.01)
    }
  })

  it('is deterministic', () => {
    const points = curve(GRID).map((p, i) => ({ ...p, watts: p.watts * (1 - (i % 3) * 0.02) }))
    expect(fitOmpd(points, { tau: TAU, tcpMaxS: TCP_MAX })).toEqual(
      fitOmpd(points, { tau: TAU, tcpMaxS: TCP_MAX }),
    )
  })

  it('needs five points with positive duration and power', () => {
    expect(MIN_CURVE_POINTS).toBe(5)
    const four = curve([5, 60, 300, 1200])
    expect(fitOmpd(four, { tau: TAU, tcpMaxS: TCP_MAX })).toBeNull()
    expect(
      fitOmpd([...four, { durationS: 0, watts: 900 }, { durationS: 30, watts: 0 }], {
        tau: TAU,
        tcpMaxS: TCP_MAX,
      }),
    ).toBeNull()
  })

  it('keeps A at 0 without a point beyond TCPmax', () => {
    const fit = fitOmpd(curve(GRID.filter((t) => t <= TCP_MAX)), { tau: TAU, tcpMaxS: TCP_MAX })
    expect(fit?.aFitted).toBe(false)
    expect(fit?.a).toBe(0)
    expect(Math.abs((fit?.cp ?? 0) - 240) / 240).toBeLessThan(0.01)
  })

  it('starts from fallback values without points between 2 and 20 min', () => {
    const fit = fitOmpd(curve([1, 5, 15, 30, 60, 3600]), { tau: TAU, tcpMaxS: TCP_MAX })
    expect(fit).not.toBeNull()
    expect(fit?.pmax).toBeGreaterThan(fit?.cp ?? Infinity)
  })

  it('copes with a shortest point below CP', () => {
    // Out of order on purpose: the shortest point comes last.
    const points = [...curve([120, 300, 600, 1200, 3600]), { durationS: 1, watts: 100 }]
    const fit = fitOmpd(points, { tau: TAU, tcpMaxS: TCP_MAX })
    expect(fit).not.toBeNull()
    expect(fit?.pmax).toBeGreaterThan(fit?.cp ?? Infinity)
  })
})

describe('untestedDurations', () => {
  it('flags nothing on a fully maximal curve', () => {
    const points = curve(GRID)
    const fit = fitOmpd(points, { tau: TAU, tcpMaxS: TCP_MAX })
    if (!fit) throw new Error('no fit')
    const rated = points.filter((p) => RATED.includes(p.durationS))
    expect(untestedDurations(rated, fit, RATIO)).toEqual([])
  })

  it('fixture 7: a 5-s best at 85% of the curve is untested, nothing else', () => {
    const points = curve(GRID).map((p) => (p.durationS === 5 ? { ...p, watts: 707.58 } : p))
    const fit = fitOmpd(points, { tau: TAU, tcpMaxS: TCP_MAX })
    if (!fit) throw new Error('no fit')
    const rated = points.filter((p) => RATED.includes(p.durationS))
    expect(untestedDurations(rated, fit, RATIO)).toEqual([5])
  })

  it('never flags durations beyond TCPmax when A was not fitted', () => {
    const fit = fitOmpd(curve(GRID.filter((t) => t <= TCP_MAX)), { tau: TAU, tcpMaxS: TCP_MAX })
    if (!fit) throw new Error('no fit')
    expect(untestedDurations([{ durationS: 3600, watts: 100 }], fit, RATIO)).toEqual([])
    expect(untestedDurations([{ durationS: 1200, watts: 100 }], fit, RATIO)).toEqual([1200])
  })
})

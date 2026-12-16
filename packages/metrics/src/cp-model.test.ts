import { describe, expect, it } from 'vitest'
import {
  FTP_DURATION_S,
  cpPlausibility,
  envelopeLine,
  estimateCp60,
  ftpFromModel,
  modelledPower,
  type Cp60Effort,
  type Cp60Estimate,
  type Cp60Priors,
  type WorkPoint,
} from './cp-model.ts'

// The cp60.* priors from the metrics review (KB §10), plus ftp.factor_20min.
const PRIORS: Cp60Priors = {
  windowDays: 60,
  durationsS: [120, 180, 240, 300, 420, 600, 720, 900, 1200],
  shortMaxS: 300,
  longMinS: 600,
  minActivities: 2,
  cpWkgMin: 2.0,
  cpWkgMax: 6.0,
  wPrimeJkgMin: 80,
  wPrimeJkgMax: 450,
  jumpReviewPct: 8,
  jumpReviewDays: 14,
  fallbackDecayPctPerWeek: 0.5,
  staleAfterWeeks: 6,
  ftpFactor: 0.95,
}

const AS_OF = '2026-11-30'
const model = (cp: number, wPrime: number, t: number) => modelledPower(cp, wPrime, t)

function effort(
  durationS: number,
  watts: number,
  activityId: string,
  date = '2026-11-20',
  maximal = false,
): Cp60Effort {
  return { activityId, date, durationS, watts, maximal }
}

// Fixture 1: CP 240 W, W′ 15,000 J at 180, 300, 720 and 1200 s, plus submaximal
// points at 240 s (90%) and 600 s (93%), each from a different activity.
function fixture1(): Cp60Effort[] {
  return [
    effort(180, model(240, 15000, 180), 'a1'),
    effort(240, model(240, 15000, 240) * 0.9, 'a2'),
    effort(300, model(240, 15000, 300), 'a3'),
    effort(600, model(240, 15000, 600) * 0.93, 'a4'),
    effort(720, model(240, 15000, 720), 'a5'),
    effort(1200, model(240, 15000, 1200), 'a6'),
  ]
}

function previous(cp: number, asOf: string, status: Cp60Estimate['status'] = 'ok'): Cp60Estimate {
  return {
    asOf,
    status,
    confidence: 'medium',
    cp,
    wPrime: 15000,
    ftp: ftpFromModel(cp, 15000, 0.95, 1200),
    efforts: [{ activityId: 'old', date: asOf, durationS: 300, watts: 300 }],
    reasons: [],
  }
}

describe('modelledPower and ftpFromModel', () => {
  it('gives CP + W′/t and the factor of 20-min model power', () => {
    expect(modelledPower(240, 15000, 300)).toBe(290)
    expect(FTP_DURATION_S).toBe(1200)
    expect(ftpFromModel(240, 15000, 0.95, FTP_DURATION_S)).toBeCloseTo(239.875, 9)
  })
})

describe('envelopeLine', () => {
  it('recovers the line through the maximal points, above the submaximal ones', () => {
    const fit = envelopeLine(fixture1())
    expect(fit?.cp).toBeCloseTo(240, 6)
    expect(fit?.wPrime).toBeCloseTo(15000, 3)
    // Every exact pair gives the same line: the widest span wins the tie.
    expect(fit?.touching.map((p) => p.durationS)).toEqual([180, 1200])
  })

  it('orders the touching points by duration whatever the input order', () => {
    const fit = envelopeLine([
      { durationS: 1200, watts: 252.5, activityId: 'b' },
      { durationS: 300, watts: 290, activityId: 'a' },
    ])
    expect(fit?.touching.map((p) => p.activityId)).toEqual(['a', 'b'])
    expect(fit?.totalGap).toBeCloseTo(0, 6)
  })

  it('keeps the earlier pair on a full tie', () => {
    // Points on one line with equal spans: (300, 600) and (600, 900) tie; (300, 900) is wider.
    const point = (t: number, activityId: string): WorkPoint => ({
      durationS: t,
      watts: model(250, 12000, t),
      activityId,
    })
    const pts = [point(300, 'p0'), point(600, 'p1'), point(900, 'p2')]
    expect(envelopeLine(pts)?.touching.map((p) => p.durationS)).toEqual([300, 900])
    expect(
      envelopeLine([point(300, 'p0'), point(600, 'p1'), point(600, 'dup')])?.touching.map(
        (p) => p.activityId,
      ),
    ).toEqual(['p0', 'p1'])
  })

  it('lies on or above every point', () => {
    const pts: WorkPoint[] = [
      { durationS: 120, watts: 400, activityId: 'x' },
      { durationS: 300, watts: 320, activityId: 'y' },
      { durationS: 1200, watts: 250, activityId: 'z' },
    ]
    const fit = envelopeLine(pts)
    expect(fit).not.toBeNull()
    for (const p of pts) {
      expect((fit?.wPrime ?? 0) + (fit?.cp ?? 0) * p.durationS).toBeGreaterThanOrEqual(
        p.watts * p.durationS - 1e-6,
      )
    }
  })

  it('is null with fewer than two durations or no positive line', () => {
    expect(envelopeLine([])).toBeNull()
    expect(envelopeLine([{ durationS: 300, watts: 300, activityId: 'a' }])).toBeNull()
    expect(
      envelopeLine([
        { durationS: 300, watts: 300, activityId: 'a' },
        { durationS: 300, watts: 290, activityId: 'b' },
      ]),
    ).toBeNull()
    // A longer effort at higher power: W′ would be negative.
    expect(
      envelopeLine([
        { durationS: 300, watts: 250, activityId: 'a' },
        { durationS: 1200, watts: 260, activityId: 'b' },
      ]),
    ).toBeNull()
    // Work falling with time: CP would be negative.
    expect(
      envelopeLine([
        { durationS: 120, watts: 1000, activityId: 'a' },
        { durationS: 1200, watts: 50, activityId: 'b' },
      ]),
    ).toBeNull()
  })
})

describe('cpPlausibility', () => {
  const bounds = { cpWkgMin: 2, cpWkgMax: 6, wPrimeJkgMin: 80, wPrimeJkgMax: 450 }

  it('flags a W′ too low: 3 min at 251 W and 12 min at 246 W for a 60 kg rider', () => {
    // CP 244.3 W (4.07 W/kg), W′ 1,200 J (20 J/kg): the 3-min effort was not all-out.
    expect(cpPlausibility(244.3 / 60, 1200 / 60, bounds)).toEqual(['w_prime_low'])
  })

  it('passes values inside the bounds, the bounds themselves included', () => {
    expect(cpPlausibility(3.6, 240, bounds)).toEqual([])
    expect(cpPlausibility(2, 80, bounds)).toEqual([])
    expect(cpPlausibility(6, 450, bounds)).toEqual([])
  })

  it('names each value outside, low or high', () => {
    expect(cpPlausibility(1.9, 460, bounds)).toEqual(['cp_low', 'w_prime_high'])
    expect(cpPlausibility(6.1, 79, bounds)).toEqual(['cp_high', 'w_prime_low'])
  })
})

describe('estimateCp60', () => {
  it('fixture 1: CP 240 W, W′ 15,000 J and FTP 239.875 W', () => {
    const e = estimateCp60(
      { asOf: AS_OF, efforts: fixture1(), bodyMassKg: 60, previous: null },
      PRIORS,
    )
    expect(e.status).toBe('ok')
    expect(e.confidence).toBe('medium')
    expect(e.cp).toBeCloseTo(240, 6)
    expect(e.wPrime).toBeCloseTo(15000, 3)
    expect(e.ftp).toBeCloseTo(239.875, 6)
    expect(e.efforts).toEqual([
      expect.objectContaining({ activityId: 'a1', durationS: 180, date: '2026-11-20' }),
      expect.objectContaining({ activityId: 'a6', durationS: 1200 }),
    ])
    expect(e.reasons).toEqual([])
  })

  it('is high confidence with a maximal effort in the window and a body mass', () => {
    const efforts = [...fixture1(), effort(120, 300, 'race', '2026-11-01', true)]
    expect(
      estimateCp60({ asOf: AS_OF, efforts, bodyMassKg: 60, previous: null }, PRIORS).confidence,
    ).toBe('high')
  })

  it('skips plausibility without a body mass and caps confidence at medium', () => {
    const efforts = [...fixture1(), effort(120, 300, 'race', '2026-11-01', true)]
    const e = estimateCp60({ asOf: AS_OF, efforts, bodyMassKg: null, previous: null }, PRIORS)
    expect(e.status).toBe('ok')
    expect(e.confidence).toBe('medium')
    expect(e.reasons).toEqual(['no body mass'])
  })

  it('uses only efforts in the window and at the fit durations, keeping the best per duration', () => {
    const efforts = [
      ...fixture1(),
      effort(300, 400, 'old', '2026-09-30'), // 61 days before: outside
      effort(300, 400, 'future', '2026-12-01'), // after the as-of day
      effort(60, 600, 'short'), // not a fit duration
      effort(300, model(240, 15000, 300) - 5, 'weaker'),
      effort(300, model(240, 15000, 300), 'same'), // equal power: the first stays
    ]
    const e = estimateCp60({ asOf: AS_OF, efforts, bodyMassKg: 60, previous: null }, PRIORS)
    expect(e.cp).toBeCloseTo(240, 6)
    // The window's first day (59 days back) still counts.
    const edge = estimateCp60(
      {
        asOf: AS_OF,
        efforts: [
          effort(180, model(250, 15000, 180), 'e1', '2026-10-02'),
          effort(1200, model(250, 15000, 1200), 'e2'),
        ],
        bodyMassKg: 60,
        previous: null,
      },
      PRIORS,
    )
    expect(edge.cp).toBeCloseTo(250, 6)
  })

  it('fixture 2: points at 300 and 420 s only fail the span gate', () => {
    const e = estimateCp60(
      {
        asOf: AS_OF,
        efforts: [
          effort(300, model(240, 15000, 300), 'a'),
          effort(420, model(240, 15000, 420), 'b'),
        ],
        bodyMassKg: 60,
        previous: null,
      },
      PRIORS,
    )
    expect(e.status).toBe('none')
    expect(e.confidence).toBeNull()
    expect(e.cp).toBeNull()
    expect(e.reasons).toEqual(['efforts too close in duration'])
  })

  it('needs the two touching points from different activities', () => {
    const e = estimateCp60(
      {
        asOf: AS_OF,
        efforts: [
          effort(180, model(240, 15000, 180), 'one'),
          effort(1200, model(240, 15000, 1200), 'one'),
        ],
        bodyMassKg: 60,
        previous: null,
      },
      PRIORS,
    )
    expect(e.reasons).toEqual(['both efforts from one ride'])
  })

  it('fixture 3: CP and W′ outside the plausible range per kg', () => {
    const tooStrong = estimateCp60(
      {
        asOf: AS_OF,
        efforts: [
          effort(180, model(390, 15000, 180), 'a'),
          effort(1200, model(390, 15000, 1200), 'b'),
        ],
        bodyMassKg: 60,
        previous: null,
      },
      PRIORS,
    )
    expect(tooStrong.reasons).toEqual(['CP outside 2.0–6.0 W/kg'])
    const tinyWPrime = estimateCp60(
      {
        asOf: AS_OF,
        efforts: [
          effort(180, model(240, 2400, 180), 'a'),
          effort(1200, model(240, 2400, 1200), 'b'),
        ],
        bodyMassKg: 60,
        previous: null,
      },
      PRIORS,
    )
    expect(tinyWPrime.reasons).toEqual(['W′ outside 80–450 J/kg'])
    const weak = estimateCp60(
      {
        asOf: AS_OF,
        efforts: [
          effort(180, model(100, 30000, 180), 'a'),
          effort(1200, model(100, 30000, 1200), 'b'),
        ],
        bodyMassKg: 60,
        previous: null,
      },
      PRIORS,
    )
    expect(weak.reasons).toEqual(['CP outside 2.0–6.0 W/kg', 'W′ outside 80–450 J/kg'])
  })

  it('reports too few efforts', () => {
    const e = estimateCp60({ asOf: AS_OF, efforts: [], bodyMassKg: null, previous: null }, PRIORS)
    expect(e).toEqual({
      asOf: AS_OF,
      status: 'none',
      confidence: null,
      cp: null,
      wPrime: null,
      ftp: null,
      efforts: [],
      reasons: ['not enough efforts', 'no body mass'],
    })
  })

  it('fixture 4: a CP jump above 8% within 14 days needs review', () => {
    const efforts = [
      effort(180, model(250, 15000, 180), 'a'),
      effort(1200, model(250, 15000, 1200), 'b'),
    ]
    const e = estimateCp60(
      { asOf: AS_OF, efforts, bodyMassKg: 60, previous: previous(230, '2026-11-23') },
      PRIORS,
    )
    expect(e.status).toBe('needs_review')
    expect(e.cp).toBeCloseTo(250, 6)
    expect(e.reasons).toEqual(['CP changed more than 8% in under 14 days'])
    // The same jump against an older estimate, or a small change, is fine.
    const older = estimateCp60(
      { asOf: AS_OF, efforts, bodyMassKg: 60, previous: previous(230, '2026-11-15') },
      PRIORS,
    )
    expect(older.status).toBe('ok')
    const small = estimateCp60(
      { asOf: AS_OF, efforts, bodyMassKg: 60, previous: previous(245, '2026-11-23') },
      PRIORS,
    )
    expect(small.status).toBe('ok')
  })

  it('fixture 5: falls back on the last valid CP, decayed per full week, then goes stale', () => {
    const prev = previous(250, '2026-11-09')
    const fallback = estimateCp60(
      { asOf: AS_OF, efforts: [], bodyMassKg: 60, previous: prev },
      PRIORS,
    )
    expect(fallback.status).toBe('fallback')
    expect(fallback.confidence).toBe('low')
    expect(fallback.cp).toBeCloseTo(246.27, 2)
    expect(fallback.wPrime).toBe(15000)
    expect(fallback.ftp).toBeCloseTo(0.95 * (246.2688 + 15000 / 1200), 3)
    expect(fallback.efforts).toEqual(prev.efforts)
    const sixWeeks = estimateCp60(
      { asOf: '2026-11-30', efforts: [], bodyMassKg: 60, previous: previous(250, '2026-10-19') },
      PRIORS,
    )
    expect(sixWeeks.status).toBe('fallback')
    const stale = estimateCp60(
      { asOf: AS_OF, efforts: [], bodyMassKg: 60, previous: previous(250, '2026-10-12') },
      PRIORS,
    )
    expect(stale.status).toBe('stale')
    // A previous estimate dated after the as-of day does not decay.
    const ahead = estimateCp60(
      { asOf: AS_OF, efforts: [], bodyMassKg: 60, previous: previous(250, '2026-12-02') },
      PRIORS,
    )
    expect(ahead.cp).toBe(250)
  })

  it('gives none when the previous estimate has no values', () => {
    const noCp = { ...previous(250, '2026-11-23'), cp: null }
    const noWPrime = { ...previous(250, '2026-11-23'), wPrime: null }
    for (const prev of [noCp, noWPrime]) {
      expect(
        estimateCp60({ asOf: AS_OF, efforts: [], bodyMassKg: 60, previous: prev }, PRIORS).status,
      ).toBe('none')
    }
    // A passing fit ignores a previous estimate without CP for the jump guard.
    const efforts = [
      effort(180, model(250, 15000, 180), 'a'),
      effort(1200, model(250, 15000, 1200), 'b'),
    ]
    expect(
      estimateCp60({ asOf: AS_OF, efforts, bodyMassKg: 60, previous: noCp }, PRIORS).status,
    ).toBe('ok')
  })

  it('is deterministic', () => {
    const input = { asOf: AS_OF, efforts: fixture1(), bodyMassKg: 60, previous: null }
    expect(estimateCp60(input, PRIORS)).toEqual(estimateCp60(input, PRIORS))
  })
})

import { describe, expect, it } from 'vitest'
import { capacityValue } from './capacity.ts'

const PRIORS = { windowDays: 365, graceDays: 84, decayPctPerWeek: 0.5 }

describe('capacityValue', () => {
  it('fixture 9: discounts by full weeks beyond the grace days', () => {
    // 210 days old: 18 weeks beyond 84 days.
    expect(capacityValue([{ daysOld: 210, value: 5.0 }], PRIORS)).toBeCloseTo(4.569, 3)
    // With a current 84-day best of 4.6, that best wins.
    expect(
      capacityValue(
        [
          { daysOld: 210, value: 5.0 },
          { daysOld: 10, value: 4.6 },
        ],
        PRIORS,
      ),
    ).toBeCloseTo(4.6, 10)
    // Order does not matter: a later, smaller value never replaces the best.
    expect(
      capacityValue(
        [
          { daysOld: 10, value: 4.6 },
          { daysOld: 210, value: 5.0 },
        ],
        PRIORS,
      ),
    ).toBeCloseTo(4.6, 10)
    // 120 days old: 5 full weeks.
    expect(capacityValue([{ daysOld: 120, value: 4.9 }], PRIORS)).toBeCloseTo(4.779, 3)
  })

  it('keeps full value within the grace days and ignores efforts outside the window', () => {
    expect(capacityValue([{ daysOld: 84, value: 5 }], PRIORS)).toBe(5)
    expect(capacityValue([{ daysOld: 90, value: 5 }], PRIORS)).toBe(5)
    expect(capacityValue([{ daysOld: 91, value: 5 }], PRIORS)).toBeCloseTo(4.975, 10)
    expect(capacityValue([{ daysOld: 365, value: 9 }], PRIORS)).toBeNull()
    expect(capacityValue([{ daysOld: -1, value: 9 }], PRIORS)).toBeNull()
    expect(capacityValue([], PRIORS)).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { flatEquivalentWkg } from './flat.ts'

describe('flatEquivalentWkg', () => {
  it('fixture 8: reference mass 60 kg, exponent 0.32', () => {
    expect(flatEquivalentWkg(4.4, 52, 0.32, 60)).toBeCloseTo(3.992, 3)
    expect(flatEquivalentWkg(4.2, 60, 0.32, 60)).toBeCloseTo(4.2, 10)
    expect(flatEquivalentWkg(3.8, 70, 0.32, 60)).toBeCloseTo(4.22, 3)
  })

  it('ranks like watts per kg^0.32', () => {
    const a = { wkg: 4.4, kg: 52 }
    const b = { wkg: 3.8, kg: 70 }
    const flat = (r: typeof a) => flatEquivalentWkg(r.wkg, r.kg, 0.32, 60)
    const perKg032 = (r: typeof a) => (r.wkg * r.kg) / r.kg ** 0.32
    expect(flat(a) < flat(b)).toBe(perKg032(a) < perKg032(b))
  })
})

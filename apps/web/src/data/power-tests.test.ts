import { describe, expect, it } from 'vitest'
import { cpTestWarning, powerTestResult } from '@/data/power-tests.ts'
import type { PowerTest } from '@/data/types.ts'

const BOUNDS = { cpWkgMin: 2, cpWkgMax: 6, wPrimeJkgMin: 80, wPrimeJkgMax: 450 }

/** A CP test of 3 and 12 min at the given watts. */
function cpTest(w3: number, w12: number, kg: number | null): PowerTest {
  return {
    date: '2026-12-16',
    method: 'cp',
    efforts: [
      { durationS: 180, watts: w3, wkg: kg === null ? null : w3 / kg },
      { durationS: 720, watts: w12, wkg: kg === null ? null : w12 / kg },
    ],
    notes: null,
  }
}

function warning(test: PowerTest): string | null {
  const result = powerTestResult(test, 0.95)
  if (!result) throw new Error('no result')
  return cpTestWarning(result, BOUNDS)
}

describe('cpTestWarning', () => {
  it('warns when the 3-min effort was not all-out (W′ 20 J/kg)', () => {
    const w = warning(cpTest(251, 246, 60))
    expect(w).toMatch(/^W′ 20 J\/kg is below 80: the short effort was probably not all-out\./)
    expect(w).toMatch(/Consider a retest\.$/)
  })

  it('says nothing for a plausible test (3 min at 300 W, 12 min at 240 W, 60 kg)', () => {
    expect(warning(cpTest(300, 240, 60))).toBeNull()
  })

  it('warns about the long effort when W′ is too high', () => {
    expect(warning(cpTest(420, 200, 60))).toMatch(/the long effort/)
  })

  it('checks CP per kg', () => {
    expect(warning(cpTest(140, 100, 60))).toMatch(/^CP 1\.\d\d W\/kg is outside 2\.0–6\.0/)
  })

  it('says nothing without a body mass, or for an FTP test', () => {
    expect(warning(cpTest(251, 246, null))).toBeNull()
    const ftp = powerTestResult(
      {
        date: '2026-12-16',
        method: 'ftp_20min',
        efforts: [{ durationS: 1200, watts: 260, wkg: 4.3 }],
        notes: null,
      },
      0.95,
    )
    expect(ftp && cpTestWarning(ftp, BOUNDS)).toBeNull()
  })
})

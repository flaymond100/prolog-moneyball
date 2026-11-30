import { describe, expect, it } from 'vitest'
import {
  formatCheck,
  isInside,
  parseCsv,
  parseCurves,
  parseNumberArray,
  parseTests,
  resolvePath,
  runCp60Check,
} from './cp60-check.ts'
import { parseCp60Priors } from './cp60.ts'
import curvesCsv from './fixtures/cp60-curves.csv?raw'
import testsCsv from './fixtures/cp60-tests.csv?raw'
import { CP60_PRIOR_ROWS } from './test-helpers.ts'

const PRIORS = parseCp60Priors(CP60_PRIOR_ROWS)

describe('parseCsv', () => {
  it('reads quoted fields, doubled quotes, CRLF and empty cells', () => {
    expect(parseCsv('a,b,c\r\n1,"x, y","say ""hi"""\r\n2,,\n')).toEqual([
      { a: '1', b: 'x, y', c: 'say "hi"' },
      { a: '2', b: '', c: '' },
    ])
    expect(parseCsv('a,b\n1,2')).toEqual([{ a: '1', b: '2' }])
    expect(parseCsv('a,b\n1')).toEqual([{ a: '1', b: '' }])
    expect(parseCsv('')).toEqual([])
    expect(parseCsv('\n\n')).toEqual([])
  })

  it('reads Postgres and JSON number arrays', () => {
    expect(parseNumberArray('{120,180, 300}', 'secs')).toEqual([120, 180, 300])
    expect(parseNumberArray('[1.5,2]', 'watts')).toEqual([1.5, 2])
    expect(parseNumberArray('{}', 'secs')).toEqual([])
    expect(() => parseNumberArray('{1,x}', 'secs')).toThrow('secs: not a number: x')
  })

  it('names the row and column of a bad cell', () => {
    const header =
      'athlete_id,activity_id,ride_date,race,icu_rolling_cp,icu_rolling_ftp,secs,watts\n'
    expect(() => parseCurves(`${header}a,r,2026-11-01,t,abc,,{1},{2}`)).toThrow(
      'curves row 2: icu_rolling_cp: not a number: abc',
    )
    expect(() => parseCurves(`${header}a,r,2026-11-01,t,,,"{1,2}",{2}`)).toThrow(
      'curves row 2: secs and watts differ in length',
    )
    expect(() => parseCurves(`${header},r,2026-11-01,t,,,{1},{2}`)).toThrow(
      'curves row 2: missing athlete_id',
    )
    expect(() => parseTests('athlete_id,test_date,at_w\na,,200')).toThrow(
      'tests row 2: missing test_date',
    )
  })

  it('parses the fixture exports', () => {
    const curves = parseCurves(curvesCsv)
    expect(curves).toHaveLength(4)
    expect(curves[0]).toMatchObject({ athleteId: 'x1', race: true, secs: [120, 180, 300] })
    expect(curves[1]).toMatchObject({ icuRollingCp: 238, icuRollingFtp: 236 })
    expect(parseTests(testsCsv)).toEqual([
      { athleteId: 'x1', testDate: '2026-11-25', atW: 245 },
      { athleteId: 'x3', testDate: '2026-10-01', atW: null },
    ])
  })
})

describe('path guard', () => {
  const repo = '/Users/k/prolog-moneyball'
  it('resolves relative paths and dot segments', () => {
    expect(resolvePath('data/x.csv', repo)).toBe(`${repo}/data/x.csv`)
    expect(resolvePath('../prolog-data/x.csv', `${repo}/`)).toBe('/Users/k/prolog-data/x.csv')
    expect(resolvePath('/tmp/a/../b.csv', repo)).toBe('/tmp/b.csv')
    expect(resolvePath('/', repo)).toBe('/')
  })

  it('refuses the repo and anything inside it, but not a sibling with the same prefix', () => {
    expect(isInside(repo, repo)).toBe(true)
    expect(isInside(`${repo}/supabase/x.csv`, `${repo}/`)).toBe(true)
    expect(isInside(resolvePath('x/../../prolog-moneyball/a.csv', repo), repo)).toBe(true)
    expect(isInside('/Users/k/prolog-moneyball-data/a.csv', repo)).toBe(false)
    expect(isInside('/Users/k/prolog-data/a.csv', repo)).toBe(false)
  })
})

describe('runCp60Check', () => {
  it('runs the fixture: today and each test date per rider, ids only', () => {
    const rows = runCp60Check(parseCurves(curvesCsv), parseTests(testsCsv), PRIORS, '2026-11-30')
    expect(rows.map((r) => [r.athleteId, r.asOf, r.status])).toEqual([
      ['x1', '2026-11-25', 'ok'],
      ['x1', '2026-11-30', 'ok'],
      ['x2', '2026-11-30', 'none'],
      ['x3', '2026-10-01', 'none'],
      ['x3', '2026-11-30', 'none'],
    ])
    const [atTest] = rows
    expect(atTest?.cp).toBeCloseTo(240, 6)
    expect(atTest?.wPrime).toBeCloseTo(15000, 3)
    expect(atTest?.ftp).toBeCloseTo(239.875, 6)
    // No body mass in the export: medium at best.
    expect(atTest?.confidence).toBe('medium')
    expect(atTest).toMatchObject({ icuRollingCp: 238, icuRollingFtp: 236, labAt: 245 })
    expect(atTest?.cpMinusAt).toBeCloseTo(-5, 6)
    expect(rows[2]).toMatchObject({ cp: null, labAt: null, cpMinusAt: null, icuRollingCp: null })
  })

  it('formats a table without names', () => {
    const rows = runCp60Check(parseCurves(curvesCsv), parseTests(testsCsv), PRIORS, '2026-11-30')
    const text = formatCheck(rows)
    const lines = text.split('\n')
    expect(lines[0]).toMatch(/^athlete\s+as_of\s+status\s+confidence\s+cp_w/)
    expect(lines[1]).toMatch(
      /^x1\s+2026-11-25\s+ok\s+medium\s+240\s+15\.0\s+240\s+238\s+236\s+245\s+-5$/,
    )
    expect(lines[3]).toMatch(/^x2\s+2026-11-30\s+none\s+–/)
    expect(lines).toHaveLength(6)
  })
})

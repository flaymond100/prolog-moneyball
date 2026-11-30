// Real-data check for the 60-day CP estimate (TODO 12.10, KB §10). Reads two
// CSV exports (ride power curves and lab tests, runbook "60-Day CP Check on
// Exported Data"), runs estimateCp60 per rider on today and on each test date,
// and lines the result up against intervals.icu's rolling CP and FTP and the
// lab AT. Pure: the CLI in scripts/cp60-check.ts does the file and database IO.
// Output carries athlete ids only, never names.

import { estimateCp60, type Cp60Effort, type Cp60Estimate, type Cp60Priors } from '@prolog/metrics'
import { addDays } from './sync.ts'

// CSV -----------------------------------------------------------------------

/** RFC 4180 CSV with a header row: quoted fields, doubled quotes, CRLF or LF. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i)
    if (quoted) {
      if (ch === '"' && text.charAt(i + 1) === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        quoted = false
      } else {
        field += ch
      }
    } else if (ch === '"') {
      quoted = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text.charAt(i + 1) === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  const [header, ...body] = rows.filter((r) => r.some((cell) => cell !== ''))
  if (!header) return []
  return body.map((cells) =>
    Object.fromEntries(header.map((name, i) => [name.trim(), cells[i] ?? ''])),
  )
}

/** A number, or null for an empty cell. */
function numberOrNull(value: string | undefined, column: string): number | null {
  const text = (value ?? '').trim()
  if (text === '') return null
  const n = Number(text)
  if (!Number.isFinite(n)) throw new Error(`${column}: not a number: ${text}`)
  return n
}

function required(record: Record<string, string>, column: string): string {
  const value = (record[column] ?? '').trim()
  if (value === '') throw new Error(`missing ${column}`)
  return value
}

/** A Postgres array ({1,2,5}) or JSON array ([1,2,5]) of numbers. */
export function parseNumberArray(text: string, column: string): number[] {
  const inner = text
    .trim()
    .replace(/^[{[]/, '')
    .replace(/[}\]]$/, '')
  if (inner.trim() === '') return []
  return inner.split(',').map((part) => {
    const n = Number(part.trim())
    if (!Number.isFinite(n)) throw new Error(`${column}: not a number: ${part.trim()}`)
    return n
  })
}

function bool(value: string | undefined): boolean {
  return ['t', 'true', '1'].includes((value ?? '').trim().toLowerCase())
}

/** One ride's power curve with intervals.icu's own estimates (Appendix E, cp60-curves.csv). */
export interface CurveRow {
  athleteId: string
  activityId: string
  rideDate: string
  race: boolean
  icuRollingCp: number | null
  icuRollingFtp: number | null
  secs: number[]
  watts: number[]
}

/** One lab test (Appendix E, cp60-tests.csv). */
export interface TestRow {
  athleteId: string
  testDate: string
  atW: number | null
}

export function parseCurves(text: string): CurveRow[] {
  return parseCsv(text).map((r, i) => {
    try {
      const secs = parseNumberArray(required(r, 'secs'), 'secs')
      const watts = parseNumberArray(required(r, 'watts'), 'watts')
      if (secs.length !== watts.length) throw new Error('secs and watts differ in length')
      return {
        athleteId: required(r, 'athlete_id'),
        activityId: required(r, 'activity_id'),
        rideDate: required(r, 'ride_date').slice(0, 10),
        race: bool(r.race),
        icuRollingCp: numberOrNull(r.icu_rolling_cp, 'icu_rolling_cp'),
        icuRollingFtp: numberOrNull(r.icu_rolling_ftp, 'icu_rolling_ftp'),
        secs,
        watts,
      }
    } catch (error) {
      throw new Error(`curves row ${String(i + 2)}: ${(error as Error).message}`)
    }
  })
}

export function parseTests(text: string): TestRow[] {
  return parseCsv(text).map((r, i) => {
    try {
      return {
        athleteId: required(r, 'athlete_id'),
        testDate: required(r, 'test_date').slice(0, 10),
        atW: numberOrNull(r.at_w, 'at_w'),
      }
    } catch (error) {
      throw new Error(`tests row ${String(i + 2)}: ${(error as Error).message}`)
    }
  })
}

// Path guard ----------------------------------------------------------------

/** An absolute POSIX path for `path`, resolved against `cwd`, with . and .. removed. */
export function resolvePath(path: string, cwd: string): string {
  const base = cwd.endsWith('/') ? cwd : `${cwd}/`
  return decodeURIComponent(new URL(path, `file://${base}`).pathname).replace(/\/$/, '') || '/'
}

/** True when `path` is `root` or inside it (both absolute, resolved). */
export function isInside(path: string, root: string): boolean {
  const r = root.replace(/\/$/, '')
  return path === r || path.startsWith(`${r}/`)
}

// Check ---------------------------------------------------------------------

export interface CheckRow {
  athleteId: string
  asOf: string
  status: Cp60Estimate['status']
  confidence: Cp60Estimate['confidence']
  cp: number | null
  wPrime: number | null
  ftp: number | null
  icuRollingCp: number | null
  icuRollingFtp: number | null
  labAt: number | null
  cpMinusAt: number | null
}

/**
 * For each rider: as-of days are today and each of her test dates, oldest
 * first; each runs estimateCp60 over the 60 days before it, with the last
 * valid estimate as `previous`. Races count as maximal (the export has no
 * W′bal depletion), and there is no body mass, so the per-kg gates are skipped.
 */
export function runCp60Check(
  curves: readonly CurveRow[],
  tests: readonly TestRow[],
  priors: Cp60Priors,
  today: string,
): CheckRow[] {
  const durations = new Set(priors.durationsS)
  const athletes = [
    ...new Set([...curves.map((c) => c.athleteId), ...tests.map((t) => t.athleteId)]),
  ].sort()
  const rows: CheckRow[] = []
  for (const athleteId of athletes) {
    const own = curves.filter((c) => c.athleteId === athleteId)
    const ownTests = tests.filter((t) => t.athleteId === athleteId)
    const days = [...new Set([...ownTests.map((t) => t.testDate), today])].sort()
    let previous: Cp60Estimate | null = null
    for (const asOf of days) {
      const from = addDays(asOf, -(priors.windowDays - 1))
      const inWindow = own.filter((c) => c.rideDate >= from && c.rideDate <= asOf)
      const efforts: Cp60Effort[] = inWindow.flatMap((c) =>
        c.secs.flatMap((durationS, i) => {
          const watts = c.watts[i]
          return durations.has(durationS) && watts !== undefined && watts > 0
            ? [{ activityId: c.activityId, date: c.rideDate, durationS, watts, maximal: c.race }]
            : []
        }),
      )
      const estimate = estimateCp60({ asOf, efforts, bodyMassKg: null, previous }, priors)
      if (estimate.status === 'ok' || estimate.status === 'needs_review') previous = estimate
      const latest = (pick: (c: CurveRow) => number | null) =>
        own
          .filter((c) => c.rideDate <= asOf && pick(c) !== null)
          .reduce<CurveRow | null>((a, c) => (a === null || c.rideDate >= a.rideDate ? c : a), null)
      const rollingCp = latest((c) => c.icuRollingCp)?.icuRollingCp ?? null
      const rollingFtp = latest((c) => c.icuRollingFtp)?.icuRollingFtp ?? null
      const test = ownTests
        .filter((t) => t.testDate <= asOf && t.atW !== null)
        .reduce<TestRow | null>((a, t) => (a === null || t.testDate >= a.testDate ? t : a), null)
      const labAt = test?.atW ?? null
      rows.push({
        athleteId,
        asOf,
        status: estimate.status,
        confidence: estimate.confidence,
        cp: estimate.cp,
        wPrime: estimate.wPrime,
        ftp: estimate.ftp,
        icuRollingCp: rollingCp,
        icuRollingFtp: rollingFtp,
        labAt,
        cpMinusAt: estimate.cp !== null && labAt !== null ? estimate.cp - labAt : null,
      })
    }
  }
  return rows
}

/** A plain text table, one line per rider and as-of day. */
export function formatCheck(rows: readonly CheckRow[]): string {
  const n = (v: number | null, d = 0) => (v === null ? '–' : v.toFixed(d))
  const header = [
    'athlete',
    'as_of',
    'status',
    'confidence',
    'cp_w',
    'w_prime_kj',
    'ftp_w',
    'icu_rolling_cp',
    'icu_rolling_ftp',
    'lab_at_w',
    'cp_minus_at',
  ]
  const body = rows.map((r) => [
    r.athleteId,
    r.asOf,
    r.status,
    r.confidence ?? '–',
    n(r.cp),
    n(r.wPrime === null ? null : r.wPrime / 1000, 1),
    n(r.ftp),
    n(r.icuRollingCp),
    n(r.icuRollingFtp),
    n(r.labAt),
    n(r.cpMinusAt),
  ])
  const widths = header.map((h, i) =>
    Math.max(h.length, ...body.map((cells) => (cells[i] ?? '').length)),
  )
  const line = (cells: string[]) =>
    cells
      .map((c, i) => c.padEnd(widths[i] ?? 0))
      .join('  ')
      .trimEnd()
  return [line(header), ...body.map(line)].join('\n')
}

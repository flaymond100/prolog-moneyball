// Real-data check for the 60-day CP estimate (TODO 12.10, runbook "60-Day CP
// Check on Exported Data"). Reads the two CSV exports, prints one line per
// rider and as-of day: our estimate beside intervals.icu's rolling CP and FTP
// and the lab AT. Athlete ids only, never names. Writes nothing.
//
//   pnpm cp60:check --curves ~/prolog-data/cp60-curves.csv --tests ~/prolog-data/cp60-tests.csv
//
// The exports hold rider data, so a path inside the repository (public) is
// refused. Priors come from the local database, like seed:derive.

import { createClient } from '@supabase/supabase-js'
import {
  formatCheck,
  isInside,
  parseCurves,
  parseTests,
  resolvePath,
  runCp60Check,
} from '../_shared/cp60-check.ts'
import { parseCp60Priors } from '../_shared/cp60.ts'
import { SupabaseCp60Store } from '../_shared/supabase-cp60-store.ts'

// Node globals without pulling Node types into the Deno-targeted package.
declare const process: {
  argv: string[]
  cwd(): string
  env: Record<string, string | undefined>
  exitCode?: number
}

interface Fs {
  readFile(path: string, encoding: 'utf8'): Promise<string>
  realpath(path: string): Promise<string>
}

function argument(name: string): string {
  const i = process.argv.indexOf(`--${name}`)
  const value = i >= 0 ? process.argv[i + 1] : undefined
  if (!value || value.startsWith('--')) {
    throw new Error(
      `Usage: pnpm cp60:check --curves <file.csv> --tests <file.csv> (missing --${name})`,
    )
  }
  return value
}

// A variable module name keeps Node's types out of the type check.
const fsModule = 'node:fs/promises'
const fs = (await import(fsModule)) as Fs

// The repository root: three levels up from this file (supabase/functions/scripts).
const repoRoot = await fs.realpath(
  decodeURIComponent(new URL('../../../', import.meta.url).pathname),
)
const home = process.env.HOME ?? ''

async function safePath(name: string): Promise<string> {
  const given = argument(name).replace(/^~(?=\/)/, home)
  const path = await fs.realpath(resolvePath(given, process.cwd()))
  if (isInside(path, repoRoot)) {
    throw new Error(
      `--${name} points inside the repository (${repoRoot}). Exports hold rider data: keep them outside it, e.g. in ~/prolog-data/.`,
    )
  }
  return path
}

const curvesPath = await safePath('curves')
const testsPath = await safePath('tests')

const url = process.env.API_URL ?? ''
const key = process.env.SERVICE_ROLE_KEY ?? ''
const host = URL.canParse(url) ? new URL(url).hostname : ''
if (!['127.0.0.1', 'localhost'].includes(host) || !key) {
  throw new Error(
    'cp60-check reads priors from the local stack only: start it and run pnpm cp60:check',
  )
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const priors = parseCp60Priors(await new SupabaseCp60Store(db).cp60Priors())

const [curvesText, testsText] = await Promise.all([
  fs.readFile(curvesPath, 'utf8'),
  fs.readFile(testsPath, 'utf8'),
])
const today = new Date().toISOString().slice(0, 10)
const rows = runCp60Check(parseCurves(curvesText), parseTests(testsText), priors, today)
console.info(formatCheck(rows))
console.info(
  `\n${String(rows.length)} rows; races count as maximal; no body mass, so the per-kg gates are skipped and confidence is at most medium.`,
)

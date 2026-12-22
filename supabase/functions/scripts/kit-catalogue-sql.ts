// Turns the kit catalogue CSV into SQL (TODO 15.1, runbook "Kit Orders"):
//
//   pnpm kit:sql --csv ~/prolog-data/kit-catalogue-2027.csv
//
// Writes the SQL beside the CSV (or to --out) and touches no database: Kosta
// runs the file himself. Both files hold real prices and the repository is
// public, so a path inside it is refused.

import { isInside, resolvePath } from '../_shared/cp60-check.ts'
import { catalogueSql } from '../_shared/kit-catalogue.ts'

// Node globals without pulling Node types into the Deno-targeted package.
declare const process: {
  argv: string[]
  cwd(): string
  env: Record<string, string | undefined>
  exitCode?: number
}

interface Fs {
  readFile(path: string, encoding: 'utf8'): Promise<string>
  writeFile(path: string, text: string): Promise<void>
  realpath(path: string): Promise<string>
}

// A variable module name keeps Node's types out of the type check.
const fsModule = 'node:fs/promises'
const fs = (await import(fsModule)) as Fs

function argument(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  const value = i >= 0 ? process.argv[i + 1] : undefined
  return value?.startsWith('--') ? undefined : value
}

const repoRoot = await fs.realpath(
  decodeURIComponent(new URL('../../../', import.meta.url).pathname),
)

/** Absolute, with every link followed; a file that does not exist yet goes by its folder. */
async function outsideRepo(given: string): Promise<string> {
  const path = resolvePath(given.replace(/^~(?=\/)/, process.env.HOME ?? ''), process.cwd())
  const slash = path.lastIndexOf('/')
  const real = await fs
    .realpath(path)
    .catch(async () => `${await fs.realpath(path.slice(0, slash) || '/')}${path.slice(slash)}`)
  if (isInside(real, repoRoot)) {
    throw new Error(
      `${given} is inside the repository, which is public. Keep prices outside it, e.g. in ~/prolog-data/.`,
    )
  }
  return real
}

try {
  const csv = argument('csv')
  if (!csv) throw new Error('Usage: pnpm kit:sql --csv <catalogue.csv> [--out <file.sql>]')
  const csvPath = await outsideRepo(csv)
  const outPath = await outsideRepo(argument('out') ?? `${csvPath.replace(/\.csv$/i, '')}.sql`)
  if (outPath === csvPath) throw new Error('--out is the CSV itself. Choose another file.')
  const { sql, products } = catalogueSql(await fs.readFile(csvPath, 'utf8'))
  await fs.writeFile(outPath, sql)
  console.info(`${String(products)} products written to ${outPath}`)
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}

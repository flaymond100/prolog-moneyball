// Turns the kit catalogue CSV into SQL for kit_products (TODO 15.1, runbook
// "Kit Orders"). Pure: scripts/kit-catalogue-sql.ts does the file IO and keeps
// both files outside the repository, which is public.

import { parseCsv } from './cp60-check.ts'

const COLUMNS = [
  'sort_order',
  'name',
  'description',
  'sizes',
  'price_cents',
  'min_pieces',
  'team_kit',
  'leg_length_allowed',
  'product_url',
] as const

type Column = (typeof COLUMNS)[number]

function quote(text: string): string {
  return `'${text.replaceAll("'", "''")}'`
}

function wholeNumber(text: string, column: Column): string {
  if (!/^\d+$/.test(text)) throw new Error(`${column} must be a whole number, not "${text}"`)
  return String(Number(text))
}

function yesNo(text: string, column: Column): string {
  const value = text.toLowerCase()
  if (value !== 'true' && value !== 'false') {
    throw new Error(`${column} must be True or False, not "${text}"`)
  }
  return value
}

function sizeArray(text: string): string {
  const sizes = text
    .split('|')
    .map((s) => s.trim())
    .filter((s) => s !== '')
  if (sizes.length === 0) throw new Error('sizes is empty')
  if (new Set(sizes).size !== sizes.length) throw new Error(`sizes repeats a size: ${text}`)
  return `array[${sizes.map(quote).join(', ')}]`
}

function values(record: Record<string, string>): string {
  const cell = (column: Column) => (record[column] ?? '').trim()
  const name = cell('name')
  if (name === '') throw new Error('name is empty')
  const url = cell('product_url')
  if (url !== '' && !/^https?:\/\//i.test(url)) {
    throw new Error(`product_url is not a link: ${url}`)
  }
  return [
    wholeNumber(cell('sort_order'), 'sort_order'),
    quote(name),
    cell('description') === '' ? 'null' : quote(cell('description')),
    sizeArray(cell('sizes')),
    wholeNumber(cell('price_cents'), 'price_cents'),
    cell('min_pieces') === '' ? 'null' : wholeNumber(cell('min_pieces'), 'min_pieces'),
    yesNo(cell('team_kit'), 'team_kit'),
    yesNo(cell('leg_length_allowed'), 'leg_length_allowed'),
    url === '' ? 'null' : quote(url),
  ].join(', ')
}

/**
 * One transaction that adds every product in the CSV, or updates the one with
 * the same name. Products that are not in the CSV stay as they are.
 */
export function catalogueSql(csv: string): { sql: string; products: number } {
  const records = parseCsv(csv.replace(/^\uFEFF/, ''))
  const first = records[0]
  if (!first) throw new Error('The CSV has no products.')
  const missing = COLUMNS.filter((c) => !(c in first))
  if (missing.length > 0) throw new Error(`The CSV has no column ${missing.join(', ')}.`)

  const seen = new Set<string>()
  const rows = records.map((record, i) => {
    try {
      const name = (record.name ?? '').trim()
      if (seen.has(name)) throw new Error(`"${name}" is listed twice`)
      seen.add(name)
      return `  (${values(record)})`
    } catch (error) {
      throw new Error(`Product ${String(i + 1)}: ${(error as Error).message}`, { cause: error })
    }
  })
  const updates = COLUMNS.filter((c) => c !== 'name').map((c) => `  ${c} = excluded.${c}`)
  const sql = `-- Kit products from the catalogue CSV. Holds real prices: never commit this file.
begin;
insert into public.kit_products
  (${COLUMNS.join(', ')})
values
${rows.join(',\n')}
on conflict (name) do update set
${updates.join(',\n')};
commit;
`
  return { sql, products: rows.length }
}

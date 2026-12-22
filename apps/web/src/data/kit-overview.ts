import type { Enums } from '@prolog/types'
import type { KitOrder, KitProduct } from '@/data/kit-order.ts'
import { toCsv } from '@/lib/csv.ts'
import { z } from 'zod'

// The coach's kit overview (TODO 15.2, KB §12): pure rules for pieces, the two
// exports and the product form.

export interface KitParticipant {
  id: string
  /** Null for a person entered by name only. */
  athleteId: string | null
  name: string
}

/** What the coach decides for a product below its minimum. */
export type KitMinimumChoice = Enums<'kit_minimum_choice'>

/** One product somebody ordered, from v_kit_product_totals. */
export interface KitProductTotal {
  productId: string
  teamPieces: number
  extraPieces: number
  /** Cancelled extra pieces, still counted in the three numbers above and below. */
  cancelledPieces: number
  pieces: number
  /** Pieces missing to the minimum; 0 when reached, null without a minimum. */
  shortBy: number | null
  choice: KitMinimumChoice | null
}

export function minimumLabel(total: KitProductTotal | undefined): string {
  if (!total) return 'Not ordered'
  if (total.shortBy === null) return 'No minimum set'
  return total.shortBy === 0 ? 'OK' : `Short by ${String(total.shortBy)}`
}

export interface PieceRow {
  product: KitProduct
  size: string
  legCm: number
  team: number
  extra: number
}

/** Pieces to order per product, size and leg length, without cancelled ones. */
export function pieceRows(products: readonly KitProduct[], orders: readonly KitOrder[]) {
  const rows = new Map<string, PieceRow>()
  for (const line of orders.flatMap((o) => o.lines).filter((l) => !l.cancelled)) {
    const product = products.find((p) => p.id === line.productId)
    if (!product) continue
    const key = [line.productId, line.size, line.legCm].join('|')
    const row = rows.get(key) ?? { product, size: line.size, legCm: line.legCm, team: 0, extra: 0 }
    if (line.teamKit) row.team += line.quantity
    else row.extra += line.quantity
    rows.set(key, row)
  }
  return [...rows.values()].sort(byProductAndSize)
}

function byProductAndSize(
  a: { product: KitProduct; size: string; legCm: number },
  b: { product: KitProduct; size: string; legCm: number },
) {
  return (
    a.product.sortOrder - b.product.sortOrder ||
    a.product.name.localeCompare(b.product.name) ||
    a.product.sizes.indexOf(a.size) - b.product.sizes.indexOf(b.size) ||
    a.legCm - b.legCm
  )
}

/** Without a leading "+", which a spreadsheet would read as a formula. */
function legCell(product: KitProduct, legCm: number): string {
  if (!product.legLengthAllowed) return ''
  return legCm === 0 ? 'Standard' : `${String(legCm)} cm longer`
}

/** For the suppliers: no rider names and no prices. */
export function supplierCsv(products: readonly KitProduct[], orders: readonly KitOrder[]): string {
  return toCsv(
    ['Product', 'Size', 'Leg Length', 'Pieces'],
    pieceRows(products, orders).map((r) => [
      r.product.name,
      r.size,
      legCell(r.product, r.legCm),
      r.team + r.extra,
    ]),
  )
}

/** For handing out the kit: who gets what. */
export function packingCsv(
  products: readonly KitProduct[],
  orders: readonly KitOrder[],
  participants: readonly KitParticipant[],
): string {
  const rows = participants.flatMap((person) =>
    (orders.find((o) => o.participantId === person.id)?.lines ?? [])
      .flatMap((line) => {
        const product = products.find((p) => p.id === line.productId)
        return product && !line.cancelled ? [{ ...line, product }] : []
      })
      .sort((a, b) => Number(b.teamKit) - Number(a.teamKit) || byProductAndSize(a, b))
      .map((line) => [
        person.name,
        line.product.name,
        line.size,
        legCell(line.product, line.legCm),
        line.quantity,
        line.teamKit ? 'Team kit' : 'Extra',
      ]),
  )
  return toCsv(
    ['Participant', 'Product', 'Size', 'Leg Length', 'Pieces', 'Team Kit or Extra'],
    rows,
  )
}

const leipzigMinute = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin',
  dateStyle: 'short',
  timeStyle: 'short',
})

/** The last minute to order as a datetime-local value in Leipzig time. */
export function closingInputValue(closesAt: string): string {
  return leipzigMinute.format(new Date(Date.parse(closesAt) - 60_000)).replace(' ', 'T')
}

// Payment details -------------------------------------------------------------------

/** The IBAN check digits (ISO 7064 mod 97): catches a mistyped account. */
export function validIban(iban: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false
  let rest = 0
  for (const ch of iban.slice(4) + iban.slice(0, 4)) {
    const value = parseInt(ch, 36)
    rest = (rest * (value > 9 ? 100 : 10) + value) % 97
  }
  return rest === 1
}

export const paymentDetailsSchema = z.object({
  accountHolder: z
    .string()
    .trim()
    .min(1, { error: 'Enter the account holder.' })
    .max(100, { error: 'The account holder can be at most 100 characters.' }),
  iban: z
    .string()
    .transform((v) => v.replace(/\s/g, '').toUpperCase())
    .refine(validIban, { error: 'This is not a valid IBAN. Check it for typing errors.' }),
})

// The product form ------------------------------------------------------------------

/** "40", "40.5" or "40,50" as whole cents, without floating point; null when it is no price. */
export function parseEuros(text: string): number | null {
  const match = /^(\d{1,4})(?:[.,](\d{1,2}))?$/.exec(text.trim())
  if (!match) return null
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}

export function eurosInputValue(cents: number): string {
  return `${String(Math.floor(cents / 100))}.${String(cents % 100).padStart(2, '0')}`
}

/** The limits match the `kit_products` table. */
export const productSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: 'Give the product a name.' })
    .max(100, { error: 'The name can be at most 100 characters.' }),
  description: z
    .string()
    .trim()
    .max(500, { error: 'The description can be at most 500 characters.' })
    .transform((v) => (v === '' ? null : v)),
  sizes: z
    .string()
    .transform((v) => [
      ...new Set(
        v
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s !== ''),
      ),
    ])
    .refine((v) => v.length >= 1 && v.length <= 30, {
      error: 'Enter the sizes, separated by commas.',
    }),
  priceCents: z.string().transform((v, ctx) => {
    const cents = parseEuros(v)
    if (cents !== null) return cents
    ctx.addIssue({ code: 'custom', message: 'Enter the price in euros, e.g. 40.00.' })
    return z.NEVER
  }),
  minPieces: z
    .string()
    .trim()
    .refine((v) => /^([1-9]\d{0,3})?$/.test(v), {
      error: 'Enter a whole number, or leave it empty.',
    })
    .transform((v) => (v === '' ? null : Number(v))),
  url: z
    .string()
    .trim()
    .max(500, { error: 'The link can be at most 500 characters.' })
    .refine((v) => v === '' || /^https?:\/\//i.test(v), {
      error: 'The link must start with https:// or http://.',
    })
    .transform((v) => (v === '' ? null : v)),
  sortOrder: z
    .string()
    .trim()
    .regex(/^\d{1,4}$/, { error: 'Enter a whole number.' })
    .transform(Number),
  legLengthAllowed: z.boolean(),
  teamKit: z.boolean(),
  active: z.boolean(),
})

export type ProductDraft = z.input<typeof productSchema>
export type ProductInput = z.output<typeof productSchema>

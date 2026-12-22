import type { Enums } from '@prolog/types'

// Kit orders (TODO 15.1, KB §12): the types and the pure rules the order form
// uses. save_kit_order() checks everything again and sets the prices; what is
// here only tells the rider earlier.

export type KitRoundStatus = Enums<'kit_round_status'>
export type KitPaymentStatus = Enums<'kit_payment_status'>

export interface KitRound {
  id: string
  name: string
  /** The first moment orders are closed: midnight after the last day. */
  closesAt: string
  paymentDueOn: string
  /** Goes before the name in the payment reference. */
  paymentCode: string
  /** From the server clock, never the browser's. */
  status: KitRoundStatus
}

export interface KitProduct {
  id: string
  name: string
  description: string | null
  sizes: string[]
  priceCents: number
  minPieces: number | null
  url: string | null
  legLengthAllowed: boolean
  teamKit: boolean
  active: boolean
  sortOrder: number
}

export interface KitLine {
  productId: string
  teamKit: boolean
  size: string
  legCm: number
  quantity: number
  /** The price when the order was saved; 0 for team kit. */
  unitPriceCents: number
  /** Extra pieces of a product with too few orders: not made and not charged. */
  cancelled: boolean
}

export interface KitOrder {
  id: string
  participantId: string
  savedAt: string
  amountDueCents: number
  paymentStatus: KitPaymentStatus
  lines: KitLine[]
}

export const PAYMENT_STATUS_LABELS: Record<KitPaymentStatus, string> = {
  nothing_to_pay: 'Nothing to Pay',
  not_final: 'Not Final Yet',
  to_pay: 'To Pay',
  overdue: 'Overdue',
  paid: 'Paid',
}

export const LEG_LENGTHS = [0, 2, 4, 6] as const
export const MAX_PIECES = 10

export function legLengthLabel(cm: number): string {
  return cm === 0 ? 'Standard' : `+${String(cm)} cm`
}

const euro = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR' })

/** Whole cents as €40.00. */
export function formatCents(cents: number): string {
  return euro.format(cents / 100)
}

const leipzigDay = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Berlin',
})
const leipzigTime = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Berlin',
})

/** "22 December 2026, 14:03" in Leipzig. */
export function formatLeipzig(iso: string): string {
  const date = new Date(iso)
  return `${leipzigDay.format(date)}, ${leipzigTime.format(date)}`
}

/** The last minute to order: a second before the closing time. */
function lastMoment(closesAt: string): Date {
  return new Date(Date.parse(closesAt) - 1000)
}

/** "29 December 2026, 23:59" for a round that closes at midnight. */
export function deadlineLabel(closesAt: string): string {
  return formatLeipzig(lastMoment(closesAt).toISOString())
}

export interface PaymentDetails {
  accountHolder: string
  iban: string
}

/** In groups of four, as banks print it. */
export function formatIban(iban: string): string {
  return iban.replace(/(.{4})(?=.)/g, '$1 ')
}

/** The same words as kit_closed_message() in the database. */
export function closedMessage(closesAt: string): string {
  return `Orders closed on ${leipzigDay.format(lastMoment(closesAt))}. Ask the coach if something is wrong.`
}

// The form's draft -----------------------------------------------------------------

export interface TeamChoice {
  size: string
  legCm: number
}

export interface ExtraLine extends TeamChoice {
  key: string
  productId: string
  quantity: number
}

export interface KitDraft {
  /** By product id; an empty size is not chosen yet. */
  team: Record<string, TeamChoice>
  extra: ExtraLine[]
}

/** What the form offers: active products, and inactive ones the order already has. */
export function productsFor(products: readonly KitProduct[], order: KitOrder | null) {
  const has = (id: string, teamKit: boolean) =>
    order?.lines.some((l) => l.productId === id && l.teamKit === teamKit) ?? false
  return {
    team: products.filter((p) => p.teamKit && (p.active || has(p.id, true))),
    extra: products.filter((p) => p.active || has(p.id, false)),
  }
}

/** The saved order as a draft. A size the product no longer offers must be chosen again. */
export function draftFrom(products: readonly KitProduct[], order: KitOrder | null): KitDraft {
  const { team, extra } = productsFor(products, order)
  const choice = (product: KitProduct, line: KitLine | undefined): TeamChoice => ({
    size: line && product.sizes.includes(line.size) ? line.size : onlySize(product),
    legCm: product.legLengthAllowed ? (line?.legCm ?? 0) : 0,
  })
  return {
    team: Object.fromEntries(
      team.map((p) => [
        p.id,
        choice(
          p,
          order?.lines.find((l) => l.teamKit && l.productId === p.id),
        ),
      ]),
    ),
    extra: extra.flatMap((p) =>
      (order?.lines ?? [])
        .filter((l) => !l.teamKit && l.productId === p.id)
        .map((l, i) => ({
          key: `saved-${p.id}-${String(i)}`,
          productId: p.id,
          quantity: l.quantity,
          ...choice(p, l),
        })),
    ),
  }
}

/** A product with one size needs no choice. */
export function onlySize(product: KitProduct): string {
  return product.sizes.length === 1 ? (product.sizes[0] ?? '') : ''
}

/** Why the draft cannot be saved, or null. */
export function draftProblem(draft: KitDraft, products: readonly KitProduct[]): string | null {
  const name = (id: string) => products.find((p) => p.id === id)?.name ?? 'this product'
  const missing = products.filter((p) => draft.team[p.id]?.size === '').map((p) => p.name)
  if (missing.length > 0) {
    return `Choose a size for every team kit item. Missing: ${missing.join(', ')}.`
  }
  const noSize = draft.extra.find((l) => l.size === '')
  if (noSize) return `Choose a size for the extra ${name(noSize.productId)}, or remove it.`
  const pieces = new Map<string, number>()
  for (const line of draft.extra) {
    const key = [line.productId, line.size, line.legCm].join('|')
    const total = (pieces.get(key) ?? 0) + line.quantity
    pieces.set(key, total)
    if (line.quantity < 1 || total > MAX_PIECES) {
      return `Order 1 to ${String(MAX_PIECES)} pieces of ${name(line.productId)} per size.`
    }
  }
  return null
}

/** What the draft would cost if it were saved now, at today's prices. */
export function draftTotalCents(draft: KitDraft, products: readonly KitProduct[]): number {
  const price = new Map(products.map((p) => [p.id, p.priceCents]))
  return draft.extra.reduce((sum, l) => sum + l.quantity * (price.get(l.productId) ?? 0), 0)
}

/** True when a saved extra line costs something else today. */
export function pricesChanged(order: KitOrder | null, products: readonly KitProduct[]): boolean {
  const price = new Map(products.map((p) => [p.id, p.priceCents]))
  return (order?.lines ?? []).some(
    (l) => !l.teamKit && price.has(l.productId) && price.get(l.productId) !== l.unitPriceCents,
  )
}

/** A design picture's caption from its file name: "2-bib-shorts.webp" is "Bib Shorts". */
export function designCaption(fileName: string): string {
  return fileName
    .replace(/\.\w+$/, '')
    .replace(/^\d+-/, '')
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

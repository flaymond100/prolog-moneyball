import { describe, expect, it } from 'vitest'
import {
  closedMessage,
  deadlineLabel,
  designCaption,
  draftFrom,
  draftProblem,
  draftTotalCents,
  formatCents,
  pricesChanged,
  productsFor,
  type KitLine,
  type KitOrder,
  type KitProduct,
} from '@/data/kit-order.ts'

// Invented prices: A €40.00, B €25.50 (docs/kit-orders-agent-guide.md §6).
const base = {
  description: null,
  sizes: ['S', 'M'],
  minPieces: 5,
  url: null,
  legLengthAllowed: false,
  active: true,
}
const A: KitProduct = {
  ...base,
  id: 'a',
  name: 'A Jersey',
  priceCents: 4000,
  teamKit: true,
  sortOrder: 1,
}
const BIBS: KitProduct = { ...A, id: 'bibs', name: 'Bibs', legLengthAllowed: true, sortOrder: 2 }
const B: KitProduct = {
  ...base,
  id: 'b',
  name: 'B Cap',
  priceCents: 2550,
  teamKit: false,
  sizes: ['One size'],
  sortOrder: 3,
}
const PRODUCTS = [A, BIBS, B]

const line = (productId: string, more: Partial<KitLine> = {}): KitLine => ({
  productId,
  teamKit: false,
  size: 'S',
  legCm: 0,
  quantity: 1,
  unitPriceCents: 4000,
  cancelled: false,
  ...more,
})
const order = (...lines: KitLine[]): KitOrder => ({
  id: 'o',
  participantId: 'p',
  savedAt: '2026-12-22T13:03:00Z',
  amountDueCents: 0,
  paymentStatus: 'nothing_to_pay',
  lines,
})

describe('kit order rules', () => {
  it('names a design picture after its file', () => {
    expect(designCaption('2-bib-shorts.webp')).toBe('Bib Shorts')
    expect(designCaption('helmet.png')).toBe('Helmet')
  })

  it('shows cents as euros and the deadline in Leipzig time', () => {
    expect(formatCents(4000)).toBe('€40.00')
    expect(formatCents(10550)).toBe('€105.50')
    const closesAt = '2026-12-29T23:00:00+00:00'
    expect(deadlineLabel(closesAt)).toBe('29 December 2026, 23:59')
    expect(closedMessage(closesAt)).toBe(
      'Orders closed on 29 December 2026. Ask the coach if something is wrong.',
    )
  })

  it('asks for every team kit size, then for extra sizes, and names them', () => {
    const draft = draftFrom(PRODUCTS, null)
    expect(draftProblem(draft, PRODUCTS)).toBe(
      'Choose a size for every team kit item. Missing: A Jersey, Bibs.',
    )
    draft.team = { a: { size: 'S', legCm: 0 }, bibs: { size: 'M', legCm: 4 } }
    expect(draftProblem(draft, PRODUCTS)).toBeNull()
    draft.extra = [{ key: '1', productId: 'a', size: '', legCm: 0, quantity: 1 }]
    expect(draftProblem(draft, PRODUCTS)).toMatch('Choose a size for the extra A Jersey')
  })

  it('adds up extras at today’s prices and refuses more than 10 of one line', () => {
    const draft = draftFrom(
      PRODUCTS,
      order(line('a', { teamKit: true }), line('bibs', { teamKit: true })),
    )
    draft.extra = [
      { key: '1', productId: 'a', size: 'S', legCm: 0, quantity: 2 },
      { key: '2', productId: 'b', size: 'One size', legCm: 0, quantity: 1 },
    ]
    expect(draftTotalCents(draft, PRODUCTS)).toBe(10550)
    draft.extra.push({ key: '3', productId: 'a', size: 'S', legCm: 0, quantity: 9 })
    expect(draftProblem(draft, PRODUCTS)).toBe('Order 1 to 10 pieces of A Jersey per size.')
  })

  it('starts from the saved order; a size no longer offered must be chosen again', () => {
    const saved = order(
      line('a', { teamKit: true, size: 'XL' }),
      line('bibs', { teamKit: true, legCm: 2 }),
      line('b', { size: 'One size', quantity: 3 }),
    )
    const draft = draftFrom(PRODUCTS, saved)
    expect(draft.team).toEqual({ a: { size: '', legCm: 0 }, bibs: { size: 'S', legCm: 2 } })
    expect(draft.extra).toMatchObject([{ productId: 'b', quantity: 3 }])
  })

  it('offers an inactive product only to an order that has it', () => {
    const off = [A, { ...B, active: false }]
    expect(productsFor(off, null).extra).toHaveLength(1)
    expect(productsFor(off, order(line('b'))).extra).toHaveLength(2)
  })

  it('notices a price that changed since saving', () => {
    expect(pricesChanged(order(line('a')), PRODUCTS)).toBe(false)
    expect(pricesChanged(order(line('a', { unitPriceCents: 3000 })), PRODUCTS)).toBe(true)
    expect(pricesChanged(order(line('a', { teamKit: true, unitPriceCents: 0 })), PRODUCTS)).toBe(
      false,
    )
  })
})

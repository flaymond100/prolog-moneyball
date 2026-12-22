import { describe, expect, it } from 'vitest'
import type { KitLine, KitOrder, KitProduct } from '@/data/kit-order.ts'
import {
  closingInputValue,
  minimumLabel,
  packingCsv,
  parseEuros,
  pieceRows,
  productSchema,
  supplierCsv,
  validIban,
} from '@/data/kit-overview.ts'

const product = (id: string, sortOrder: number, more: Partial<KitProduct> = {}): KitProduct => ({
  id,
  name: id,
  description: null,
  sizes: ['XS', 'S', 'M'],
  priceCents: 4000,
  minPieces: 5,
  url: null,
  legLengthAllowed: false,
  teamKit: true,
  active: true,
  sortOrder,
  ...more,
})
const PRODUCTS = [product('Jersey', 1), product('Bibs', 2, { legLengthAllowed: true })]

const line = (productId: string, size: string, more: Partial<KitLine> = {}): KitLine => ({
  productId,
  teamKit: true,
  size,
  legCm: 0,
  quantity: 1,
  unitPriceCents: 0,
  cancelled: false,
  ...more,
})
const order = (participantId: string, ...lines: KitLine[]): KitOrder => ({
  id: participantId,
  participantId,
  savedAt: '2026-12-22T13:03:00Z',
  amountDueCents: 12000,
  paymentStatus: 'not_final',
  lines,
})
const EXTRA = { teamKit: false, unitPriceCents: 4000 }
const ORDERS = [
  order(
    'p1',
    line('Jersey', 'S', { ...EXTRA, quantity: 3 }),
    line('Bibs', 'S', { legCm: 2 }),
    line('Jersey', 'M'),
  ),
  order('p2', line('Jersey', 'S'), line('Bibs', 'S')),
]
const PEOPLE = [
  { id: 'p1', athleteId: 'i1', name: 'Alma Kessler' },
  { id: 'p2', athleteId: null, name: 'Example, Mara' },
]

describe('kit overview', () => {
  it('counts pieces per product, size and leg length, split into team kit and extra', () => {
    const rows = pieceRows(PRODUCTS, ORDERS)
    expect(rows.map((r) => [r.product.id, r.size, r.legCm, r.team, r.extra])).toEqual([
      ['Jersey', 'S', 0, 1, 3],
      ['Jersey', 'M', 0, 1, 0],
      ['Bibs', 'S', 0, 1, 0],
      ['Bibs', 'S', 2, 1, 0],
    ])
  })

  // Acceptance test 16.
  it('exports pieces for the supplier with no names and no prices', () => {
    const csv = supplierCsv(PRODUCTS, ORDERS)
    expect(csv).toBe(
      'Product,Size,Leg Length,Pieces\nJersey,S,,4\nJersey,M,,1\nBibs,S,Standard,1\nBibs,S,2 cm longer,1\n',
    )
    expect(csv).not.toMatch(/Alma|Mara|40|€/)
    const exported = csv
      .trim()
      .split('\n')
      .slice(1)
      .reduce((sum, row) => sum + Number(row.split(',').at(-1)), 0)
    const shown = pieceRows(PRODUCTS, ORDERS).reduce((sum, r) => sum + r.team + r.extra, 0)
    expect(exported).toBe(shown)
  })

  it('lists who gets what for packing, team kit first', () => {
    expect(packingCsv(PRODUCTS, ORDERS, PEOPLE).split('\n')).toEqual([
      'Participant,Product,Size,Leg Length,Pieces,Team Kit or Extra',
      'Alma Kessler,Jersey,M,,1,Team kit',
      'Alma Kessler,Bibs,S,2 cm longer,1,Team kit',
      'Alma Kessler,Jersey,S,,3,Extra',
      '"Example, Mara",Jersey,S,,1,Team kit',
      '"Example, Mara",Bibs,S,Standard,1,Team kit',
      '',
    ])
  })

  it('leaves cancelled lines out of the pieces and both exports', () => {
    const orders = [
      order('p1', line('Jersey', 'M'), line('Jersey', 'S', { ...EXTRA, cancelled: true })),
    ]
    expect(pieceRows(PRODUCTS, orders)).toHaveLength(1)
    expect(supplierCsv(PRODUCTS, orders)).toBe('Product,Size,Leg Length,Pieces\nJersey,M,,1\n')
    expect(packingCsv(PRODUCTS, orders, PEOPLE).trim().split('\n')).toHaveLength(2)
  })

  it('checks an IBAN by its check digits', () => {
    // The published example IBANs of Germany and the United Kingdom.
    expect(validIban('DE89370400440532013000')).toBe(true)
    expect(validIban('GB82WEST12345698765432')).toBe(true)
    expect(validIban('DE89370400440532013001')).toBe(false)
    expect(validIban('DE98370400440532013000')).toBe(false)
    expect(validIban('89370400440532013000')).toBe(false)
  })

  it('labels the minimum check', () => {
    const total = {
      productId: 'x',
      teamPieces: 0,
      extraPieces: 3,
      pieces: 3,
      cancelledPieces: 0,
      choice: null,
    }
    expect(minimumLabel({ ...total, shortBy: 2 })).toBe('Short by 2')
    expect(minimumLabel({ ...total, shortBy: 0 })).toBe('OK')
    expect(minimumLabel({ ...total, shortBy: null })).toBe('No minimum set')
    expect(minimumLabel(undefined)).toBe('Not ordered')
  })

  it('shows the closing time as the last minute in Leipzig, winter and summer', () => {
    expect(closingInputValue('2026-12-29T23:00:00+00:00')).toBe('2026-12-29T23:59')
    expect(closingInputValue('2027-07-01T22:00:00+00:00')).toBe('2027-07-01T23:59')
  })

  it('reads prices as whole cents', () => {
    expect(['40', '40.5', '25,50', '0.07', '19.99'].map(parseEuros)).toEqual([
      4000, 4050, 2550, 7, 1999,
    ])
    expect(['', '40.005', '-1', '€40', '1e3'].map(parseEuros)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ])
  })

  it('checks the product form', () => {
    const draft = {
      name: ' Cap ',
      description: '',
      sizes: 'S, M,, S',
      priceCents: '25.50',
      minPieces: '',
      url: '',
      sortOrder: '3',
      legLengthAllowed: false,
      teamKit: false,
      active: true,
    }
    expect(productSchema.parse(draft)).toMatchObject({
      name: 'Cap',
      description: null,
      sizes: ['S', 'M'],
      priceCents: 2550,
      minPieces: null,
      url: null,
      sortOrder: 3,
    })
    const bad = productSchema.safeParse({
      ...draft,
      name: '',
      sizes: ',',
      priceCents: 'x',
      minPieces: '0',
      url: 'gobik.com',
    })
    expect(bad.error?.issues.map((i) => i.path[0])).toEqual([
      'name',
      'sizes',
      'priceCents',
      'minPieces',
      'url',
    ])
  })
})

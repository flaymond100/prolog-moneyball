import type { KitLine, KitOrder, KitProduct, KitRound, PaymentDetails } from '@/data/kit-order.ts'
import type { KitMinimumChoice, KitParticipant } from '@/data/kit-overview.ts'
import { MOCK_RIDERS } from '@/data/mock/riders.ts'

// Kit orders without Supabase (dev build, unit tests): one round in memory for
// the session. Every price is invented. The rules live in the database; this
// only stores what the form sends.

export interface MockKit {
  round: KitRound
  products: KitProduct[]
  participants: KitParticipant[]
  orders: KitOrder[]
  /** By product id. */
  choices: Record<string, KitMinimumChoice>
  paymentDetails: PaymentDetails | null
}

function product(
  sortOrder: number,
  id: string,
  name: string,
  priceCents: number,
  more: Partial<KitProduct> = {},
): KitProduct {
  return {
    id,
    name,
    description: null,
    sizes: ['S', 'M', 'L'],
    priceCents,
    minPieces: 5,
    url: null,
    legLengthAllowed: false,
    teamKit: false,
    active: true,
    sortOrder,
    ...more,
  }
}

function initialKit(): MockKit {
  const [first, second] = MOCK_RIDERS
  return {
    round: {
      id: 'mock-round',
      name: 'Kit 2027',
      closesAt: '2026-12-29T23:00:00Z',
      paymentDueOn: '2027-01-12',
      paymentCode: 'KIT27',
      status: 'open',
    },
    products: [
      product(1, 'mock-jersey', 'Reactive Jersey', 4000, {
        teamKit: true,
        description: 'Short sleeve, close race fit.',
        url: 'https://example.com/reactive',
      }),
      product(2, 'mock-vest', 'Vest Plus', 2500, { teamKit: true }),
      product(3, 'mock-bibs', 'X Print Bib Shorts', 6000, {
        teamKit: true,
        legLengthAllowed: true,
      }),
      product(4, 'mock-socks', 'Vortex Dusk Socks', 1000, { teamKit: true }),
      product(5, 'mock-helmet', 'Limar Air Atlas UAP Helmet', 10000, {
        teamKit: true,
        minPieces: null,
      }),
      product(6, 'mock-suit', 'Madison Aerosuit', 8000),
      product(7, 'mock-cap', 'Team Trucker Cap', 2550, { sizes: ['One size'], minPieces: 10 }),
    ],
    participants: [first, second].flatMap((r) =>
      r ? [{ id: `mock-participant-${r.id}`, athleteId: r.id, name: r.name }] : [],
    ),
    orders: [],
    choices: {},
    paymentDetails: null,
  }
}

export let mockKit: MockKit = initialKit()

/** For tests: start again, with parts replaced. */
export function resetMockKit(changes: Partial<MockKit> = {}) {
  mockKit = { ...initialKit(), ...changes }
}

/** The signed-in mock rider: the first one. */
export function myMockParticipant(): KitParticipant | undefined {
  return mockKit.participants.find((p) => p.athleteId === MOCK_RIDERS[0]?.id)
}

export function saveMockOrder(
  participantId: string,
  lines: readonly Omit<KitLine, 'unitPriceCents' | 'cancelled'>[],
) {
  const merged = new Map<string, KitLine>()
  for (const line of lines) {
    const key = [line.productId, line.teamKit, line.size, line.legCm].join('|')
    const found = merged.get(key)
    if (found) found.quantity += line.quantity
    else {
      const price = mockKit.products.find((p) => p.id === line.productId)?.priceCents ?? 0
      merged.set(key, { ...line, unitPriceCents: line.teamKit ? 0 : price, cancelled: false })
    }
  }
  mockKit.orders = [
    ...mockKit.orders.filter((o) => o.participantId !== participantId),
    {
      id: `mock-order-${participantId}`,
      participantId,
      savedAt: new Date().toISOString(),
      amountDueCents: 0,
      paymentStatus: 'not_final',
      lines: [...merged.values()],
    },
  ]
  settleMockOrders()
}

/** Works out cancelled lines, amounts and payment statuses again, as the database does. */
export function settleMockOrders() {
  const final = mockKit.round.status === 'confirmed' || mockKit.round.status === 'ordered'
  mockKit.orders = mockKit.orders.map((order) => {
    const lines = order.lines.map((l) => ({
      ...l,
      cancelled: !l.teamKit && mockKit.choices[l.productId] === 'cancel_extra',
    }))
    const amountDueCents = lines
      .filter((l) => !l.cancelled)
      .reduce((sum, l) => sum + l.quantity * l.unitPriceCents, 0)
    const paid = order.paymentStatus === 'paid' && order.amountDueCents === amountDueCents
    return {
      ...order,
      lines,
      amountDueCents,
      paymentStatus:
        amountDueCents === 0 ? 'nothing_to_pay' : !final ? 'not_final' : paid ? 'paid' : 'to_pay',
    }
  })
}

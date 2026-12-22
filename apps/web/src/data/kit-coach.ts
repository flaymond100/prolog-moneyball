import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { mockKit, settleMockOrders } from '@/data/kit-mock.ts'
import type { KitLine, KitOrder, PaymentDetails } from '@/data/kit-order.ts'
import type {
  KitMinimumChoice,
  KitParticipant,
  KitProductTotal,
  ProductInput,
} from '@/data/kit-overview.ts'
import { kitError } from '@/data/kit.ts'
import { MOCK_RIDERS } from '@/data/mock/riders.ts'
import { supabase } from '@/lib/supabase.ts'

// The coach's side of kit orders (TODO 15.2, KB §5, §12). RLS gives every row
// here to the coach only.

export interface KitOverview {
  /** By name. */
  participants: KitParticipant[]
  orders: KitOrder[]
  totals: KitProductTotal[]
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)

function mockTotals(): KitProductTotal[] {
  const lines = mockKit.orders.flatMap((o) => o.lines)
  return mockKit.products.flatMap((p) => {
    const count = (teamKit: boolean) =>
      lines
        .filter((l) => l.productId === p.id && l.teamKit === teamKit)
        .reduce((sum, l) => sum + l.quantity, 0)
    const [teamPieces, extraPieces] = [count(true), count(false)]
    const pieces = teamPieces + extraPieces
    if (pieces === 0) return []
    const shortBy = p.minPieces === null ? null : Math.max(p.minPieces - pieces, 0)
    const choice = mockKit.choices[p.id] ?? null
    const cancelledPieces = choice === 'cancel_extra' ? extraPieces : 0
    return [{ productId: p.id, teamPieces, extraPieces, cancelledPieces, pieces, shortBy, choice }]
  })
}

async function fetchOverview(roundId: string): Promise<KitOverview> {
  if (!supabase) {
    return structuredClone({
      participants: [...mockKit.participants].sort(byName),
      orders: mockKit.orders,
      totals: mockTotals(),
    })
  }
  const [participants, orders, lines, totals] = await Promise.all([
    supabase
      .from('kit_participants')
      .select('id, athlete_id, person_name, athletes(name)')
      .eq('round_id', roundId),
    supabase
      .from('v_kit_orders')
      .select('id, participant_id, saved_at, amount_due_cents, payment_status')
      .eq('round_id', roundId),
    supabase
      .from('kit_order_lines')
      .select(
        'order_id, product_id, team_kit, size, leg_cm, quantity, unit_price_cents, cancelled',
      ),
    supabase
      .from('v_kit_product_totals')
      .select('product_id, team_pieces, extra_pieces, cancelled_pieces, pieces, short_by, choice')
      .eq('round_id', roundId),
  ])
  const error = participants.error ?? orders.error ?? lines.error ?? totals.error
  if (error) throw new Error(`kit overview: ${error.message}`)

  const linesByOrder = new Map<string, KitLine[]>()
  for (const l of lines.data ?? []) {
    const list = linesByOrder.get(l.order_id) ?? []
    list.push({
      productId: l.product_id,
      teamKit: l.team_kit,
      size: l.size,
      legCm: l.leg_cm,
      quantity: l.quantity,
      unitPriceCents: l.unit_price_cents,
      cancelled: l.cancelled,
    })
    linesByOrder.set(l.order_id, list)
  }
  return {
    participants: (participants.data ?? [])
      .map((p) => ({
        id: p.id,
        athleteId: p.athlete_id,
        name: p.athletes?.name ?? p.person_name ?? 'Unknown',
      }))
      .sort(byName),
    // Every view column is nullable in the generated types.
    orders: (orders.data ?? []).flatMap((o) =>
      o.id && o.participant_id && o.saved_at && o.payment_status
        ? [
            {
              id: o.id,
              participantId: o.participant_id,
              savedAt: o.saved_at,
              amountDueCents: o.amount_due_cents ?? 0,
              paymentStatus: o.payment_status,
              lines: linesByOrder.get(o.id) ?? [],
            },
          ]
        : [],
    ),
    totals: (totals.data ?? []).flatMap((t) =>
      t.product_id
        ? [
            {
              productId: t.product_id,
              teamPieces: t.team_pieces ?? 0,
              extraPieces: t.extra_pieces ?? 0,
              cancelledPieces: t.cancelled_pieces ?? 0,
              pieces: t.pieces ?? 0,
              shortBy: t.short_by,
              choice: t.choice,
            },
          ]
        : [],
    ),
  }
}

export function useKitOverview(roundId: string | undefined) {
  return useQuery({
    queryKey: ['kit', 'overview', roundId],
    enabled: roundId !== undefined,
    queryFn: () => fetchOverview(roundId ?? ''),
  })
}

/** Active athletes, to choose participants from. */
export function useKitAthletes() {
  return useQuery({
    queryKey: ['kit', 'athletes'],
    queryFn: async (): Promise<{ id: string; name: string }[]> => {
      if (!supabase) return MOCK_RIDERS.map(({ id, name }) => ({ id, name }))
      const { data, error } = await supabase
        .from('athletes')
        .select('id, name')
        .eq('active', true)
        .order('name')
      if (error) throw new Error(`athletes: ${error.message}`)
      return data
    },
  })
}

function useKitMutation<T>(mutationFn: (arg: T) => Promise<void>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => client.invalidateQueries({ queryKey: ['kit'] }),
  })
}

export interface NewParticipant {
  roundId: string
  /** A rider, or a person by name only. */
  person: { athleteId: string; name: string } | { athleteId: null; name: string }
}

export const useAddParticipant = () =>
  useKitMutation(async ({ roundId, person }: NewParticipant) => {
    if (!supabase) {
      const id = `mock-participant-${person.athleteId ?? person.name}`
      mockKit.participants = [...mockKit.participants, { id, ...person }]
      return
    }
    const { error } = await supabase
      .from('kit_participants')
      .insert(
        person.athleteId === null
          ? { round_id: roundId, person_name: person.name }
          : { round_id: roundId, athlete_id: person.athleteId },
      )
    if (error?.code === '23505') throw new Error(`${person.name} already takes part.`)
    if (error) throw new Error(`${person.name} could not be added: ${error.message}`)
  })

export const useRemoveParticipant = () =>
  useKitMutation(async (participant: KitParticipant) => {
    if (!supabase) {
      mockKit.participants = mockKit.participants.filter((p) => p.id !== participant.id)
      return
    }
    const { data, error } = await supabase
      .from('kit_participants')
      .delete()
      .eq('id', participant.id)
      .select('id')
    if (error) throw new Error(`${participant.name} could not be removed: ${error.message}`)
    // The policy refuses quietly: an order may have come in meanwhile.
    if (data.length === 0) {
      throw new Error(`${participant.name} has an order and cannot be removed.`)
    }
  })

export const useSaveKitProduct = () =>
  useKitMutation(async ({ id, input }: { id: string | null; input: ProductInput }) => {
    if (!supabase) {
      const rest = mockKit.products.filter((p) => p.id !== id)
      mockKit.products = [...rest, { id: id ?? `mock-${input.name}`, ...input }].sort(
        (a, b) => a.sortOrder - b.sortOrder,
      )
      return
    }
    const row = {
      name: input.name,
      description: input.description,
      sizes: input.sizes,
      price_cents: input.priceCents,
      min_pieces: input.minPieces,
      product_url: input.url,
      leg_length_allowed: input.legLengthAllowed,
      team_kit: input.teamKit,
      active: input.active,
      sort_order: input.sortOrder,
    }
    const { error } = id
      ? await supabase.from('kit_products').update(row).eq('id', id)
      : await supabase.from('kit_products').insert(row)
    if (error?.code === '23505') throw new Error('Another product already has this name.')
    if (error) throw new Error(`The product could not be saved: ${error.message}`)
  })

/** `lastMinute` is a datetime-local value in Leipzig time. */
export const useSetClosingTime = () =>
  useKitMutation(async ({ roundId, lastMinute }: { roundId: string; lastMinute: string }) => {
    if (!supabase) {
      // Winter time is close enough for the mock.
      const closesAt = new Date(Date.parse(`${lastMinute}:00+01:00`) + 60_000)
      mockKit.round = {
        ...mockKit.round,
        closesAt: closesAt.toISOString(),
        status: closesAt.getTime() > Date.now() ? 'open' : 'closed',
      }
      if (mockKit.round.status === 'open') mockKit.choices = {}
      settleMockOrders()
      return
    }
    const { error } = await supabase.rpc('set_kit_closing_time', {
      p_round_id: roundId,
      p_last_minute: lastMinute,
    })
    if (error) throw kitError(error)
  })

// Confirm and pay (TODO 15.3) ---------------------------------------------------------

export const useChooseKitMinimum = () =>
  useKitMutation(async (arg: { roundId: string; productId: string; choice: KitMinimumChoice }) => {
    if (!supabase) {
      mockKit.choices = { ...mockKit.choices, [arg.productId]: arg.choice }
      settleMockOrders()
      return
    }
    const { error } = await supabase.rpc('choose_kit_minimum', {
      p_round_id: arg.roundId,
      p_product_id: arg.productId,
      p_choice: arg.choice,
    })
    if (error) throw kitError(error)
  })

export const useConfirmKitRound = () =>
  useKitMutation(async (roundId: string) => {
    if (!supabase) {
      if (!mockKit.paymentDetails && mockKit.orders.some((o) => o.amountDueCents > 0)) {
        throw new Error('Enter the account holder and IBAN first: someone has an amount due.')
      }
      mockKit.round = { ...mockKit.round, status: 'confirmed' }
      settleMockOrders()
      return
    }
    const { error } = await supabase.rpc('confirm_kit_round', { p_round_id: roundId })
    if (error) throw kitError(error)
  })

export const useMarkKitOrdered = () =>
  useKitMutation(async (roundId: string) => {
    if (!supabase) {
      mockKit.round = { ...mockKit.round, status: 'ordered' }
      return
    }
    const { error } = await supabase.rpc('mark_kit_round_ordered', { p_round_id: roundId })
    if (error) throw kitError(error)
  })

export const useSetKitPaid = () =>
  useKitMutation(async ({ orderId, paid }: { orderId: string; paid: boolean }) => {
    if (!supabase) {
      mockKit.orders = mockKit.orders.map((o) =>
        o.id === orderId ? { ...o, paymentStatus: paid ? 'paid' : 'to_pay' } : o,
      )
      return
    }
    const { error } = await supabase.rpc('set_kit_order_paid', {
      p_order_id: orderId,
      p_paid: paid,
    })
    if (error) throw kitError(error)
  })

export const useSavePaymentDetails = () =>
  useKitMutation(async ({ roundId, details }: { roundId: string; details: PaymentDetails }) => {
    if (!supabase) {
      mockKit.paymentDetails = details
      return
    }
    const { error } = await supabase.from('kit_payment_details').upsert({
      round_id: roundId,
      account_holder: details.accountHolder,
      iban: details.iban,
    })
    if (error) throw new Error(`The payment details could not be saved: ${error.message}`)
  })

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { mockKit, myMockParticipant, saveMockOrder } from '@/data/kit-mock.ts'
import {
  designCaption,
  type KitDraft,
  type KitOrder,
  type KitProduct,
  type KitRound,
  type PaymentDetails,
} from '@/data/kit-order.ts'
import { supabase } from '@/lib/supabase.ts'

// Kit orders (TODO 15.1, KB §5, §12): reading and saving. RLS gives a rider
// the round, the products and her own order only.

async function fetchRound(): Promise<KitRound | null> {
  if (!supabase) return { ...mockKit.round }
  // The newest round, as current_kit_round_id() picks it.
  const { data, error } = await supabase
    .from('v_kit_rounds')
    .select('id, name, closes_at, payment_due_on, payment_code, status')
    .order('created_at', { ascending: false })
    .order('id')
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(`kit round: ${error.message}`)
  // Every view column is nullable in the generated types.
  if (!data?.id || !data.name || !data.closes_at || !data.payment_due_on || !data.status) {
    return null
  }
  return {
    id: data.id,
    name: data.name,
    closesAt: data.closes_at,
    paymentDueOn: data.payment_due_on,
    paymentCode: data.payment_code,
    status: data.status,
  }
}

export function useKitRound() {
  return useQuery({ queryKey: ['kit', 'round'], queryFn: fetchRound })
}

async function fetchProducts(): Promise<KitProduct[]> {
  if (!supabase) return structuredClone(mockKit.products)
  const { data, error } = await supabase
    .from('kit_products')
    .select(
      'id, name, description, sizes, price_cents, min_pieces, product_url, leg_length_allowed, team_kit, active, sort_order',
    )
    .order('sort_order')
    .order('name')
  if (error) throw new Error(`kit products: ${error.message}`)
  return data.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    sizes: r.sizes,
    priceCents: r.price_cents,
    minPieces: r.min_pieces,
    url: r.product_url,
    legLengthAllowed: r.leg_length_allowed,
    teamKit: r.team_kit,
    active: r.active,
    sortOrder: r.sort_order,
  }))
}

export function useKitProducts() {
  return useQuery({ queryKey: ['kit', 'products'], queryFn: fetchProducts })
}

export interface MyKit {
  /** False when the coach has not added her to the round. */
  participant: boolean
  order: KitOrder | null
}

async function fetchMyKit(roundId: string): Promise<MyKit> {
  if (!supabase) {
    const me = myMockParticipant()
    const order = mockKit.orders.find((o) => o.participantId === me?.id)
    return { participant: me !== undefined, order: order ? structuredClone(order) : null }
  }
  const [participant, order] = await Promise.all([
    supabase.from('kit_participants').select('id').eq('round_id', roundId).maybeSingle(),
    supabase
      .from('v_kit_orders')
      .select('id, participant_id, saved_at, amount_due_cents, payment_status')
      .eq('round_id', roundId)
      .maybeSingle(),
  ])
  if (participant.error) throw new Error(`kit participants: ${participant.error.message}`)
  if (order.error) throw new Error(`kit order: ${order.error.message}`)
  const o = order.data
  if (!o?.id || !o.participant_id || !o.saved_at || !o.payment_status) {
    return { participant: participant.data !== null, order: null }
  }
  const lines = await supabase
    .from('kit_order_lines')
    .select('product_id, team_kit, size, leg_cm, quantity, unit_price_cents, cancelled')
    .eq('order_id', o.id)
  if (lines.error) throw new Error(`kit order lines: ${lines.error.message}`)
  return {
    participant: participant.data !== null,
    order: {
      id: o.id,
      participantId: o.participant_id,
      savedAt: o.saved_at,
      amountDueCents: o.amount_due_cents ?? 0,
      paymentStatus: o.payment_status,
      lines: lines.data.map((l) => ({
        productId: l.product_id,
        teamKit: l.team_kit,
        size: l.size,
        legCm: l.leg_cm,
        quantity: l.quantity,
        unitPriceCents: l.unit_price_cents,
        cancelled: l.cancelled,
      })),
    },
  }
}

/** The signed-in rider's own order. */
export function useMyKit(roundId: string | undefined) {
  return useQuery({
    queryKey: ['kit', 'mine', roundId],
    enabled: roundId !== undefined,
    queryFn: () => fetchMyKit(roundId ?? ''),
  })
}

/** The database's own sentences for a refusal; anything else gets a lead-in. */
export function kitError(error: { code?: string; message: string }): Error {
  return new Error(
    error.code === 'P0001' || error.code === '42501'
      ? error.message
      : `This could not be saved: ${error.message}`,
  )
}

export interface SaveKitOrderArgs {
  draft: KitDraft
  /** Whose order the coach saves; a rider saves her own. */
  participantId?: string
}

export interface SavedKitOrder {
  /** A correction changed the amount of a paid order, so it is unpaid again. */
  paidMarkCleared: boolean
}

async function saveOrder({ draft, participantId }: SaveKitOrderArgs): Promise<SavedKitOrder> {
  const team = Object.entries(draft.team).map(([productId, t]) => ({ productId, ...t }))
  if (!supabase) {
    const id = participantId ?? myMockParticipant()?.id
    if (!id) throw new Error('You are not part of this kit order. Ask the coach.')
    const wasPaid = mockKit.orders.some((o) => o.participantId === id && o.paymentStatus === 'paid')
    saveMockOrder(id, [
      ...team.map((t) => ({ ...t, teamKit: true, quantity: 1 })),
      ...draft.extra.map(({ productId, size, legCm, quantity }) => ({
        productId,
        size,
        legCm,
        quantity,
        teamKit: false,
      })),
    ])
    return { paidMarkCleared: wasPaid }
  }
  // No prices: the server sets them.
  const { data, error } = await supabase.rpc('save_kit_order', {
    p_team: team.map((t) => ({ product_id: t.productId, size: t.size, leg_cm: t.legCm })),
    p_extra: draft.extra.map((l) => ({
      product_id: l.productId,
      size: l.size,
      leg_cm: l.legCm,
      quantity: l.quantity,
    })),
    p_participant_id: participantId,
  })
  if (error) throw kitError(error)
  return { paidMarkCleared: data[0]?.paid_mark_cleared ?? false }
}

export function useSaveKitOrder() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: saveOrder,
    onSuccess: () => client.invalidateQueries({ queryKey: ['kit'] }),
    // The round may have closed, or a product or price may have changed, while she was editing.
    onError: async () => {
      await client.invalidateQueries({ queryKey: ['kit', 'round'] })
      await client.invalidateQueries({ queryKey: ['kit', 'products'] })
    },
  })
}

/** Account holder and IBAN: the coach always, a rider once she owes a final amount. */
export function usePaymentDetails(roundId: string, enabled = true) {
  return useQuery({
    queryKey: ['kit', 'payment-details', roundId],
    enabled,
    queryFn: async (): Promise<PaymentDetails | null> => {
      if (!supabase) return mockKit.paymentDetails
      const { data, error } = await supabase
        .from('kit_payment_details')
        .select('account_holder, iban')
        .eq('round_id', roundId)
        .maybeSingle()
      if (error) throw new Error(`payment details: ${error.message}`)
      return data ? { accountHolder: data.account_holder, iban: data.iban } : null
    },
  })
}

export interface KitPicture {
  caption: string
  url: string
}

const DESIGN_URL_SECONDS = 60 * 60

/** Pictures of the kit design, in file name order (runbook §20). */
export function useKitDesign() {
  return useQuery({
    queryKey: ['kit-design'],
    staleTime: (DESIGN_URL_SECONDS - 10 * 60) * 1000,
    queryFn: async (): Promise<KitPicture[]> => {
      if (!supabase) return []
      const bucket = supabase.storage.from('kit-design')
      const files = await bucket.list('', { sortBy: { column: 'name', order: 'asc' } })
      if (files.error) throw new Error(`kit design: ${files.error.message}`)
      const names = files.data
        .map((f) => f.name)
        .filter((name) => /\.(webp|png|jpe?g)$/i.test(name))
      if (names.length === 0) return []
      const signed = await bucket.createSignedUrls(names, DESIGN_URL_SECONDS)
      if (signed.error) throw new Error(`kit design: ${signed.error.message}`)
      return signed.data.flatMap((s) =>
        s.path && s.signedUrl ? [{ caption: designCaption(s.path), url: s.signedUrl }] : [],
      )
    },
  })
}

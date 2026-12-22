import { Link } from '@tanstack/react-router'
import { Download } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs.tsx'
import {
  useAddParticipant,
  useChooseKitMinimum,
  useKitAthletes,
  useKitOverview,
  useRemoveParticipant,
  useSetClosingTime,
  useSetKitPaid,
  type KitOverview,
} from '@/data/kit-coach.ts'
import {
  deadlineLabel,
  formatCents,
  formatLeipzig,
  legLengthLabel,
  PAYMENT_STATUS_LABELS,
  type KitProduct,
  type KitRound,
  type KitRoundStatus,
} from '@/data/kit-order.ts'
import {
  closingInputValue,
  minimumLabel,
  packingCsv,
  pieceRows,
  supplierCsv,
  type KitParticipant,
  type KitProductTotal,
} from '@/data/kit-overview.ts'
import { useKitProducts, useKitRound } from '@/data/kit.ts'
import { downloadCsv } from '@/lib/csv.ts'
import { formatDate } from '@/lib/format.ts'
import { slugify } from '@/lib/slug.ts'
import { NextStep, PaymentDetailsPanel } from '@/pages/kit/confirm.tsx'
import { ProductsPanel } from '@/pages/kit/products.tsx'
import { Panel } from '@/pages/rider/panels.tsx'

// Kit orders for the coach (TODO 15.2, KB §12): who has ordered, pieces and
// minimums, products, participants, the closing time and the exports.

const control =
  'h-9 rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50'

const STATUS_LABELS: Record<KitRoundStatus, string> = {
  open: 'Open',
  closed: 'Closed',
  confirmed: 'Confirmed',
  ordered: 'Ordered',
}

export function KitPage() {
  const round = useKitRound()
  const products = useKitProducts()
  const overview = useKitOverview(round.data?.id)
  const error = round.error ?? products.error ?? overview.error

  return (
    <section aria-labelledby="page-title" className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 id="page-title" className="text-2xl font-semibold">
          {round.data?.name ?? 'Kit'}
        </h1>
        {round.data && <Badge variant="outline">{STATUS_LABELS[round.data.status]}</Badge>}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          Kit orders could not be loaded: {error.message}
        </p>
      ) : round.data === null ? (
        <p className="text-sm text-muted-foreground">There is no kit order at the moment.</p>
      ) : !round.data || !products.data || !overview.data ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading kit orders…
        </p>
      ) : (
        <Overview round={round.data} products={products.data} overview={overview.data} />
      )}
    </section>
  )
}

function Overview({
  round,
  products,
  overview,
}: {
  round: KitRound
  products: KitProduct[]
  overview: KitOverview
}) {
  return (
    <>
      <ClosingTime key={round.closesAt} round={round} />
      {round.status !== 'open' && (
        <NextStep round={round} products={products} overview={overview} />
      )}
      <Tabs defaultValue="orders" className="gap-4">
        <TabsList>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="pieces">Pieces</TabsTrigger>
          <TabsTrigger value="products">Products</TabsTrigger>
          <TabsTrigger value="payment">Payment</TabsTrigger>
        </TabsList>
        <TabsContent value="orders" className="space-y-4">
          <OrdersPanel overview={overview} ordered={round.status === 'ordered'} />
          {round.status !== 'ordered' && <AddParticipant round={round} overview={overview} />}
        </TabsContent>
        <TabsContent value="pieces">
          <PiecesPanel round={round} products={products} overview={overview} />
        </TabsContent>
        <TabsContent value="products">
          <ProductsPanel products={products} />
        </TabsContent>
        <TabsContent value="payment">
          <PaymentDetailsPanel round={round} />
        </TabsContent>
      </Tabs>
    </>
  )
}

function ClosingTime({ round }: { round: KitRound }) {
  const move = useSetClosingTime()
  const [value, setValue] = useState(() => closingInputValue(round.closesAt))
  const movable = round.status === 'open' || round.status === 'closed'
  return (
    <Panel title="Deadline">
      <p className="text-sm">
        {round.status === 'open' ? 'Orders close on' : 'Orders closed on'}{' '}
        <strong>{deadlineLabel(round.closesAt)}</strong> (Leipzig time). Payment is due on{' '}
        {formatDate(round.paymentDueOn)}.
      </p>
      {movable && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (value) move.mutate({ roundId: round.id, lastMinute: value })
          }}
        >
          <div className="space-y-1">
            <label htmlFor="kit-closing" className="block text-xs text-muted-foreground">
              Last Minute to Order (Leipzig Time)
            </label>
            <input
              id="kit-closing"
              type="datetime-local"
              value={value}
              onChange={(e) => {
                setValue(e.target.value)
              }}
              className={control}
            />
          </div>
          <Button
            type="submit"
            variant="outline"
            disabled={move.isPending || !value || value === closingInputValue(round.closesAt)}
          >
            Move Deadline
          </Button>
          <p className="basis-full text-xs text-muted-foreground">
            The payment due date moves with it.
            {round.status === 'closed' && ' A later time reopens orders for the riders.'}
          </p>
        </form>
      )}
      {move.error && (
        <p role="alert" className="text-sm text-destructive">
          {move.error.message}
        </p>
      )}
    </Panel>
  )
}

function OrdersPanel({ overview, ordered }: { overview: KitOverview; ordered: boolean }) {
  const remove = useRemoveParticipant()
  const pay = useSetKitPaid()
  const orderOf = new Map(overview.orders.map((o) => [o.participantId, o]))
  const sum = (paid: boolean) =>
    overview.orders
      .filter((o) => !paid || o.paymentStatus === 'paid')
      .reduce((total, o) => total + o.amountDueCents, 0)

  return (
    <Panel title="Who Has Ordered">
      <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <Fact label="Ordered">
          {`${String(overview.orders.length)} of ${String(overview.participants.length)}`}
        </Fact>
        <Fact label="Total Due">{formatCents(sum(false))}</Fact>
        <Fact label="Total Paid">{formatCents(sum(true))}</Fact>
      </dl>
      {overview.participants.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody takes part yet. Add people below.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-1 pr-3 font-normal">Name</th>
                <th className="py-1 pr-3 font-normal">Order</th>
                <th className="py-1 pr-3 font-normal">Saved</th>
                <th className="py-1 pr-3 text-right font-normal">Amount Due</th>
                <th className="py-1 pr-3 font-normal">Payment</th>
                <th className="py-1 font-normal">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {overview.participants.map((person) => {
                const order = orderOf.get(person.id)
                const action = ordered ? 'View' : order ? 'Edit' : 'Enter'
                return (
                  <tr key={person.id} className="border-t">
                    <td className="py-1.5 pr-3">
                      {person.name}
                      {person.athleteId === null && (
                        <span className="text-muted-foreground"> (no login)</span>
                      )}
                    </td>
                    <td className="py-1.5 pr-3">
                      {order ? 'Ordered' : <strong className="text-mandatory">Missing</strong>}
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap tabular-nums">
                      {order ? formatLeipzig(order.savedAt) : '–'}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">
                      {order ? formatCents(order.amountDueCents) : '–'}
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">
                      {order ? PAYMENT_STATUS_LABELS[order.paymentStatus] : '–'}
                    </td>
                    <td className="py-1.5">
                      <div className="flex justify-end gap-2">
                        {!order && !ordered && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Remove ${person.name}`}
                            disabled={remove.isPending}
                            onClick={() => {
                              remove.mutate(person)
                            }}
                          >
                            Remove
                          </Button>
                        )}
                        {order && ['to_pay', 'overdue', 'paid'].includes(order.paymentStatus) && (
                          <Button
                            size="sm"
                            variant={order.paymentStatus === 'paid' ? 'ghost' : 'outline'}
                            aria-label={
                              order.paymentStatus === 'paid'
                                ? `Undo Paid for ${person.name}`
                                : `Mark Paid for ${person.name}`
                            }
                            disabled={pay.isPending}
                            onClick={() => {
                              pay.mutate({
                                orderId: order.id,
                                paid: order.paymentStatus !== 'paid',
                              })
                            }}
                          >
                            {order.paymentStatus === 'paid' ? 'Undo Paid' : 'Mark Paid'}
                          </Button>
                        )}
                        <Button size="sm" variant="outline" asChild>
                          <Link
                            to="/kit/orders/$participantId"
                            params={{ participantId: person.id }}
                            aria-label={`${action} Order for ${person.name}`}
                          >
                            {action}
                          </Link>
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {(remove.error ?? pay.error) && (
        <p role="alert" className="text-sm text-destructive">
          {(remove.error ?? pay.error)?.message}
        </p>
      )}
    </Panel>
  )
}

function AddParticipant({ round, overview }: { round: KitRound; overview: KitOverview }) {
  const athletes = useKitAthletes()
  const add = useAddParticipant()
  const [athleteId, setAthleteId] = useState('')
  const [name, setName] = useState('')
  const taken = new Set(overview.participants.map((p: KitParticipant) => p.athleteId))
  const available = (athletes.data ?? []).filter((a) => !taken.has(a.id))

  function addRider(e: FormEvent) {
    e.preventDefault()
    const rider = available.find((a) => a.id === athleteId)
    if (!rider) return
    add.mutate(
      { roundId: round.id, person: { athleteId: rider.id, name: rider.name } },
      {
        onSuccess: () => {
          setAthleteId('')
        },
      },
    )
  }

  function addPerson(e: FormEvent) {
    e.preventDefault()
    if (name.trim() === '') return
    add.mutate(
      { roundId: round.id, person: { athleteId: null, name: name.trim() } },
      {
        onSuccess: () => {
          setName('')
        },
      },
    )
  }

  return (
    <Panel title="Add Participants">
      <div className="grid gap-4 sm:grid-cols-2">
        <form onSubmit={addRider} className="flex items-end gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <label htmlFor="kit-rider" className="text-xs text-muted-foreground">
              Rider
            </label>
            <select
              id="kit-rider"
              value={athleteId}
              onChange={(e) => {
                setAthleteId(e.target.value)
              }}
              className={`${control} w-full`}
            >
              <option value="">Choose a rider…</option>
              {available.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="outline" disabled={add.isPending || athleteId === ''}>
            Add Rider
          </Button>
        </form>
        <form onSubmit={addPerson} className="flex items-end gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <label htmlFor="kit-person" className="text-xs text-muted-foreground">
              Person Without a Login
            </label>
            <input
              id="kit-person"
              value={name}
              maxLength={100}
              onChange={(e) => {
                setName(e.target.value)
              }}
              className={`${control} w-full`}
            />
          </div>
          <Button type="submit" variant="outline" disabled={add.isPending || name.trim() === ''}>
            Add Person
          </Button>
        </form>
      </div>
      {(add.error ?? athletes.error) && (
        <p role="alert" className="text-sm text-destructive">
          {(add.error ?? athletes.error)?.message}
        </p>
      )}
    </Panel>
  )
}

function PiecesPanel({
  round,
  products,
  overview,
}: {
  round: KitRound
  products: KitProduct[]
  overview: KitOverview
}) {
  const rows = pieceRows(products, overview.orders)
  const file = slugify(round.name)
  return (
    <Panel title="Pieces">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          disabled={round.status === 'open' || rows.length === 0}
          onClick={() => {
            downloadCsv(`${file}-supplier.csv`, supplierCsv(products, overview.orders))
          }}
        >
          <Download aria-hidden="true" />
          Supplier Export
        </Button>
        <Button
          variant="outline"
          disabled={rows.length === 0}
          onClick={() => {
            downloadCsv(
              `${file}-packing-list.csv`,
              packingCsv(products, overview.orders, overview.participants),
            )
          }}
        >
          <Download aria-hidden="true" />
          Packing List
        </Button>
        {round.status === 'open' && (
          <span className="text-xs text-muted-foreground">
            The supplier export is available once orders have closed.
          </span>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="py-1 pr-3 font-normal">Product</th>
              <th className="py-1 pr-3 text-right font-normal">Team Kit</th>
              <th className="py-1 pr-3 text-right font-normal">Extra</th>
              <th className="py-1 pr-3 text-right font-normal">Pieces</th>
              <th className="py-1 pr-3 text-right font-normal">Minimum</th>
              <th className="py-1 font-normal">Check</th>
            </tr>
          </thead>
          {products.map((product) => {
            const total = overview.totals.find((t) => t.productId === product.id)
            if (!total && !product.active) return null
            return (
              <tbody key={product.id} className="border-t">
                <tr className="font-medium">
                  <th scope="rowgroup" className="py-1.5 pr-3 text-left font-medium">
                    {product.name}
                  </th>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{total?.teamPieces ?? 0}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    {(total?.extraPieces ?? 0) - (total?.cancelledPieces ?? 0)}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    {(total?.pieces ?? 0) - (total?.cancelledPieces ?? 0)}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    {product.minPieces ?? '–'}
                  </td>
                  <td
                    className={
                      total?.shortBy
                        ? 'py-1.5 whitespace-nowrap text-mandatory'
                        : 'py-1.5 whitespace-nowrap'
                    }
                  >
                    {minimumLabel(total)}
                    {total?.shortBy ? (
                      <MinimumChoice round={round} product={product} total={total} />
                    ) : null}
                  </td>
                </tr>
                {rows
                  .filter((r) => r.product.id === product.id)
                  .map((r) => (
                    <tr
                      key={`${r.size}|${String(r.legCm)}`}
                      className="text-xs text-muted-foreground"
                    >
                      <th scope="row" className="py-0.5 pr-3 pl-4 text-left font-normal">
                        {r.size}
                        {product.legLengthAllowed && ` · ${legLengthLabel(r.legCm)}`}
                      </th>
                      <td className="py-0.5 pr-3 text-right tabular-nums">{r.team}</td>
                      <td className="py-0.5 pr-3 text-right tabular-nums">{r.extra}</td>
                      <td className="py-0.5 pr-3 text-right tabular-nums">{r.team + r.extra}</td>
                      <td colSpan={2} />
                    </tr>
                  ))}
              </tbody>
            )
          })}
        </table>
      </div>
    </Panel>
  )
}

/** For a product below its minimum: the coach's decision once the round has closed. */
function MinimumChoice({
  round,
  product,
  total,
}: {
  round: KitRound
  product: KitProduct
  total: KitProductTotal
}) {
  const choose = useChooseKitMinimum()
  if (round.status === 'open') return null
  if (round.status !== 'closed') {
    return total.choice === 'cancel_extra'
      ? ` · ${String(total.cancelledPieces)} extra cancelled`
      : ' · Ordered anyway'
  }
  const options = [
    { choice: 'order_anyway', label: 'Order Anyway' },
    { choice: 'cancel_extra', label: 'Cancel Extra Pieces' },
  ] as const
  return (
    <span
      role="group"
      aria-label={`Decision for ${product.name}`}
      className="ml-3 inline-flex gap-2"
    >
      {options
        // Team kit is never cancelled: without extra pieces there is nothing to cancel.
        .filter((o) => o.choice === 'order_anyway' || total.extraPieces > 0)
        .map(({ choice, label }) => (
          <Button
            key={choice}
            size="sm"
            variant={total.choice === choice ? 'default' : 'outline'}
            aria-pressed={total.choice === choice}
            disabled={choose.isPending}
            onClick={() => {
              choose.mutate({ roundId: round.id, productId: product.id, choice })
            }}
          >
            {label}
          </Button>
        ))}
      {choose.error && (
        <span role="alert" className="text-destructive">
          {choose.error.message}
        </span>
      )}
    </span>
  )
}

function Fact({ label, children }: { label: string; children: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{children}</dd>
    </div>
  )
}

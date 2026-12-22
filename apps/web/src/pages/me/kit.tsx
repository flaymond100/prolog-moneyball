import { KitOrderForm } from '@/components/kit-order-form.tsx'
import { KitOrderLines } from '@/components/kit-order-lines.tsx'
import {
  closedMessage,
  deadlineLabel,
  formatCents,
  formatLeipzig,
  PAYMENT_STATUS_LABELS,
  type KitOrder,
  type KitProduct,
  type KitRound,
} from '@/data/kit-order.ts'
import { useKitProducts, useKitRound, useMyKit, useSaveKitOrder } from '@/data/kit.ts'
import { Panel } from '@/pages/rider/panels.tsx'

// Kit in the rider portal (TODO 15.1, KB §12): she orders until the round
// closes, then reads what she ordered.

export function MyKitPage() {
  const round = useKitRound()
  const products = useKitProducts()
  const mine = useMyKit(round.data?.id)
  const error = round.error ?? products.error ?? mine.error

  return (
    <section aria-labelledby="page-title" className="max-w-3xl space-y-4">
      <h1 id="page-title" className="text-2xl font-semibold">
        {round.data?.name ?? 'Kit'}
      </h1>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          The kit order could not be loaded: {error.message}
        </p>
      ) : round.data === null ? (
        <p className="text-sm text-muted-foreground">There is no kit order at the moment.</p>
      ) : !round.data || !products.data || !mine.data ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading your kit order…
        </p>
      ) : !mine.data.participant ? (
        <p>You are not part of this kit order. Ask the coach.</p>
      ) : (
        <MyOrder round={round.data} products={products.data} order={mine.data.order} />
      )}
    </section>
  )
}

function MyOrder({
  round,
  products,
  order,
}: {
  round: KitRound
  products: KitProduct[]
  order: KitOrder | null
}) {
  const save = useSaveKitOrder()
  const open = round.status === 'open'
  const final = round.status === 'confirmed' || round.status === 'ordered'
  const ready = products.some((p) => p.teamKit)

  return (
    <>
      <div className="space-y-1 text-sm">
        {open ? (
          <>
            <p>
              Order by <strong>{deadlineLabel(round.closesAt)}</strong> (Leipzig time). You can
              change your order until then.
            </p>
            <p className="text-muted-foreground">
              Only a saved order counts. Changes you do not save are lost.
            </p>
          </>
        ) : (
          <p>{closedMessage(round.closesAt)}</p>
        )}
        {!final && (
          <p className="text-muted-foreground">
            Please do not transfer money yet. We confirm the final amount after orders close.
          </p>
        )}
      </div>

      <Panel title="Your Order">
        {order ? (
          <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <Fact label="Saved">{formatLeipzig(order.savedAt)}</Fact>
            <Fact label="Amount Due">{formatCents(order.amountDueCents)}</Fact>
            <Fact label="Payment">{PAYMENT_STATUS_LABELS[order.paymentStatus]}</Fact>
          </dl>
        ) : (
          <p className="text-sm">
            {open ? 'You have not ordered yet.' : 'You did not save an order.'}
          </p>
        )}
        {!open && order && <KitOrderLines lines={order.lines} products={products} />}
      </Panel>

      {open &&
        (ready ? (
          <KitOrderForm
            // A saved order starts the form afresh from what the server stored.
            key={order?.savedAt ?? 'new'}
            products={products}
            order={order}
            saving={save.isPending}
            justSaved={save.isSuccess}
            error={save.error?.message}
            onSave={(draft) => {
              save.mutate({ draft })
            }}
          />
        ) : (
          <p className="text-sm">The kit list is not ready yet. Try again later.</p>
        ))}
    </>
  )
}

function Fact({ label, children }: { label: string; children: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  )
}

import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { KitOrderForm } from '@/components/kit-order-form.tsx'
import { KitOrderLines } from '@/components/kit-order-lines.tsx'
import { useKitOverview } from '@/data/kit-coach.ts'
import { useKitProducts, useKitRound, useSaveKitOrder } from '@/data/kit.ts'
import { Panel } from '@/pages/rider/panels.tsx'

// The coach enters or corrects one participant's order (TODO 15.2, KB §12),
// until the kit is ordered from the suppliers.

export function KitOrderPage({ participantId }: { participantId: string }) {
  const round = useKitRound()
  const products = useKitProducts()
  const overview = useKitOverview(round.data?.id)
  const save = useSaveKitOrder()
  const error = round.error ?? products.error ?? overview.error
  const person = overview.data?.participants.find((p) => p.id === participantId)
  const order = overview.data?.orders.find((o) => o.participantId === participantId) ?? null

  return (
    <section aria-labelledby="page-title" className="max-w-3xl space-y-4">
      <Link
        to="/kit"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Kit
      </Link>
      <h1 id="page-title" className="text-2xl font-semibold">
        {person ? `Order for ${person.name}` : 'Order'}
      </h1>
      {save.data?.paidMarkCleared && (
        <p role="alert" className="rounded-md bg-mandatory-soft px-3 py-2 text-sm">
          The amount due has changed, so this order is no longer marked as paid.
        </p>
      )}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          The order could not be loaded: {error.message}
        </p>
      ) : !round.data || !products.data || !overview.data ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the order…
        </p>
      ) : !person ? (
        <p className="text-sm text-muted-foreground">This person does not take part.</p>
      ) : round.data.status === 'ordered' ? (
        <>
          <p className="text-sm">The kit has been ordered. Orders can no longer change.</p>
          {order && (
            <Panel title="Order">
              <KitOrderLines lines={order.lines} products={products.data} />
            </Panel>
          )}
        </>
      ) : (
        <KitOrderForm
          // A saved order starts the form afresh from what the server stored.
          key={order?.savedAt ?? 'new'}
          products={products.data}
          order={order}
          saving={save.isPending}
          justSaved={save.isSuccess}
          error={save.error?.message}
          onSave={(draft) => {
            save.mutate({ draft, participantId })
          }}
        />
      )}
    </section>
  )
}

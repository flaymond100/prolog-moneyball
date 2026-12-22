import { KitOrderForm } from '@/components/kit-order-form.tsx'
import { KitOrderLines } from '@/components/kit-order-lines.tsx'
import {
  closedMessage,
  deadlineLabel,
  formatCents,
  formatIban,
  formatLeipzig,
  PAYMENT_STATUS_LABELS,
  type KitOrder,
  type KitProduct,
  type KitRound,
} from '@/data/kit-order.ts'
import {
  useKitDesign,
  useKitProducts,
  useKitRound,
  useMyKit,
  usePaymentDetails,
  useSaveKitOrder,
} from '@/data/kit.ts'
import { useMyProfile } from '@/data/rider-contact.ts'
import { formatDate } from '@/lib/format.ts'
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

      <DesignPreview />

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

      {(order?.paymentStatus === 'to_pay' || order?.paymentStatus === 'overdue') && (
        <HowToPay round={round} order={order} />
      )}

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

/** Pictures only: without them, or if they fail to load, she can still order. */
function DesignPreview() {
  const design = useKitDesign()
  if (!design.data?.length) return null
  return (
    <Panel title="Kit Design">
      <p className="text-sm text-muted-foreground">
        This is the design in general. The cut and details of the products you order can differ. Tap
        a picture to enlarge it.
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {design.data.map((picture) => (
          <li key={picture.caption}>
            <a
              href={picture.url}
              target="_blank"
              rel="noreferrer"
              className="block space-y-1 text-center text-xs text-muted-foreground"
            >
              {/* The drawings have a white background in both themes. */}
              <img
                src={picture.url}
                alt=""
                className="aspect-[3/2] w-full rounded-lg border bg-white object-contain"
              />
              {picture.caption}
              <span className="sr-only"> design (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/** Shown once the round is confirmed, to a rider with an unpaid amount. */
function HowToPay({ round, order }: { round: KitRound; order: KitOrder }) {
  const details = usePaymentDetails(round.id)
  const profile = useMyProfile()
  return (
    <Panel title="How to Pay">
      {(details.error ?? profile.error) ? (
        <p role="alert" className="text-sm text-destructive">
          The payment details could not be loaded: {(details.error ?? profile.error)?.message}
        </p>
      ) : !details.data || !profile.data ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the payment details…
        </p>
      ) : (
        <>
          <p className="text-sm">
            Please transfer <strong>{formatCents(order.amountDueCents)}</strong> by{' '}
            <strong>{formatDate(round.paymentDueOn)}</strong>
            {order.paymentStatus === 'overdue' && ' (this date has passed)'}.
          </p>
          <dl className="space-y-2 text-sm select-text">
            <Fact label="Account Holder">{details.data.accountHolder}</Fact>
            <Fact label="IBAN">{formatIban(details.data.iban)}</Fact>
            <Fact label="Payment Reference">{`${round.paymentCode} ${profile.data.name}`}</Fact>
          </dl>
          <p className="text-xs text-muted-foreground">
            The coach marks your order as paid when the money has arrived.
          </p>
        </>
      )}
    </Panel>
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

import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button.tsx'
import {
  useConfirmKitRound,
  useMarkKitOrdered,
  useSavePaymentDetails,
  type KitOverview,
} from '@/data/kit-coach.ts'
import {
  formatCents,
  formatIban,
  type KitProduct,
  type KitRound,
  type PaymentDetails,
} from '@/data/kit-order.ts'
import { paymentDetailsSchema } from '@/data/kit-overview.ts'
import { usePaymentDetails } from '@/data/kit.ts'
import { Panel } from '@/pages/rider/panels.tsx'

// Closing a kit round (TODO 15.3, KB §12): confirm it, mark it as ordered, and
// the payment details riders see in between.

export function NextStep({
  round,
  products,
  overview,
}: {
  round: KitRound
  products: readonly KitProduct[]
  overview: KitOverview
}) {
  const confirm = useConfirmKitRound()
  const order = useMarkKitOrdered()
  const error = confirm.error ?? order.error
  const undecided = overview.totals
    .filter((t) => t.shortBy && !t.choice)
    .map((t) => products.find((p) => p.id === t.productId)?.name ?? 'Product')
  const unpaid = overview.participants.flatMap((person) => {
    const o = overview.orders.find((x) => x.participantId === person.id)
    return o && (o.paymentStatus === 'to_pay' || o.paymentStatus === 'overdue')
      ? [`${person.name} (${formatCents(o.amountDueCents)})`]
      : []
  })

  function confirmRound() {
    const sure = window.confirm(
      'Confirm the round? The totals become final, riders see how to pay, and the deadline can no longer move.',
    )
    if (sure) confirm.mutate(round.id)
  }

  function markOrdered() {
    const warning = unpaid.length > 0 ? `Not paid yet: ${unpaid.join(', ')}.\n\n` : ''
    const sure = window.confirm(
      `${warning}Mark the kit as ordered? After this only the payment status can change.`,
    )
    if (sure) order.mutate(round.id)
  }

  return (
    <Panel title="Next Step">
      {round.status === 'closed' && (
        <>
          <p className="text-sm">
            {undecided.length > 0
              ? `Below the minimum: ${undecided.join(', ')}. Choose Order Anyway or Cancel Extra Pieces under Pieces, then confirm the round.`
              : 'Check the orders and the payment details, then confirm the round.'}
          </p>
          <Button disabled={undecided.length > 0 || confirm.isPending} onClick={confirmRound}>
            Confirm Round
          </Button>
        </>
      )}
      {round.status === 'confirmed' && (
        <>
          <p className="text-sm">
            The totals are final and riders see how to pay. Place the order with the suppliers, then
            mark it here.
          </p>
          {unpaid.length > 0 && (
            <p className="text-sm text-mandatory">Not paid yet: {unpaid.join(', ')}.</p>
          )}
          <Button disabled={order.isPending} onClick={markOrdered}>
            Mark as Ordered
          </Button>
        </>
      )}
      {round.status === 'ordered' && (
        <p className="text-sm">
          The kit is ordered. Only the payment status can still change.
          {unpaid.length > 0 && ` Not paid yet: ${unpaid.join(', ')}.`}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
    </Panel>
  )
}

export function PaymentDetailsPanel({ round }: { round: KitRound }) {
  const details = usePaymentDetails(round.id)
  return (
    <Panel title="Payment Details">
      <p className="text-sm text-muted-foreground">
        Riders with an amount due see these once the round is confirmed, with the reference{' '}
        {round.paymentCode} and their name.
      </p>
      {details.error ? (
        <p role="alert" className="text-sm text-destructive">
          The payment details could not be loaded: {details.error.message}
        </p>
      ) : details.data === undefined ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the payment details…
        </p>
      ) : (
        <DetailsForm
          key={details.data?.iban ?? 'new'}
          round={round}
          saved={details.data}
          locked={round.status === 'ordered'}
        />
      )}
    </Panel>
  )
}

function DetailsForm({
  round,
  saved,
  locked,
}: {
  round: KitRound
  saved: PaymentDetails | null
  locked: boolean
}) {
  const save = useSavePaymentDetails()
  const [accountHolder, setAccountHolder] = useState(saved?.accountHolder ?? '')
  const [iban, setIban] = useState(saved ? formatIban(saved.iban) : '')
  const [errors, setErrors] = useState<Partial<Record<keyof PaymentDetails, string>>>({})

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = paymentDetailsSchema.safeParse({ accountHolder, iban })
    if (!parsed.success) {
      const next: typeof errors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof PaymentDetails | undefined
        if (key && !next[key]) next[key] = issue.message
      }
      setErrors(next)
      return
    }
    setErrors({})
    save.mutate({ roundId: round.id, details: parsed.data })
  }

  const field = (
    key: keyof PaymentDetails,
    label: string,
    value: string,
    set: (value: string) => void,
  ) => (
    <div className="space-y-1">
      <label htmlFor={`payment-${key}`} className="text-xs text-muted-foreground">
        {label}
      </label>
      <input
        id={`payment-${key}`}
        value={value}
        disabled={locked}
        autoComplete="off"
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `payment-${key}-error` : undefined}
        onChange={(e) => {
          set(e.target.value)
        }}
        className="h-9 w-full rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 aria-invalid:border-destructive"
      />
      {errors[key] && (
        <p id={`payment-${key}-error`} className="text-xs text-destructive">
          {errors[key]}
        </p>
      )}
    </div>
  )

  return (
    <form onSubmit={submit} noValidate aria-label="Payment details" className="max-w-md space-y-3">
      {field('accountHolder', 'Account Holder', accountHolder, setAccountHolder)}
      {field('iban', 'IBAN', iban, setIban)}
      {!locked && (
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save Payment Details'}
        </Button>
      )}
      {save.isSuccess && (
        <p role="status" className="text-sm text-muted-foreground">
          Saved.
        </p>
      )}
      {save.error && (
        <p role="alert" className="text-sm text-destructive">
          {save.error.message}
        </p>
      )}
    </form>
  )
}

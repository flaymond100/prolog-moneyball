import { Minus, Plus, Trash2 } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button.tsx'
import {
  draftFrom,
  draftProblem,
  draftTotalCents,
  formatCents,
  LEG_LENGTHS,
  legLengthLabel,
  MAX_PIECES,
  onlySize,
  pricesChanged,
  productsFor,
  type ExtraLine,
  type KitDraft,
  type KitOrder,
  type KitProduct,
  type TeamChoice,
} from '@/data/kit-order.ts'
import { cn } from '@/lib/utils.ts'
import { Panel } from '@/pages/rider/panels.tsx'

// The kit order form (TODO 15.1, KB §12): a size for every team kit item,
// extra kit, the total and Save Order. Nothing is stored until it is saved.

// 16 px text on phones, or iOS zooms in on every field.
const control =
  'h-11 w-full rounded-md border bg-transparent px-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring/50 aria-invalid:border-destructive sm:h-10 sm:text-sm'

function ProductText({ product, price }: { product: KitProduct; price?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="font-medium">
        {product.name}
        {price && <span className="ml-2 tabular-nums">{formatCents(product.priceCents)}</span>}
      </p>
      <p className="text-xs text-muted-foreground">
        {product.description}{' '}
        {product.url && (
          <a
            href={product.url}
            target="_blank"
            rel="noreferrer"
            className="text-primary underline underline-offset-2"
          >
            View Product<span className="sr-only"> {product.name} (opens in a new tab)</span>
          </a>
        )}
      </p>
    </div>
  )
}

/** Size, plus leg length where the product allows it. */
function ChoiceFields({
  product,
  value,
  onChange,
  invalid,
  label,
}: {
  product: KitProduct
  value: TeamChoice
  onChange: (value: TeamChoice) => void
  invalid: boolean
  /** Which piece this is, for screen readers. */
  label: string
}) {
  const id = useId()
  return (
    <>
      <div className="min-w-0 flex-1 space-y-1">
        <label htmlFor={`${id}-size`} className="text-xs text-muted-foreground">
          Size<span className="sr-only"> of {label}</span>
        </label>
        <select
          id={`${id}-size`}
          value={value.size}
          aria-invalid={invalid && value.size === '' ? true : undefined}
          onChange={(e) => {
            onChange({ ...value, size: e.target.value })
          }}
          className={control}
        >
          <option value="">Choose…</option>
          {product.sizes.map((size) => (
            <option key={size}>{size}</option>
          ))}
        </select>
      </div>
      {product.legLengthAllowed && (
        <div className="min-w-0 flex-1 space-y-1">
          <label htmlFor={`${id}-leg`} className="text-xs text-muted-foreground">
            Leg Length<span className="sr-only"> of {label}</span>
          </label>
          <select
            id={`${id}-leg`}
            value={value.legCm}
            onChange={(e) => {
              onChange({ ...value, legCm: Number(e.target.value) })
            }}
            className={control}
          >
            {LEG_LENGTHS.map((cm) => (
              <option key={cm} value={cm}>
                {legLengthLabel(cm)}
              </option>
            ))}
          </select>
        </div>
      )}
    </>
  )
}

function ExtraRow({
  product,
  line,
  invalid,
  onChange,
  onRemove,
}: {
  product: KitProduct
  line: ExtraLine
  invalid: boolean
  onChange: (line: ExtraLine) => void
  onRemove: () => void
}) {
  const step = (by: number) => {
    onChange({ ...line, quantity: line.quantity + by })
  }
  return (
    <li className="flex flex-wrap items-end gap-3">
      {/* Size and leg length side by side need a phone's full width. */}
      <div
        className={cn(
          'flex min-w-0 flex-1 gap-3',
          product.legLengthAllowed && 'basis-full sm:basis-0',
        )}
      >
        <ChoiceFields
          product={product}
          value={line}
          invalid={invalid}
          label={`extra ${product.name}`}
          onChange={(choice) => {
            onChange({ ...line, ...choice })
          }}
        />
      </div>
      <div role="group" aria-label={`Pieces of ${product.name}`} className="flex items-center">
        <Button
          type="button"
          variant="outline"
          className="size-11 sm:size-10"
          disabled={line.quantity <= 1}
          onClick={() => {
            step(-1)
          }}
        >
          <Minus aria-hidden="true" />
          <span className="sr-only">One Less {product.name}</span>
        </Button>
        <output className="w-9 text-center tabular-nums">{line.quantity}</output>
        <Button
          type="button"
          variant="outline"
          className="size-11 sm:size-10"
          disabled={line.quantity >= MAX_PIECES}
          onClick={() => {
            step(1)
          }}
        >
          <Plus aria-hidden="true" />
          <span className="sr-only">One More {product.name}</span>
        </Button>
      </div>
      <Button type="button" variant="ghost" className="size-11 sm:size-10" onClick={onRemove}>
        <Trash2 aria-hidden="true" />
        <span className="sr-only">Remove Extra {product.name}</span>
      </Button>
    </li>
  )
}

export function KitOrderForm({
  products,
  order,
  saving,
  justSaved,
  error,
  onSave,
}: {
  products: readonly KitProduct[]
  order: KitOrder | null
  saving: boolean
  /** The last save went through: says so beside the button until she changes something. */
  justSaved: boolean
  error?: string
  onSave: (draft: KitDraft) => void
}) {
  const [draft, setDraft] = useState(() => draftFrom(products, order))
  const [dirty, setDirty] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const nextKey = useRef(1)
  const { team, extra } = productsFor(products, order)
  const total = dirty || !order ? draftTotalCents(draft, products) : order.amountDueCents
  const message = problem ?? error

  function change(next: KitDraft) {
    setDraft(next)
    setDirty(true)
    setProblem(null)
  }

  function add(product: KitProduct) {
    const key = `new-${String(nextKey.current++)}`
    const line = { key, productId: product.id, size: onlySize(product), legCm: 0, quantity: 1 }
    change({ ...draft, extra: [...draft.extra, line] })
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const why = draftProblem(draft, products)
    setProblem(why)
    if (!why) onSave(draft)
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Kit order" className="space-y-4">
      <Panel title="Team Kit">
        <p className="text-sm text-muted-foreground">
          Free, one of each. Choose a size for every item.
        </p>
        <ul className="divide-y">
          {team.map((product) => (
            <li
              key={product.id}
              className="grid gap-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-2 sm:items-center"
            >
              <ProductText product={product} />
              <div className="flex gap-3">
                <ChoiceFields
                  product={product}
                  value={draft.team[product.id] ?? { size: '', legCm: 0 }}
                  invalid={problem !== null}
                  label={product.name}
                  onChange={(choice) => {
                    change({ ...draft, team: { ...draft.team, [product.id]: choice } })
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Extra Kit">
        <p className="text-sm text-muted-foreground">
          Optional. You pay for extra kit by bank transfer after orders close.
        </p>
        <ul className="divide-y">
          {extra.map((product) => (
            <li key={product.id} className="space-y-3 py-3 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <ProductText product={product} price />
                {product.active ? (
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={`Add ${product.name}`}
                    className="h-11 sm:h-9"
                    onClick={() => {
                      add(product)
                    }}
                  >
                    <Plus aria-hidden="true" />
                    Add
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">No longer available</span>
                )}
              </div>
              {draft.extra.some((l) => l.productId === product.id) && (
                <ul className="space-y-3">
                  {draft.extra
                    .filter((l) => l.productId === product.id)
                    .map((line) => (
                      <ExtraRow
                        key={line.key}
                        product={product}
                        line={line}
                        invalid={problem !== null}
                        onChange={(next) => {
                          change({
                            ...draft,
                            extra: draft.extra.map((l) => (l.key === line.key ? next : l)),
                          })
                        }}
                        onRemove={() => {
                          change({
                            ...draft,
                            extra: draft.extra.filter((l) => l.key !== line.key),
                          })
                        }}
                      />
                    ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </Panel>

      {/* Stays in reach while she scrolls; on phones above the tabs. */}
      <div className="sticky bottom-20 z-10 space-y-2 rounded-xl border bg-popover p-4 text-popover-foreground shadow-card sm:bottom-4">
        <div className="flex items-center justify-between gap-4">
          <p>
            <span className="text-sm text-muted-foreground">Total</span>{' '}
            <strong className="text-lg tabular-nums">{formatCents(total)}</strong>
          </p>
          <Button type="submit" size="lg" className="h-11" disabled={saving}>
            {saving ? 'Saving…' : 'Save Order'}
          </Button>
        </div>
        <p
          role="status"
          className={cn('text-xs', dirty ? 'text-mandatory' : 'text-muted-foreground')}
        >
          {dirty
            ? 'You have changes that are not saved yet.'
            : justSaved
              ? 'The order is saved.'
              : order
                ? 'This is the saved order.'
                : 'Nothing is saved yet.'}
          {pricesChanged(order, products) &&
            ' Some prices have changed since you saved: saving again uses the new prices.'}
        </p>
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        )}
      </div>
    </form>
  )
}

import { useState, type FormEvent, type ReactNode } from 'react'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { useSaveKitProduct } from '@/data/kit-coach.ts'
import { formatCents, type KitProduct } from '@/data/kit-order.ts'
import { eurosInputValue, productSchema, type ProductDraft } from '@/data/kit-overview.ts'
import { cn } from '@/lib/utils.ts'
import { Panel } from '@/pages/rider/panels.tsx'

// Kit products (TODO 15.2, KB §12): add and edit. A product is never deleted;
// inactive takes it off the list and leaves the orders that have it alone.

const control =
  'h-9 w-full rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 aria-invalid:border-destructive'

export function ProductsPanel({ products }: { products: readonly KitProduct[] }) {
  const [editing, setEditing] = useState<string | null>(null)
  const last = Math.max(0, ...products.map((p) => p.sortOrder))
  const close = () => {
    setEditing(null)
  }
  return (
    <Panel title="Products">
      <p className="text-sm text-muted-foreground">
        The price is exactly what the rider pays per piece. Saved orders keep their price until they
        are saved again.
      </p>
      <ul className="divide-y">
        {products.map((product) => (
          <li key={product.id} className="py-3">
            {editing === product.id ? (
              <ProductForm product={product} sortOrder={product.sortOrder} onClose={close} />
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 text-sm">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {product.name}
                    <span className="tabular-nums">{formatCents(product.priceCents)}</span>
                    {product.teamKit && <Badge variant="outline">Team Kit</Badge>}
                    {!product.active && <Badge variant="secondary">Inactive</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {product.sizes.join(', ')} ·{' '}
                    {product.minPieces === null
                      ? 'No minimum set'
                      : `Minimum ${String(product.minPieces)}`}
                    {product.legLengthAllowed && ' · Leg length'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={`Edit ${product.name}`}
                  onClick={() => {
                    setEditing(product.id)
                  }}
                >
                  Edit
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {editing === 'new' ? (
        <ProductForm product={null} sortOrder={last + 1} onClose={close} />
      ) : (
        <Button
          variant="outline"
          onClick={() => {
            setEditing('new')
          }}
        >
          Add Product
        </Button>
      )}
    </Panel>
  )
}

function ProductForm({
  product,
  sortOrder,
  onClose,
}: {
  product: KitProduct | null
  sortOrder: number
  onClose: () => void
}) {
  const save = useSaveKitProduct()
  const [errors, setErrors] = useState<Partial<Record<keyof ProductDraft, string>>>({})
  const [draft, setDraft] = useState<ProductDraft>({
    name: product?.name ?? '',
    description: product?.description ?? '',
    sizes: product?.sizes.join(', ') ?? '',
    priceCents: product ? eurosInputValue(product.priceCents) : '',
    minPieces: product?.minPieces ? String(product.minPieces) : '',
    url: product?.url ?? '',
    sortOrder: String(sortOrder),
    legLengthAllowed: product?.legLengthAllowed ?? false,
    teamKit: product?.teamKit ?? false,
    active: product?.active ?? true,
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = productSchema.safeParse(draft)
    if (!parsed.success) {
      const next: typeof errors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof ProductDraft | undefined
        if (key && !next[key]) next[key] = issue.message
      }
      setErrors(next)
      return
    }
    setErrors({})
    save.mutate({ id: product?.id ?? null, input: parsed.data }, { onSuccess: onClose })
  }

  type TextKey = Exclude<keyof ProductDraft, 'legLengthAllowed' | 'teamKit' | 'active'>
  const text = (key: TextKey, label: string, className?: string): ReactNode => (
    <div className={cn('space-y-1', className)}>
      <label htmlFor={`product-${key}`} className="text-xs text-muted-foreground">
        {label}
      </label>
      <input
        id={`product-${key}`}
        value={draft[key]}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `product-${key}-error` : undefined}
        onChange={(e) => {
          setDraft({ ...draft, [key]: e.target.value })
        }}
        className={control}
      />
      {errors[key] && (
        <p id={`product-${key}-error`} className="text-xs text-destructive">
          {errors[key]}
        </p>
      )}
    </div>
  )
  const flag = (key: 'legLengthAllowed' | 'teamKit' | 'active', label: string): ReactNode => (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={draft[key]}
        onChange={(e) => {
          setDraft({ ...draft, [key]: e.target.checked })
        }}
      />
      {label}
    </label>
  )

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={product ? `Edit ${product.name}` : 'New product'}
      className="space-y-3"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {text('name', 'Name')}
        {text('priceCents', 'Price per Piece (€)')}
        {text('sizes', 'Sizes, Separated by Commas', 'sm:col-span-2')}
        {text('description', 'Short Description', 'sm:col-span-2')}
        {text('url', 'Product Link', 'sm:col-span-2')}
        {text('minPieces', 'Minimum Pieces')}
        {text('sortOrder', 'Position in the List')}
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {flag('teamKit', 'Team kit item')}
        {flag('legLengthAllowed', 'Leg length can be chosen')}
        {flag('active', 'Active')}
      </div>
      {save.error && (
        <p role="alert" className="text-sm text-destructive">
          {save.error.message}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save Product'}
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

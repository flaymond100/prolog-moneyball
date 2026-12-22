import { formatCents, legLengthLabel, type KitLine, type KitProduct } from '@/data/kit-order.ts'
import { cn } from '@/lib/utils.ts'

// A saved kit order, read only (TODO 15.1, KB §12): team kit first, then the
// extra kit with the prices it was saved at.

export function KitOrderLines({
  lines,
  products,
}: {
  lines: readonly KitLine[]
  products: readonly KitProduct[]
}) {
  const position = new Map(products.map((p, i) => [p.id, i]))
  const sorted = [...lines].sort(
    (a, b) =>
      Number(b.teamKit) - Number(a.teamKit) ||
      (position.get(a.productId) ?? 0) - (position.get(b.productId) ?? 0),
  )
  return (
    <ul className="divide-y text-sm">
      {sorted.map((line) => {
        const product = products.find((p) => p.id === line.productId)
        return (
          <li
            key={[line.productId, line.teamKit, line.size, line.legCm].join('|')}
            className={cn(
              'flex items-baseline justify-between gap-4 py-2',
              line.cancelled && 'text-muted-foreground',
            )}
          >
            <span>
              {line.quantity} × {product?.name ?? 'Product'}
              <span className="text-muted-foreground">
                {' '}
                · {line.size}
                {product?.legLengthAllowed && ` · ${legLengthLabel(line.legCm)}`}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">
              {line.cancelled
                ? 'Cancelled: not enough orders'
                : line.teamKit
                  ? 'Team kit'
                  : formatCents(line.quantity * line.unitPriceCents)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

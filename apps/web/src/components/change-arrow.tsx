import { changeArrow } from '@prolog/metrics'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useChangeArrowMin } from '@/data/queries.ts'
import { formatNumber } from '@/lib/format.ts'
import { cn } from '@/lib/utils.ts'

interface ChangeArrowProps {
  /** Change in the rounded rating over 28 days (KB §6); null when there is nothing to compare. */
  change: number | null
  /** The exact change, shown in the tooltip; defaults to `change`. */
  exact?: number | null
  className?: string
}

/**
 * The 28-day arrow: shown only when the rounded rating moved by at least
 * ratings.change_arrow_min points (KB §6), since one point is close to the
 * effort-to-effort variation. The exact change stays in the tooltip.
 */
export function ChangeArrow({ change, exact, className }: ChangeArrowProps) {
  const minPoints = useChangeArrowMin()
  if (change === null) return <span className={cn('inline-block w-3.5', className)} />
  const precise = exact ?? change
  const title = `28-day change: ${formatNumber(precise, 1, true)}`
  const direction = minPoints === undefined ? null : changeArrow(change, minPoints)
  if (direction === null) {
    return (
      <span
        className={cn('inline-block w-3.5', className)}
        title={title}
        aria-label={`No meaningful change in 28 days (${formatNumber(precise, 1, true)})`}
      />
    )
  }
  const up = direction === 'up'
  const Icon = up ? ArrowUp : ArrowDown
  return (
    <Icon
      role="img"
      aria-label={`${up ? 'Up' : 'Down'} ${Math.abs(change)} in 28 days`}
      className={cn(
        'inline-block size-3.5',
        up ? 'text-rating-band-3' : 'text-rating-band-1',
        className,
      )}
    >
      <title>{title}</title>
    </Icon>
  )
}

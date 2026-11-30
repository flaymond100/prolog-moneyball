import { cva } from 'class-variance-authority'
import { ratingBand } from '@/lib/rating.ts'
import { cn } from '@/lib/utils.ts'

const ratingChipVariants = cva(
  'inline-flex h-6 min-w-7 items-center justify-center rounded-sm px-1 text-sm font-semibold tabular-nums text-rating-foreground',
  {
    variants: {
      band: {
        1: 'bg-rating-band-1',
        2: 'bg-rating-band-2',
        3: 'bg-rating-band-3',
        4: 'bg-rating-band-4',
      },
    },
  },
)

// KB §6: low-confidence attributes render hatched.
const HATCH = 'repeating-linear-gradient(135deg, transparent 0 3px, rgb(0 0 0 / 0.3) 3px 5px)'

interface RatingChipProps {
  /** Null until the rating is calculated: renders a neutral placeholder. */
  rating: number | null
  /** Number of decimals to show; attribute ratings are integers, CA shows one decimal. */
  decimals?: number
  lowConfidence?: boolean
  /** Rated on the fitted power–duration curve (KB §6): shows a Modelled badge. */
  modelled?: boolean
  className?: string
}

export const MODELLED_TOOLTIP =
  'No maximal effort at this duration in 84 days; rated on the fitted curve.'

export function RatingChip({
  rating,
  decimals = 0,
  lowConfidence = false,
  modelled = false,
  className,
}: RatingChipProps) {
  if (rating === null) {
    return (
      <span
        data-slot="rating-chip"
        title="Not rated yet"
        className={cn(
          'inline-flex h-6 min-w-7 items-center justify-center rounded-sm border border-dashed px-1 text-sm text-muted-foreground',
          className,
        )}
      >
        –<span className="sr-only"> (not rated yet)</span>
      </span>
    )
  }
  const chip = (
    <span
      data-slot="rating-chip"
      data-confidence={lowConfidence ? 'low' : undefined}
      title={lowConfidence ? 'Low confidence: fewer than 3 days near the best' : undefined}
      style={lowConfidence ? { backgroundImage: HATCH } : undefined}
      className={cn(ratingChipVariants({ band: ratingBand(rating) }), className)}
    >
      {rating.toFixed(decimals)}
      {lowConfidence && <span className="sr-only"> (low confidence)</span>}
    </span>
  )
  if (!modelled) return chip
  return (
    <span className="inline-flex items-center gap-1">
      {chip}
      <span
        title={MODELLED_TOOLTIP}
        className="rounded-sm border px-1 text-[0.625rem] leading-4 font-medium text-muted-foreground"
      >
        Modelled
        <span className="sr-only">: {MODELLED_TOOLTIP}</span>
      </span>
    </span>
  )
}

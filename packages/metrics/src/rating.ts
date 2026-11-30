// Attribute ratings on the 1–20 scale (KB §6). The benchmark comes from
// `benchmark_points`; these functions only apply it.

export const RATING_MIN = 1
export const RATING_MAX = 20
/** The female-pro mean rates 15 and each SD is worth 2.5 points (KB §6). */
const RATING_AT_MEAN = 15
const RATING_PER_SD = 2.5

interface Anchor {
  value: number
  rating: number
}

function clampRating(rating: number): number {
  return Math.min(RATING_MAX, Math.max(RATING_MIN, rating))
}

/** Rating for a benchmark with mean and SD: clamp(15 + 2.5 · (x − μ) / σ, 1, 20). */
export function ratingFromZ(x: number, mean: number, sd: number): number {
  if (!(sd > 0)) throw new RangeError(`Benchmark SD must be positive, got ${sd}`)
  return clampRating(RATING_AT_MEAN + (RATING_PER_SD * (x - mean)) / sd)
}

/**
 * Rating for a benchmark with anchor points: piecewise-linear between anchors,
 * extrapolated with the nearest segment's slope, clamped to 1–20.
 * `values` must be strictly increasing, as `benchmark_points` enforces.
 */
export function ratingFromAnchors(
  x: number,
  values: readonly number[],
  ratings: readonly number[],
): number {
  const malformed = new RangeError('Anchors need at least two values with one rating each')
  // The segment that contains x, or the first or last one when x lies outside.
  let previous: Anchor | undefined
  let segment: readonly [Anchor, Anchor] | undefined
  for (const [i, value] of values.entries()) {
    const rating = ratings[i]
    if (rating === undefined) throw malformed
    const anchor = { value, rating }
    if (previous) {
      if (!(value > previous.value)) {
        throw new RangeError('Anchor values must be strictly increasing')
      }
      // Move on to this segment while x lies beyond the one before.
      if (!segment || x > previous.value) segment = [previous, anchor]
    }
    previous = anchor
  }
  if (!segment || ratings.length !== values.length) throw malformed
  const [lo, hi] = segment
  return clampRating(lo.rating + ((x - lo.value) * (hi.rating - lo.rating)) / (hi.value - lo.value))
}

/** One `benchmark_points` row: a z-score benchmark or anchor points. */
export type Benchmark =
  | { method: 'z_score'; mean: number; sd: number }
  | { method: 'anchors'; anchorValues: readonly number[]; anchorRatings: readonly number[] }

/** Rating of `x` against one benchmark, by its method. */
export function ratingFromBenchmark(x: number, benchmark: Benchmark): number {
  return benchmark.method === 'z_score'
    ? ratingFromZ(x, benchmark.mean, benchmark.sd)
    : ratingFromAnchors(x, benchmark.anchorValues, benchmark.anchorRatings)
}

/**
 * Each value's place in the squad as a fraction: (rank − 1) ÷ (riders − 1),
 * ties sharing their average rank, so the weakest is 0 and the strongest 1.
 * Null for a missing value, and for everyone when fewer than two riders have one.
 */
function squadFractions(values: readonly (number | null)[]): (number | null)[] {
  const present = values.filter((v): v is number => v !== null)
  const n = present.length
  if (n < 2) return values.map(() => null)
  return values.map((v) => {
    if (v === null) return null
    const below = present.filter((x) => x < v).length
    const tied = present.filter((x) => x === v).length
    const rank = below + (tied + 1) / 2
    return (rank - 1) / (n - 1)
  })
}

/**
 * Squad percentiles 0–100 (KB §6–7): (rank − 1) ÷ (riders − 1) with ties
 * sharing their average rank (agreed with Kosta, 10 November 2026). Null for a
 * missing value, and for everyone when fewer than two riders have one.
 */
export function squadPercentiles(values: readonly (number | null)[]): (number | null)[] {
  return squadFractions(values).map((p) => (p === null ? null : 100 * p))
}

/**
 * Squad-relative ratings (KB §6): the squad percentile mapped linearly to
 * 1–20, so the weakest rates 1 and the strongest 20. Null where there is no
 * percentile.
 */
export function squadRatings(values: readonly (number | null)[]): (number | null)[] {
  return squadFractions(values).map((p) =>
    p === null ? null : RATING_MIN + (RATING_MAX - RATING_MIN) * p,
  )
}

/**
 * The 28-day arrow (KB §6, metrics v2): up or down only when the change in the
 * rounded rating is at least `minPoints`; one point on the 20-min scale is about
 * 4% of power, close to effort-to-effort variation. Null for no arrow.
 */
export function changeArrow(roundedChange: number | null, minPoints: number): 'up' | 'down' | null {
  if (roundedChange === null || Math.abs(roundedChange) < minPoints) return null
  return roundedChange > 0 ? 'up' : 'down'
}

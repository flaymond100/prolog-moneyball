// Omni-domain power–duration model (OmPD; Puchowicz, Baker & Clarke 2020) and
// the untested-duration check of KB §6 (metrics v2). The fit is an expectile
// regression: points above the curve weigh τ, points below 1 − τ, so the curve
// follows the rider's best efforts rather than her average ones. Everything is
// deterministic: fixed start values and a plain Nelder–Mead search.

import { envelopeLine } from './cp-model.ts'

export interface OmpdParams {
  cp: number
  wPrime: number
  pmax: number
  /** Decline per ln-unit of time beyond TCPmax, in W; 0 when not fitted. */
  a: number
}

export interface OmpdFit extends OmpdParams {
  tcpMaxS: number
  /** False when no point was longer than TCPmax: A is then 0 and those durations are never flagged. */
  aFitted: boolean
  /** Final weighted loss. */
  loss: number
}

export interface CurvePoint {
  durationS: number
  watts: number
}

/** Fewer points than this give no fit. */
export const MIN_CURVE_POINTS = 5
const REWEIGHTS = 6
const INITIAL_STEP = 0.1
const MAX_ITERATIONS = 2000
const SPREAD_TOLERANCE = 1e-10
/** Start values when the envelope line cannot give CP and W′. */
const FALLBACK_CP_SHARE = 0.9
const FALLBACK_W_PRIME_J = 15000
const PMAX_START_FACTOR = 1.1
/** CP and W′ start from the envelope line over 2–20 min. */
const CP_START_MIN_S = 120
const CP_START_MAX_S = 1200

/** OmPD power at a duration (Puchowicz et al. 2020). */
export function ompdPower(t: number, params: OmpdParams, tcpMaxS: number): number {
  const { cp, wPrime, pmax, a } = params
  const power = (wPrime / t) * (1 - Math.exp((-t * (pmax - cp)) / wPrime)) + cp
  return t > tcpMaxS ? power - a * Math.log(t / tcpMaxS) : power
}

/** The search space: ln CP, ln W′, ln(Pmax − CP) and ln(1 + A). */
interface Vertex {
  c: number
  w: number
  g: number
  a: number
}
type Dim = keyof Vertex
interface Scored {
  x: Vertex
  fx: number
}

/** p + s · (q − p), field by field. */
function toward(p: Vertex, q: Vertex, s: number): Vertex {
  return {
    c: p.c + s * (q.c - p.c),
    w: p.w + s * (q.w - p.w),
    g: p.g + s * (q.g - p.g),
    a: p.a + s * (q.a - p.a),
  }
}

/** Nelder–Mead over the given dimensions from x0, with a fixed initial step per dimension. */
function nelderMead(f: (x: Vertex) => number, x0: Vertex, dims: readonly Dim[]): Scored {
  const score = (x: Vertex): Scored => ({ x, fx: f(x) })
  let simplex: Scored[] = [x0, ...dims.map((d) => ({ ...x0, [d]: x0[d] + INITIAL_STEP }))].map(
    score,
  )
  const lowest = (a: Scored, b: Scored) => (b.fx < a.fx ? b : a)
  const highest = (a: Scored, b: Scored) => (b.fx > a.fx ? b : a)
  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    const best = simplex.reduce(lowest)
    const worst = simplex.reduce(highest)
    if (worst.fx - best.fx <= SPREAD_TOLERANCE * Math.abs(best.fx)) break
    const others = simplex.filter((p) => p !== worst)
    const second = others.reduce(highest)
    const sum = others.reduce(
      (acc, p) => ({ c: acc.c + p.x.c, w: acc.w + p.x.w, g: acc.g + p.x.g, a: acc.a + p.x.a }),
      { c: 0, w: 0, g: 0, a: 0 },
    )
    const centroid = toward({ c: 0, w: 0, g: 0, a: 0 }, sum, 1 / others.length)
    const reflected = score(toward(centroid, worst.x, -1))
    let next: Scored | null
    if (reflected.fx < best.fx) {
      const expanded = score(toward(centroid, worst.x, -2))
      next = expanded.fx < reflected.fx ? expanded : reflected
    } else if (reflected.fx < second.fx) {
      next = reflected
    } else {
      const outside = reflected.fx < worst.fx
      const contracted = score(toward(centroid, worst.x, outside ? -0.5 : 0.5))
      next = contracted.fx < Math.min(reflected.fx, worst.fx) ? contracted : null
    }
    simplex =
      next === null
        ? simplex.map((p) => (p === best ? p : score(toward(best.x, p.x, 0.5))))
        : simplex.map((p) => (p === worst ? next : p))
  }
  return simplex.reduce(lowest)
}

/**
 * Expectile fit of OmPD to the bests at each duration: loss Σ wᵢ ((Pᵢ − P̂ᵢ)/Pᵢ)²
 * with wᵢ = τ above the curve and 1 − τ below, starting at 0.5 and reweighted six
 * times. Searched over (ln CP, ln W′, ln(Pmax − CP), ln(1 + A)); A is fitted only
 * when a point is longer than TCPmax. Null with fewer than 5 points.
 */
export function fitOmpd(
  points: readonly CurvePoint[],
  options: { tau: number; tcpMaxS: number },
): OmpdFit | null {
  const usable = points.filter((p) => p.durationS > 0 && p.watts > 0)
  if (usable.length < MIN_CURVE_POINTS) return null
  const { tau, tcpMaxS } = options
  const shortest = usable.reduce((a, b) => (b.durationS < a.durationS ? b : a))
  const aFitted = usable.some((p) => p.durationS > tcpMaxS)

  const line = envelopeLine(
    usable
      .filter((p) => p.durationS >= CP_START_MIN_S && p.durationS <= CP_START_MAX_S)
      .map((p) => ({ ...p, activityId: '' })),
  )
  const longestUpTo20 = usable
    .filter((p) => p.durationS <= CP_START_MAX_S)
    .reduce((a, b) => (b.durationS > a.durationS ? b : a), shortest)
  const pmax = PMAX_START_FACTOR * shortest.watts
  let cp = line ? line.cp : FALLBACK_CP_SHARE * longestUpTo20.watts
  const wPrime = line ? line.wPrime : FALLBACK_W_PRIME_J
  // Pmax must start above CP for ln(Pmax − CP).
  if (!(pmax > cp)) cp = shortest.watts / 2

  const params = (x: Vertex): OmpdParams => ({
    cp: Math.exp(x.c),
    wPrime: Math.exp(x.w),
    pmax: Math.exp(x.c) + Math.exp(x.g),
    a: Math.exp(x.a) - 1,
  })
  const dims: Dim[] = aFitted ? ['c', 'w', 'g', 'a'] : ['c', 'w', 'g']
  let weighted = usable.map((p) => ({ ...p, weight: 0.5 }))
  const loss = (x: Vertex): number => {
    const p = params(x)
    return weighted.reduce((sum, point) => {
      const r = (point.watts - ompdPower(point.durationS, p, tcpMaxS)) / point.watts
      return sum + point.weight * r * r
    }, 0)
  }

  let result = nelderMead(
    loss,
    { c: Math.log(cp), w: Math.log(wPrime), g: Math.log(pmax - cp), a: 0 },
    dims,
  )
  for (let round = 0; round < REWEIGHTS; round++) {
    const p = params(result.x)
    weighted = weighted.map((point) => ({
      ...point,
      weight: point.watts > ompdPower(point.durationS, p, tcpMaxS) ? tau : 1 - tau,
    }))
    result = nelderMead(loss, result.x, dims)
  }
  return { ...params(result.x), tcpMaxS, aFitted, loss: result.fx }
}

/**
 * Rated durations whose best is below `ratio` of the fitted curve: no maximal
 * effort there in the window. Beyond TCPmax only when A was fitted.
 */
export function untestedDurations(
  best: readonly CurvePoint[],
  fit: OmpdFit,
  ratio: number,
): number[] {
  return best
    .filter(
      (p) =>
        (fit.aFitted || p.durationS <= fit.tcpMaxS) &&
        p.watts < ratio * ompdPower(p.durationS, fit, fit.tcpMaxS),
    )
    .map((p) => p.durationS)
}

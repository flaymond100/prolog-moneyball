// Pure formulas live here (knowledge base §6–§9). No IO, no DB rows — plain values and arrays only.
// Relative imports use the `.ts` extension so the same source runs under Deno in Edge Functions.
export { ageInYears, exactAgeYears, trainingAgeYears } from './age.ts'
export { capacityValue, type AgedEffort, type CapacityPriors } from './capacity.ts'
export { caOnFmScale, caStars, currentAbility, type CaRating, type CaWeight } from './ca.ts'
export {
  FTP_DURATION_S,
  cpPlausibility,
  envelopeLine,
  estimateCp60,
  ftpFromModel,
  modelledPower,
  type Cp60Confidence,
  type Cp60Effort,
  type Cp60Estimate,
  type Cp60Input,
  type Cp60Priors,
  type Cp60Status,
  type CpPlausibilityBounds,
  type CpPlausibilityIssue,
  type EnvelopeFit,
  type WorkPoint,
} from './cp-model.ts'
export {
  MIN_CURVE_POINTS,
  fitOmpd,
  ompdPower,
  untestedDurations,
  type CurvePoint,
  type OmpdFit,
  type OmpdParams,
} from './curve-model.ts'
export { bestPowerAfterWork, retainedPct, type PostWorkBest } from './durability.ts'
export {
  HRV_BASELINE_DAYS,
  HRV_WINDOW_DAYS,
  lnRmssdStats,
  type HrvReading,
  type LnRmssdStats,
} from './hrv.ts'
export { flatEquivalentWkg } from './flat.ts'
export { isMeaningfulChange } from './lab.ts'
export {
  annualChange,
  paSeed,
  potentialAbility,
  type PaAttribute,
  type PaInput,
  type PaPriors,
  type PaResult,
} from './pa.ts'
export { criticalPower, ftpFrom20Min, type CriticalPowerFit, type Effort } from './power-test.ts'
export { ATL_DAYS, CTL_DAYS, projectLoad, type LoadDay, type LoadState } from './load.ts'
export {
  RATING_MAX,
  RATING_MIN,
  changeArrow,
  ratingFromAnchors,
  ratingFromBenchmark,
  ratingFromZ,
  squadPercentiles,
  squadRatings,
  type Benchmark,
} from './rating.ts'
export {
  RIDER_TYPES,
  SHAPE_LENGTH,
  primaryRiderType,
  riderTypeProbs,
  shapeVector,
  type RiderType,
  type RiderTypeInput,
  type RiderTypePriors,
} from './rider-type.ts'
export { best, mean, mostLikely } from './summary.ts'
export {
  WELLNESS_SCALES,
  normaliseWellness,
  normaliseWellnessValue,
  type WellnessField,
} from './wellness.ts'

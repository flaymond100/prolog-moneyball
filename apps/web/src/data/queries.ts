import { squadRatings, type CpPlausibilityBounds } from '@prolog/metrics'
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DEMO, demoSyncHealth, loadDemo } from '@/data/demo.ts'
import { MOCK_RIDERS } from '@/data/mock/riders.ts'
import { MOCK_SYNC_HEALTH } from '@/data/mock/sync-health.ts'
import { fetchRealSquad } from '@/data/real-riders.ts'
import { useRatingMode, type RatingMode } from '@/data/rating-mode-store.ts'
import {
  MOCK_CHANGE_ARROW_MIN,
  MOCK_CP_PLAUSIBILITY,
  MOCK_FTP_FACTOR_20MIN,
} from '@/data/mock/priors.ts'
import type {
  Anthropometric,
  AttributeId,
  LabTest,
  PowerTest,
  Rider,
  SyncHealth,
  SyncOutcome,
} from '@/data/types.ts'
import { supabase } from '@/lib/supabase.ts'

// The one place views get rider data from (TODO 4.3). With Supabase settings
// the views read and write the live database; without them (a dev build or a
// unit test) they use the mock riders, kept in memory for the session.

let mockRiders: Rider[] = structuredClone(MOCK_RIDERS)
let mockAnthropometrics: Anthropometric[] = []
// The demo build swaps the mock riders for the snapshot's on first use.
let demoLoaded = !DEMO

async function sessionRiders(): Promise<Rider[]> {
  if (!demoLoaded) {
    mockRiders = structuredClone((await loadDemo()).riders)
    demoLoaded = true
  }
  return mockRiders
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Postgres errors in words a coach can act on; check messages are already readable. */
function writeError(error: { code?: string; message: string }, duplicate: string): Error {
  if (error.code === '23505') return new Error(duplicate)
  if (error.code === '42501') return new Error('Only the coach can enter or change this.')
  return new Error(error.message)
}

const ATTRIBUTE_IDS: AttributeId[] = [
  'p5s',
  'p30s',
  'p1m',
  'p5m',
  'p20m',
  'p60m',
  'durability',
  'vo2max',
]

/** Mock riders rated within the squad (KB §6); the live build reads the stored squad ratings. */
function withSquadRatings(riders: Rider[]): Rider[] {
  const squad = riders.map((r) => r.cohort === 'squad')
  const byAttribute = new Map(
    ATTRIBUTE_IDS.map((id) => [
      id,
      squadRatings(riders.map((r, i) => (squad[i] ? r.attributes[id].value : null))),
    ]),
  )
  return riders.map((r, i) => ({
    ...r,
    attributes: Object.fromEntries(
      ATTRIBUTE_IDS.map((id) => [
        id,
        { ...r.attributes[id], rating: byAttribute.get(id)?.[i] ?? null, change28d: null },
      ]),
    ) as Rider['attributes'],
  }))
}

async function fetchSquad(mode: RatingMode): Promise<Rider[]> {
  if (supabase) return fetchRealSquad(supabase, today(), mode)
  const riders = await sessionRiders()
  return mode === 'squad' ? withSquadRatings(riders) : riders
}

async function fetchRider(id: string, mode: RatingMode): Promise<Rider | null> {
  return (await fetchSquad(mode)).find((r) => r.id === id) ?? null
}

async function fetchAnthropometrics(): Promise<Anthropometric[]> {
  if (!supabase) return mockAnthropometrics
  // Coach and medical only (KB §11); other roles get no rows.
  const { data, error } = await supabase
    .from('anthropometrics')
    .select('athlete_id, date, height_cm, weight_kg, body_fat_pct, notes')
    .order('date', { ascending: false })
  if (error) throw new Error(error.message)
  return data.map((a) => ({
    athleteId: a.athlete_id,
    date: a.date,
    heightCm: a.height_cm,
    weightKg: a.weight_kg,
    bodyFatPct: a.body_fat_pct,
    notes: a.notes,
  }))
}

export function squadQuery(mode: RatingMode) {
  return queryOptions({ queryKey: ['squad', mode], queryFn: () => fetchSquad(mode) })
}

export function riderQuery(id: string, mode: RatingMode) {
  return queryOptions({ queryKey: ['rider', id, mode], queryFn: () => fetchRider(id, mode) })
}

export const anthropometricsQuery = queryOptions({
  queryKey: ['anthropometrics'],
  queryFn: fetchAnthropometrics,
})

export function useSquad() {
  return useQuery(squadQuery(useRatingMode()))
}

export function useRider(id: string) {
  return useQuery(riderQuery(id, useRatingMode()))
}

export function useAnthropometrics() {
  return useQuery(anthropometricsQuery)
}

/** v_sync_last_run and v_sync_health (TODO 3.7). */
async function fetchSyncHealth(): Promise<SyncHealth> {
  if (!supabase) return DEMO ? demoSyncHealth(await sessionRiders()) : MOCK_SYNC_HEALTH
  const [last, riders] = await Promise.all([
    supabase
      .from('v_sync_last_run')
      .select('id, outcome, started_at, finished_at, api_calls, error_count, errors'),
    supabase.from('v_sync_health').select('athlete_id, name, last_success_at, stale').order('name'),
  ])
  if (last.error) throw new Error(last.error.message)
  if (riders.error) throw new Error(riders.error.message)
  const run = last.data[0]
  const errors = (Array.isArray(run?.errors) ? run.errors : []) as {
    athlete_id: string | null
    step: string
    message: string
  }[]
  return {
    lastRun:
      run?.id != null && run.started_at
        ? {
            id: run.id,
            outcome: run.outcome as SyncOutcome,
            startedAt: run.started_at,
            finishedAt: run.finished_at,
            apiCalls: run.api_calls,
            errorCount: run.error_count ?? 0,
            errors: errors.map((e) => ({
              athleteId: e.athlete_id,
              step: e.step,
              message: e.message,
            })),
          }
        : null,
    riders: riders.data.map((r) => ({
      athleteId: r.athlete_id,
      name: r.name,
      lastSuccessAt: r.last_success_at,
      stale: r.stale ?? true,
    })),
  }
}

export const syncHealthQuery = queryOptions({ queryKey: ['sync-health'], queryFn: fetchSyncHealth })

export function useSyncHealth() {
  return useQuery(syncHealthQuery)
}

const DUPLICATE_LAB_TEST = 'This rider already has a test with this date and method.'
const DUPLICATE_MEASUREMENT = 'This rider already has measurements on this date.'
const DUPLICATE_POWER_TEST = 'This rider already has a test of this kind on this date.'

async function insertPowerTest({ athleteId, test }: { athleteId: string; test: PowerTest }) {
  if (supabase) {
    const { error } = await supabase.from('power_tests').insert({
      athlete_id: athleteId,
      test_date: test.date,
      method: test.method,
      durations_s: test.efforts.map((e) => e.durationS),
      watts: test.efforts.map((e) => e.watts),
      notes: test.notes,
    })
    if (error) throw writeError(error, DUPLICATE_POWER_TEST)
    return
  }
  // Mock: mirrors the unique constraint power_tests_one_per_athlete_date_method.
  const rider = mockRiders.find((r) => r.id === athleteId)
  if (!rider) throw new Error('Unknown rider.')
  if (rider.powerTests.some((t) => t.date === test.date && t.method === test.method)) {
    throw new Error(DUPLICATE_POWER_TEST)
  }
  const powerTests = [...rider.powerTests, test].sort((a, b) => a.date.localeCompare(b.date))
  mockRiders = mockRiders.map((r) => (r.id === athleteId ? { ...r, powerTests } : r))
}

/** The 20-min FTP factor from model_priors (KB §10). */
async function fetchFtpFactor(): Promise<number> {
  if (!supabase) return MOCK_FTP_FACTOR_20MIN
  const { data, error } = await supabase
    .from('model_priors')
    .select('value')
    .eq('key', 'ftp.factor_20min')
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (typeof data?.value !== 'number') throw new Error('model_priors ftp.factor_20min is missing')
  return data.value
}

export const ftpFactorQuery = queryOptions({
  queryKey: ['ftp-factor'],
  queryFn: fetchFtpFactor,
  staleTime: Infinity,
})

export function useFtpFactor() {
  return useQuery(ftpFactorQuery).data
}

const CP_PLAUSIBILITY_KEYS = {
  cpWkgMin: 'cp60.cp_wkg_min',
  cpWkgMax: 'cp60.cp_wkg_max',
  wPrimeJkgMin: 'cp60.wprime_jkg_min',
  wPrimeJkgMax: 'cp60.wprime_jkg_max',
} as const satisfies Record<keyof CpPlausibilityBounds, string>

/** The CP and W′ plausibility bounds per kg from model_priors (KB §10). */
async function fetchCpPlausibility(): Promise<CpPlausibilityBounds> {
  if (!supabase) return MOCK_CP_PLAUSIBILITY
  const { data, error } = await supabase
    .from('model_priors')
    .select('key, value')
    .in('key', Object.values(CP_PLAUSIBILITY_KEYS))
  if (error) throw new Error(error.message)
  const value = (key: string): number => {
    const v = data.find((row) => row.key === key)?.value
    if (typeof v !== 'number') throw new Error(`model_priors ${key} is missing`)
    return v
  }
  return {
    cpWkgMin: value(CP_PLAUSIBILITY_KEYS.cpWkgMin),
    cpWkgMax: value(CP_PLAUSIBILITY_KEYS.cpWkgMax),
    wPrimeJkgMin: value(CP_PLAUSIBILITY_KEYS.wPrimeJkgMin),
    wPrimeJkgMax: value(CP_PLAUSIBILITY_KEYS.wPrimeJkgMax),
  }
}

export const cpPlausibilityQuery = queryOptions({
  queryKey: ['cp-plausibility'],
  queryFn: fetchCpPlausibility,
  staleTime: Infinity,
})

export function useCpPlausibility() {
  return useQuery(cpPlausibilityQuery).data
}

/** The rounded 28-day change an arrow needs, from model_priors (KB §6). */
async function fetchChangeArrowMin(): Promise<number> {
  if (!supabase) return MOCK_CHANGE_ARROW_MIN
  const { data, error } = await supabase
    .from('model_priors')
    .select('value')
    .eq('key', 'ratings.change_arrow_min')
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (typeof data?.value !== 'number') {
    throw new Error('model_priors ratings.change_arrow_min is missing')
  }
  return data.value
}

export const changeArrowMinQuery = queryOptions({
  queryKey: ['change-arrow-min'],
  queryFn: fetchChangeArrowMin,
  staleTime: Infinity,
})

/** Undefined until loaded: no arrows until the threshold is known. */
export function useChangeArrowMin() {
  return useQuery(changeArrowMinQuery).data
}

export function useAddPowerTest() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: insertPowerTest,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['squad'] })
      await client.invalidateQueries({ queryKey: ['rider'] })
    },
  })
}

async function insertLabTest({ athleteId, test }: { athleteId: string; test: LabTest }) {
  if (supabase) {
    // No `.select()`: weight and body fat are not readable by client roles (TODO 2.10).
    const { error } = await supabase.from('lab_tests').insert({
      athlete_id: athleteId,
      test_date: test.date,
      method: test.method,
      vo2max_ml_kg_min: test.vo2maxMlKgMin,
      vo2max_l_min: test.vo2maxLMin ?? null,
      vlamax_mmol_l_s: test.vlamaxMmolLS,
      fatmax_w: test.fatmaxW,
      fatmax_g_h: test.fatmaxGH ?? null,
      carbmax_g_h: test.carbmaxGH,
      at_w: test.atW,
      weight_kg: test.weightKg ?? null,
      height_cm: test.heightCm ?? null,
      body_fat_pct: test.bodyFatPct ?? null,
      lactate_measured: test.lactateMeasured ?? null,
      lt1_w: test.lt1W ?? null,
      lt1_hr: test.lt1Hr ?? null,
      lt2_w: test.lt2W ?? null,
      lt2_hr: test.lt2Hr ?? null,
      map_w: test.mapW ?? null,
      hr_max: test.hrMax ?? null,
      tester: test.tester ?? null,
      notes: test.notes ?? null,
    })
    if (error) throw writeError(error, DUPLICATE_LAB_TEST)
    return
  }
  // Mock: mirrors the unique constraint lab_tests_one_per_athlete_date_method.
  const rider = mockRiders.find((r) => r.id === athleteId)
  if (!rider) throw new Error('Unknown rider.')
  if (rider.labTests.some((t) => t.date === test.date && t.method === test.method)) {
    throw new Error(DUPLICATE_LAB_TEST)
  }
  const labTests = [...rider.labTests, test].sort((a, b) => a.date.localeCompare(b.date))
  mockRiders = mockRiders.map((r) => (r.id === athleteId ? { ...r, labTests } : r))
}

async function insertAnthropometric(entry: Anthropometric) {
  if (supabase) {
    const { error } = await supabase.from('anthropometrics').insert({
      athlete_id: entry.athleteId,
      date: entry.date,
      height_cm: entry.heightCm,
      weight_kg: entry.weightKg,
      body_fat_pct: entry.bodyFatPct,
      notes: entry.notes,
    })
    if (error) throw writeError(error, DUPLICATE_MEASUREMENT)
    return
  }
  // Mock: mirrors the primary key (athlete_id, date).
  if (mockAnthropometrics.some((a) => a.athleteId === entry.athleteId && a.date === entry.date)) {
    throw new Error(DUPLICATE_MEASUREMENT)
  }
  mockAnthropometrics = [...mockAnthropometrics, entry].sort((a, b) => b.date.localeCompare(a.date))
}

export type RiderProfilePatch = Partial<
  Pick<
    Rider,
    | 'dateOfBirth'
    | 'trainingAgeYears'
    | 'trainingAgeEnteredOn'
    | 'background'
    | 'primaryTypeOverride'
    | 'hrvSource'
    | 'cohort'
    | 'contractEnd'
  >
>

async function updateRiderProfile({ id, patch }: { id: string; patch: RiderProfilePatch }) {
  if (supabase) {
    // Only the fields in the patch; the row is created on first save.
    const { error } = await supabase.from('rider_profiles').upsert(
      {
        athlete_id: id,
        ...('dateOfBirth' in patch && { date_of_birth: patch.dateOfBirth }),
        ...('trainingAgeYears' in patch && { training_age_years: patch.trainingAgeYears }),
        ...('trainingAgeEnteredOn' in patch && {
          training_age_entered_on: patch.trainingAgeEnteredOn,
        }),
        ...('background' in patch && { background: patch.background }),
        ...('primaryTypeOverride' in patch && { primary_type_override: patch.primaryTypeOverride }),
        ...('hrvSource' in patch && { hrv_source: patch.hrvSource }),
        ...('cohort' in patch && { cohort: patch.cohort }),
        ...('contractEnd' in patch && { contract_end: patch.contractEnd }),
      },
      { onConflict: 'athlete_id' },
    )
    if (error) throw writeError(error, 'This profile already exists.')
    return
  }
  mockRiders = mockRiders.map((r) => (r.id === id ? { ...r, ...patch } : r))
}

export function useUpdateRiderProfile() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: updateRiderProfile,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['squad'] })
      await client.invalidateQueries({ queryKey: ['rider'] })
    },
  })
}

export function useAddLabTest() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: insertLabTest,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['squad'] })
      await client.invalidateQueries({ queryKey: ['rider'] })
    },
  })
}

export function useAddAnthropometric() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: insertAnthropometric,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['anthropometrics'] })
    },
  })
}

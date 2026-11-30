// Cp60Store on Supabase, used by the cp60 step of refresh-derived with the
// service role key (which bypasses RLS and may call ride_power_points and
// body_mass_as_of).

import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Cp60Row, Cp60Store, PowerTestRow, RidePowerPoint, StoredEstimate } from './cp60.ts'
import type { PriorRow } from './pa.ts'
import type { Rider } from './ratings.ts'
import { SupabaseRatingsStore } from './supabase-ratings-store.ts'

// rpc results and jsonb are untyped, so their rows are checked here.
const bodyMassSchema = z.array(z.object({ athlete_id: z.string(), weight_kg: z.number() }))
const effortsSchema = z.array(
  z.object({
    activityId: z.string(),
    date: z.string(),
    durationS: z.number(),
    watts: z.number(),
  }),
)
const estimateSchema = z.object({
  athlete_id: z.string(),
  as_of: z.string(),
  status: z.enum(['ok', 'needs_review', 'fallback', 'stale', 'none']),
  confidence: z.enum(['high', 'medium', 'low']).nullable(),
  cp_w: z.number().nullable(),
  w_prime_j: z.number().nullable(),
  ftp_w: z.number().nullable(),
  efforts: effortsSchema,
  reasons: z.array(z.string()),
})

interface Result<T> {
  data: T | null
  error: { message: string } | null
}

/** Throws on a database error or missing data. */
function rows<T>(result: Result<T>, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`)
  if (result.data === null) throw new Error(`${what}: no data returned`)
  return result.data
}

export class SupabaseCp60Store implements Cp60Store {
  private readonly db: SupabaseClient
  private readonly ratings: SupabaseRatingsStore

  constructor(db: SupabaseClient) {
    this.db = db
    this.ratings = new SupabaseRatingsStore(db)
  }

  async cp60Priors(): Promise<PriorRow[]> {
    return rows(
      await this.db
        .from('model_priors')
        .select('key, value')
        .or('model.eq.cp_model,key.eq."ftp.factor_20min"')
        .overrideTypes<PriorRow[], { merge: false }>(),
      'read CP estimate priors',
    )
  }

  riders(): Promise<Rider[]> {
    return this.ratings.riders()
  }

  async bodyMass(asOf: string): Promise<Map<string, number>> {
    const result = await this.db.rpc('body_mass_as_of', { p_as_of: asOf })
    if (result.error) throw new Error(`read body mass: ${result.error.message}`)
    return new Map(bodyMassSchema.parse(result.data).map((row) => [row.athlete_id, row.weight_kg]))
  }

  async previousEstimates(asOf: string): Promise<Map<string, StoredEstimate>> {
    const data = rows(
      await this.db
        .from('rider_cp_estimates')
        .select('athlete_id, as_of, status, confidence, cp_w, w_prime_j, ftp_w, efforts, reasons')
        .lt('as_of', asOf)
        .in('status', ['ok', 'needs_review'])
        .order('as_of', { ascending: false }),
      'read previous CP estimates',
    )
    const latest = new Map<string, StoredEstimate>()
    for (const row of z.array(estimateSchema).parse(data)) {
      if (!latest.has(row.athlete_id)) latest.set(row.athlete_id, row)
    }
    return latest
  }

  ridePowerPoints(from: string, to: string, secs: readonly number[]): Promise<RidePowerPoint[]> {
    return this.ratings.ridePowerPoints(from, to, secs)
  }

  async powerTests(from: string, to: string): Promise<PowerTestRow[]> {
    return rows(
      await this.db
        .from('power_tests')
        .select('id, athlete_id, test_date, activity_id, durations_s, watts')
        .gte('test_date', from)
        .lte('test_date', to)
        .overrideTypes<PowerTestRow[], { merge: false }>(),
      'read power tests',
    )
  }

  async replaceEstimates(asOf: string, computedAt: string, estimates: Cp60Row[]): Promise<number> {
    if (estimates.length > 0) {
      const written = await this.db
        .from('rider_cp_estimates')
        .upsert(estimates, { onConflict: 'athlete_id,as_of' })
      if (written.error) throw new Error(`upsert CP estimates: ${written.error.message}`)
    }
    const stale = rows(
      await this.db
        .from('rider_cp_estimates')
        .delete()
        .eq('as_of', asOf)
        .lt('computed_at', computedAt)
        .select('athlete_id'),
      'delete stale CP estimates',
    )
    return stale.length
  }
}

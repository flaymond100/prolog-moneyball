// CpTestStore on Supabase, used by the CP test step of refresh-derived with the
// service role key (which bypasses RLS).

import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { AutoPowerTest, CandidateRide, CpTestStore, DetectionRow } from './cp-test-detect.ts'
import { addDays } from './sync.ts'

const activitySchema = z.array(
  z.object({
    id: z.string(),
    athlete_id: z.string(),
    start_date_local: z.string(),
    name: z.string().nullable(),
    paired_event_id: z.string().nullable(),
  }),
)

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

export class SupabaseCpTestStore implements CpTestStore {
  private readonly db: SupabaseClient

  constructor(db: SupabaseClient) {
    this.db = db
  }

  async cpTestDetection(): Promise<unknown> {
    const setting = rows(
      await this.db
        .from('app_settings')
        .select('value')
        .eq('key', 'cp_test_detection')
        .overrideTypes<{ value: unknown }[], { merge: false }>(),
      'read CP test detection setting',
    )
    return setting[0]?.value ?? null
  }

  async candidateRides(from: string, to: string): Promise<CandidateRide[]> {
    // A few days of rides for the squad: well under the 1,000-row response cap.
    const activities = activitySchema.parse(
      rows(
        await this.db
          .from('activities')
          .select('id, athlete_id, start_date_local, name:raw->>name, paired_event_id')
          .gte('start_date_local', from)
          .lt('start_date_local', addDays(to, 1)),
        'read rides for CP test detection',
      ),
    )
    if (activities.length === 0) return []
    const ids = activities.map((a) => a.id)
    const pairedIds = [
      ...new Set(
        activities.flatMap((a) => (a.paired_event_id === null ? [] : [a.paired_event_id])),
      ),
    ]
    const [seen, events] = await Promise.all([
      this.db.from('power_test_detections').select('activity_id').in('activity_id', ids),
      pairedIds.length === 0
        ? Promise.resolve({ data: [], error: null })
        : this.db.from('planned_events').select('id, name').in('id', pairedIds),
    ])
    const looked = new Set(
      rows(seen as Result<{ activity_id: string }[]>, 'read CP test detections').map(
        (r) => r.activity_id,
      ),
    )
    const workoutNames = new Map(
      rows(events as Result<{ id: string; name: string | null }[]>, 'read paired workouts').map(
        (e) => [e.id, e.name],
      ),
    )
    return activities
      .filter((a) => !looked.has(a.id))
      .map((a) => ({
        activity_id: a.id,
        athlete_id: a.athlete_id,
        ride_date: a.start_date_local.slice(0, 10),
        name: a.name,
        paired_workout_name:
          a.paired_event_id === null ? null : (workoutNames.get(a.paired_event_id) ?? null),
      }))
  }

  async cpTestDays(from: string, to: string): Promise<Set<string>> {
    const tests = rows(
      await this.db
        .from('power_tests')
        .select('athlete_id, test_date')
        .eq('method', 'cp')
        .gte('test_date', from)
        .lte('test_date', to),
      'read CP tests',
    )
    return new Set(tests.map((t) => `${t.athlete_id}|${t.test_date}`))
  }

  async saveTest(test: AutoPowerTest): Promise<string> {
    const saved = rows(
      await this.db.from('power_tests').insert(test).select('id').single<{ id: string }>(),
      `save CP test for ${test.activity_id}`,
    )
    return saved.id
  }

  async recordDetection(row: DetectionRow): Promise<void> {
    const result = await this.db
      .from('power_test_detections')
      .upsert(row, { onConflict: 'activity_id' })
    if (result.error) throw new Error(`record CP test detection: ${result.error.message}`)
  }
}

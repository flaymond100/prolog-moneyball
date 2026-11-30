import type { GuideModel } from '@/data/guide.ts'
import type { RosterEntry } from '@/data/roster.ts'
import type { Rider, SyncHealth } from '@/data/types.ts'
import meta from '@/data/demo/meta.json'

// The public demo (app.prolog-cycling.com/demo/): a build without Supabase
// settings and with VITE_DEMO=1. It shows the 12 fictional riders of the
// synthetic seed (supabase/seed.sql) as the live app read them on the snapshot
// day: ratings, CA, PA and CP estimates from the real jobs. Read-only; entries
// last for the session, like the mock build. Refresh with `pnpm demo:snapshot`.

export const DEMO = import.meta.env.VITE_DEMO === '1'

/** The day the snapshot was taken; the demo's "As of" date. */
export const DEMO_AS_OF: string = meta.asOf

export interface DemoSnapshot {
  asOf: string
  riders: Rider[]
  guide: GuideModel
  roster: RosterEntry[]
}

let loading: Promise<DemoSnapshot> | null = null

/** The snapshot, loaded once; a separate chunk the live build never fetches. */
export function loadDemo(): Promise<DemoSnapshot> {
  // Checked on the env value itself so the live build drops the import and its chunk.
  if (import.meta.env.VITE_DEMO !== '1') return Promise.reject(new Error('Not a demo build'))
  loading ??= import('@/data/demo/snapshot.json').then((m) => m.default as unknown as DemoSnapshot)
  return loading
}

/** Sync health for the demo riders: every one synced on the snapshot night. */
export function demoSyncHealth(riders: readonly Rider[]): SyncHealth {
  const startedAt = `${DEMO_AS_OF}T02:30:04Z`
  return {
    lastRun: {
      id: 1,
      outcome: 'succeeded',
      startedAt,
      finishedAt: `${DEMO_AS_OF}T02:30:41Z`,
      apiCalls: riders.length * 4,
      errorCount: 0,
      errors: [],
    },
    riders: riders.map((r) => ({
      athleteId: r.id,
      name: r.name,
      lastSuccessAt: startedAt,
      stale: false,
    })),
  }
}

// Writes the public demo's data (apps/web/src/data/demo/) from the LOCAL stack
// with the synthetic seed: the 12 fictional riders exactly as the live app
// reads them, plus the Metrics Guide values and the Roster 2027 rows.
//
//   pnpm db:seed && pnpm demo:snapshot
//
// It signs in as the seed's coach (coach@example.com) so RLS and the staff
// views behave as for a real staff member, and loads the app's own loaders
// through Vite so nothing is duplicated. It refuses any non-local project and
// any athlete that is not a seed rider, so real rider data never reaches the
// public repository.

import { writeFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import { createServer } from 'vite'

const url = process.env.API_URL ?? ''
const serviceKey = process.env.SERVICE_ROLE_KEY ?? ''
const anonKey = process.env.ANON_KEY ?? ''
const host = URL.canParse(url) ? new URL(url).hostname : ''
if (!['127.0.0.1', 'localhost'].includes(host) || !serviceKey || !anonKey) {
  throw new Error('demo-snapshot reads the local stack only: run supabase start and pnpm db:seed')
}

const COACH = 'coach@example.com'
const noSession = { auth: { persistSession: false, autoRefreshToken: false } }

// A coach session without email: the admin API makes a magic link token.
const admin = createClient(url, serviceKey, noSession)
const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: COACH })
if (link.error) throw new Error(`magic link for ${COACH}: ${link.error.message}`)
const client = createClient(url, anonKey, noSession)
const verified = await client.auth.verifyOtp({
  type: 'magiclink',
  token_hash: link.data.properties.hashed_token,
})
if (verified.error) throw new Error(`sign in as ${COACH}: ${verified.error.message}`)

const webRoot = new URL('..', import.meta.url)
const vite = await createServer({
  root: webRoot.pathname,
  configFile: new URL('vite.config.ts', webRoot).pathname,
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
})
try {
  const { fetchRealSquad } = await vite.ssrLoadModule('/src/data/real-riders.ts')
  const { fetchGuideModelFrom } = await vite.ssrLoadModule('/src/data/guide.ts')
  const { fetchRosterFrom } = await vite.ssrLoadModule('/src/data/roster.ts')

  const asOf = new Date().toISOString().slice(0, 10)
  const [riders, guide, roster] = await Promise.all([
    fetchRealSquad(client, asOf, 'benchmark'),
    fetchGuideModelFrom(client),
    fetchRosterFrom(client),
  ])

  const foreign = riders.filter((r) => !r.id.startsWith('seed-'))
  if (foreign.length > 0 || riders.length === 0) {
    throw new Error(
      `Expected only seed riders (seed-…), found ${String(riders.length)} riders, ${String(foreign.length)} not from the seed. Run pnpm db:seed first.`,
    )
  }

  const dir = new URL('src/data/demo/', webRoot)
  await writeFile(
    new URL('snapshot.json', dir),
    `${JSON.stringify({ asOf, riders, guide, roster })}\n`,
  )
  await writeFile(new URL('meta.json', dir), `${JSON.stringify({ asOf }, null, 2)}\n`)
  const withCa = riders.filter((r) => r.caPa !== null).length
  const withCp = riders.filter((r) => r.threshold?.cpW != null).length
  console.info(
    `Demo snapshot ${asOf}: ${String(riders.length)} riders (${String(withCa)} with CA, ${String(withCp)} with a CP estimate), ${String(roster.length)} roster rows.`,
  )
} finally {
  await vite.close()
}

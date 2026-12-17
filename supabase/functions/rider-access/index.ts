// rider-access (TODO 13.1): the coach creates or removes a rider's login from
// Settings. POST {"action": "create", "athleteId", "email"} or
// {"action": "remove", "athleteId"} with the coach's session as the bearer
// token. The logic lives in ../_shared/rider-access.ts; this file only wires
// Deno to it.

import { createClient } from '@supabase/supabase-js'
import { bearerToken, handleRiderAccess } from '../_shared/rider-access.ts'
import { SupabaseRiderAccessStore } from '../_shared/supabase-rider-access-store.ts'

// Deno globals used here, without pulling Deno types into the Node toolchain.
declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (request: Request) => Promise<Response>): unknown
}

function env(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`${name} is not set`)
  return value
}

// Called from the app's origin with a bearer token, never with cookies.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: CORS })
  }

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const body: unknown = await request.json().catch(() => null)
  try {
    const result = await handleRiderAccess(
      new SupabaseRiderAccessStore(db),
      bearerToken(request.headers.get('authorization')),
      body,
    )
    return Response.json(result.body, { status: result.status, headers: CORS })
  } catch (error) {
    console.error(JSON.stringify({ rider_access: String(error) }))
    return Response.json(
      { error: 'The change could not be saved. Try again later.' },
      { status: 500, headers: CORS },
    )
  }
})

// send-event-emails (TODO 13.9): called by pg_cron with x-cron-secret every
// five minutes when an event's last change is ten minutes old. Needs the
// RESEND_API_KEY secret; APP_URL overrides the app's address for links. The
// logic lives in ../_shared/event-emails.ts; this file only wires Deno to it.

import { createClient } from '@supabase/supabase-js'
import { cronSecretMatches } from '../_shared/cron-auth.ts'
import { runSendEventEmails } from '../_shared/event-emails.ts'
import { ResendMailer } from '../_shared/resend.ts'
import { SupabaseEventEmailStore } from '../_shared/supabase-event-email-store.ts'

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

const DEFAULT_APP_URL = 'https://app.prolog-cycling.com/'

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405 })
  if (!cronSecretMatches(request, Deno.env.get('CRON_SECRET'))) {
    return new Response('Unauthorised', { status: 401 })
  }
  const apiKey = Deno.env.get('RESEND_API_KEY')
  if (!apiKey) {
    // Nothing is marked sent, so the queue waits until the secret is set.
    console.error(JSON.stringify({ send_event_emails: { error: 'RESEND_API_KEY is not set' } }))
    return Response.json({ error: 'RESEND_API_KEY is not set' }, { status: 503 })
  }

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const result = await runSendEventEmails({
    store: new SupabaseEventEmailStore(db),
    mailer: new ResendMailer(apiKey),
    appUrl: Deno.env.get('APP_URL') ?? DEFAULT_APP_URL,
    pauseMs: 600,
  })
  console.info(JSON.stringify({ send_event_emails: result }))
  return Response.json(result, { status: result.failed > 0 ? 502 : 200 })
})

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase.ts'

// Rider Access in Settings (TODO 13.1): the coach sees every rider with her
// login and creates or removes logins through the rider-access Edge Function.
// Without Supabase (dev build, demo) there are no logins to manage.

export interface RiderAccessRow {
  athleteId: string
  name: string
  active: boolean
  email: string | null
  accountCreatedAt: string | null
  lastSignInAt: string | null
}

async function fetchRiderAccess(): Promise<RiderAccessRow[]> {
  if (!supabase) return []
  const { data, error } = await supabase.rpc('rider_access_overview')
  if (error) throw new Error(`rider access: ${error.message}`)
  return data.map((r) => ({
    athleteId: r.athlete_id,
    name: r.name,
    active: r.active,
    email: r.email,
    accountCreatedAt: r.account_created_at,
    lastSignInAt: r.last_sign_in_at,
  }))
}

export function useRiderAccess(enabled: boolean) {
  return useQuery({ queryKey: ['rider-access'], queryFn: fetchRiderAccess, enabled })
}

export type RiderAccessChange =
  { action: 'create'; athleteId: string; email: string } | { action: 'remove'; athleteId: string }

async function changeRiderAccess(change: RiderAccessChange): Promise<void> {
  if (!supabase) throw new Error('Rider access needs the live database.')
  const result = await supabase.functions.invoke<unknown>('rider-access', { body: change })
  const error: unknown = result.error
  if (!error) return
  // The function answers with { error: "…" } in plain words; show that.
  if (error instanceof FunctionsHttpError) {
    const body: unknown = await (error.context as Response).json().catch(() => null)
    if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
      throw new Error(body.error)
    }
  }
  throw new Error('The change could not be saved. Check the connection and try again.')
}

export function useChangeRiderAccess() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: changeRiderAccess,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['rider-access'] })
    },
  })
}

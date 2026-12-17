// RiderAccessStore on Supabase, with the service role key: the auth admin API
// and the rider_accounts insert both need it.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { RiderAccessStore } from './rider-access.ts'

interface Result<T> {
  data: T | null
  error: { message: string } | null
}

/** The row, or null when there is none; throws on a database error. */
function maybe<T>(result: Result<T>, what: string): T | null {
  if (result.error) throw new Error(`${what}: ${result.error.message}`)
  return result.data
}

export class SupabaseRiderAccessStore implements RiderAccessStore {
  constructor(private readonly db: SupabaseClient) {}

  async userFromToken(token: string): Promise<string | null> {
    const { data, error } = await this.db.auth.getUser(token)
    if (error) return null
    return data.user.id
  }

  async staffRole(userId: string): Promise<string | null> {
    const row = maybe<{ role: string }>(
      await this.db.from('staff').select('role').eq('user_id', userId).maybeSingle(),
      'staff',
    )
    return row?.role ?? null
  }

  async athleteExists(athleteId: string): Promise<boolean> {
    const row = maybe<{ id: string }>(
      await this.db.from('athletes').select('id').eq('id', athleteId).maybeSingle(),
      'athletes',
    )
    return row !== null
  }

  async accountUserId(athleteId: string): Promise<string | null> {
    const row = maybe<{ user_id: string }>(
      await this.db
        .from('rider_accounts')
        .select('user_id')
        .eq('athlete_id', athleteId)
        .maybeSingle(),
      'rider_accounts',
    )
    return row?.user_id ?? null
  }

  async createUser(email: string): Promise<{ userId: string } | 'exists'> {
    const { data, error } = await this.db.auth.admin.createUser({ email, email_confirm: true })
    if (error) {
      if (error.code === 'email_exists' || error.status === 422) return 'exists'
      throw new Error(`create user: ${error.message}`)
    }
    return { userId: data.user.id }
  }

  async linkAccount(userId: string, athleteId: string, createdBy: string): Promise<void> {
    const { error } = await this.db
      .from('rider_accounts')
      .insert({ user_id: userId, athlete_id: athleteId, created_by: createdBy })
    if (error) throw new Error(`rider_accounts: ${error.message}`)
  }

  async deleteUser(userId: string): Promise<void> {
    const { error } = await this.db.auth.admin.deleteUser(userId)
    if (error) throw new Error(`delete user: ${error.message}`)
  }
}

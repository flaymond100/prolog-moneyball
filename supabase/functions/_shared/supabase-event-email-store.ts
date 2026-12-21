// EventEmailStore on Supabase, with the service role key: event_changes_ready()
// and calendar_email_recipients() are server only (TODO 13.9).

import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import {
  changeRowSchema,
  type EventChangeRow,
  type EventEmailStore,
  type Recipient,
  recipientSchema,
} from './event-emails.ts'

interface Result {
  data: unknown
  error: { message: string } | null
}

export class SupabaseEventEmailStore implements EventEmailStore {
  constructor(
    private readonly db: SupabaseClient,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async readyChanges(): Promise<EventChangeRow[]> {
    const result: Result = await this.db.rpc('event_changes_ready')
    if (result.error) throw new Error(`event_changes_ready: ${result.error.message}`)
    return z.array(changeRowSchema).parse(result.data)
  }

  async recipients(): Promise<Recipient[]> {
    const result: Result = await this.db.rpc('calendar_email_recipients')
    if (result.error) throw new Error(`calendar_email_recipients: ${result.error.message}`)
    return z.array(recipientSchema).parse(result.data)
  }

  async markSent(ids: number[], outcome: string): Promise<void> {
    const { error } = await this.db
      .from('event_changes')
      .update({ sent_at: this.now().toISOString(), outcome })
      .in('id', ids)
    if (error) throw new Error(`event_changes: ${error.message}`)
  }
}

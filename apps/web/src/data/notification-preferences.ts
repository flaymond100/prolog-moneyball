import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase.ts'

// Calendar emails (TODO 13.10, KB §12): each login's "Email Me Calendar
// Changes" switch. No row means on. Riders and staff read and write only
// their own row (RLS); mandatory events are emailed whatever it says.

const KEY = ['notification-preferences', 'calendar-emails']

// Without Supabase (dev build, unit tests): kept in memory for the session.
let mockCalendarEmails = true

/** For tests: switch the emails back on. */
export function resetMockCalendarEmails() {
  mockCalendarEmails = true
}

async function currentUserId(): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  if (!data.session) throw new Error('Sign in first.')
  return data.session.user.id
}

export function useCalendarEmails() {
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<boolean> => {
      if (!supabase) return mockCalendarEmails
      const userId = await currentUserId()
      const { data, error } = await supabase
        .from('notification_preferences')
        .select('calendar_emails')
        .eq('user_id', userId)
        .maybeSingle()
      if (error) throw new Error(`email settings: ${error.message}`)
      return data?.calendar_emails ?? true
    },
  })
}

export function useSetCalendarEmails() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (on: boolean) => {
      if (!supabase) {
        mockCalendarEmails = on
        return
      }
      const userId = await currentUserId()
      // Update first; the first change inserts the row. (An upsert would also
      // write user_id, which the column grant leaves out.)
      const updated = await supabase
        .from('notification_preferences')
        .update({ calendar_emails: on })
        .eq('user_id', userId)
        .select('user_id')
      if (updated.error) throw new Error(`email settings: ${updated.error.message}`)
      if (updated.data.length > 0) return
      const { error } = await supabase
        .from('notification_preferences')
        .insert({ user_id: userId, calendar_emails: on })
      if (error) throw new Error(`email settings: ${error.message}`)
    },
    onSuccess: async (_data, on) => {
      client.setQueryData(KEY, on)
      await client.invalidateQueries({ queryKey: KEY })
    },
  })
}

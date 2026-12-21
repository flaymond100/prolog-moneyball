import { useCalendarEmails, useSetCalendarEmails } from '@/data/notification-preferences.ts'
import { cn } from '@/lib/utils'
import { Panel } from '@/pages/rider/panels.tsx'

// "Email Me Calendar Changes" (TODO 13.10, KB §12), in My Profile for riders
// and in Settings for staff.

export function CalendarEmailsPanel() {
  const current = useCalendarEmails()
  const set = useSetCalendarEmails()
  const on = set.isPending ? set.variables : current.data
  const disabled = current.isPending || current.isError || set.isPending

  return (
    <Panel title="Email Notifications">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <p id="calendar-emails-label" className="text-sm font-medium">
            Email Me Calendar Changes
          </p>
          <p id="calendar-emails-hint" className="text-xs text-muted-foreground">
            An email about 10 minutes after a team event is added, changed or removed. Changes to
            mandatory events are always sent.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on ?? false}
          aria-labelledby="calendar-emails-label"
          aria-describedby="calendar-emails-hint"
          disabled={disabled}
          onClick={() => {
            if (on !== undefined) set.mutate(!on)
          }}
          className={cn(
            'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50',
            on ? 'border-primary bg-primary' : 'border-muted-foreground/40 bg-muted-foreground/25',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'inline-block size-5 rounded-full bg-white shadow transition-transform',
              on ? 'translate-x-5' : 'translate-x-0.5',
            )}
          />
        </button>
      </div>
      {current.error && (
        <p role="alert" className="text-sm text-destructive">
          Your email settings could not be loaded: {current.error.message}
        </p>
      )}
      {set.error && (
        <p role="alert" className="text-sm text-destructive">
          {set.error.message}
        </p>
      )}
    </Panel>
  )
}

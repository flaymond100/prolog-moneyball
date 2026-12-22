import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { isMandatory, openForRiders, type CalendarEvent } from '@/data/calendar.ts'
import type { Dashboard } from '@/data/rider-dashboard.ts'
import { cn } from '@/lib/utils.ts'

// Shared by the wide timeline and the compact list.

export interface SeasonProps {
  dashboard: Dashboard
  today: string
  selected?: CalendarEvent
  onSelect: (event: CalendarEvent) => void
  onWithdraw: (event: CalendarEvent) => void
  pending: boolean
}

export const SEASON_FOCUS =
  'outline-none focus-visible:ring-[3px] focus-visible:ring-season-optional'

/** A dot, or a bar for a camp; amber when mandatory, a violet outline when not. */
export function Marker({ event, selected }: { event: CalendarEvent; selected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'block h-3.5 shrink-0 rounded-full',
        event.kind === 'training_camp' ? 'w-[22px]' : 'w-3.5',
        isMandatory(event)
          ? 'bg-season-mandatory'
          : cn('border-2', selected ? 'border-season-optional-selected' : 'border-season-optional'),
      )}
    />
  )
}

/** Open Event, the way to the event's details, and Withdraw for a race still open. */
export function EventActions({
  event,
  today,
  onWithdraw,
  pending,
  cover = false,
}: Pick<SeasonProps, 'today' | 'onWithdraw' | 'pending'> & {
  event: CalendarEvent
  /** The link fills its positioned parent, so a click anywhere on it opens the event. */
  cover?: boolean
}) {
  const button =
    'inline-flex h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-semibold whitespace-nowrap'
  return (
    <div className="flex shrink-0 flex-wrap gap-2">
      {event.kind === 'race' && openForRiders(event, today) && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            onWithdraw(event)
          }}
          className={cn(
            button,
            'relative z-10 bg-season-button text-white hover:bg-season-gap disabled:opacity-60',
            cover ? undefined : 'order-last',
            SEASON_FOCUS,
          )}
        >
          Withdraw <span className="sr-only">from {event.title}</span>
        </button>
      )}
      <Link
        to="/me/calendar/$eventId"
        params={{ eventId: event.id }}
        className={cn(
          button,
          'bg-white text-season hover:bg-white/90',
          cover && 'after:absolute after:inset-0',
          SEASON_FOCUS,
        )}
      >
        <span>
          Open Event <span className="sr-only">{event.title}</span>
        </span>
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </div>
  )
}

export function EmptySeason() {
  return (
    <p className="rounded-[22px] bg-season p-6 text-sm text-season-muted">
      Nothing on your plan yet.
    </p>
  )
}

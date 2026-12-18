import { Link } from '@tanstack/react-router'
import { MessageSquare, Plus, Star, UserRound, Users } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
  EVENT_KIND_LABELS,
  EVENT_KIND_PLURALS,
  EVENT_KINDS,
  EVENT_SCOPE_LABELS,
  inScope,
  useEventProposers,
  type EventScope,
  formatDateRange,
  isPast,
  leipzigToday,
  monthLabel,
  useEventRoster,
  useEvents,
  type CalendarEvent,
  type EventEntry,
  type EventKind,
} from '@/data/calendar.ts'
import { cn } from '@/lib/utils.ts'

// Calendar (TODO 13.3, KB §12): team events by month, upcoming first, with
// filters for team or athlete events and for kind. Mandatory team events
// stand out in amber; riders' own events carry an Athlete Event tag (13.8).
// The rider portal (13.5) shows the same list through `EventList`, linking to
// its own event pages and marking where she is going.

type When = 'upcoming' | 'past'

export function CalendarPage({ canEdit }: { canEdit: boolean }) {
  return (
    <section aria-labelledby="page-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="page-title" className="text-2xl font-semibold">
            Calendar
          </h1>
          <p className="text-sm text-muted-foreground">
            Team events, the mandatory ones highlighted, and events riders organise themselves.
          </p>
        </div>
        {canEdit && (
          <Button asChild>
            <Link to="/calendar/new">
              <Plus aria-hidden="true" />
              New Event
            </Link>
          </Button>
        )}
      </div>
      <EventList eventHref={(id) => ({ to: '/calendar/$eventId', params: { eventId: id } })} />
    </section>
  )
}

export interface EventHref {
  to: '/calendar/$eventId' | '/me/calendar/$eventId'
  params: { eventId: string }
}

export function EventList({
  eventHref,
  ownAthleteId,
}: {
  eventHref: (id: string) => EventHref
  /** In the rider portal: marks the events she is going to. */
  ownAthleteId?: string
}) {
  const events = useEvents()
  const roster = useEventRoster()
  const proposers = useEventProposers()
  const [scope, setScope] = useState<EventScope>('all')
  const [kind, setKind] = useState<EventKind | 'all'>('all')
  const [when, setWhen] = useState<When>('upcoming')
  const today = leipzigToday()

  if (events.isPending) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading the calendar…
      </p>
    )
  }
  if (events.error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        The calendar could not be loaded: {events.error.message}
      </p>
    )
  }

  const shown = events.data
    .filter((e) => inScope(e, scope))
    .filter((e) => kind === 'all' || e.kind === kind)
    .filter((e) => (when === 'past' ? isPast(e, today) : !isPast(e, today)))
  // Upcoming soonest first; past most recent first.
  if (when === 'past') shown.reverse()

  const months = new Map<string, CalendarEvent[]>()
  for (const e of shown) {
    const label = monthLabel(e.startDate)
    months.set(label, [...(months.get(label) ?? []), e])
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="When" className="flex rounded-md border p-0.5">
          {(['upcoming', 'past'] as const).map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={when === w}
              onClick={() => {
                setWhen(w)
              }}
              className={cn(
                'rounded px-3 py-1 text-sm',
                when === w ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
              )}
            >
              {w === 'upcoming' ? 'Upcoming' : 'Past'}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Whose events" className="flex rounded-md border p-0.5">
          {(['all', 'team', 'athlete'] as const).map((sc) => (
            <button
              key={sc}
              type="button"
              aria-pressed={scope === sc}
              onClick={() => {
                setScope(sc)
              }}
              className={cn(
                'rounded px-3 py-1 text-sm',
                scope === sc ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
              )}
            >
              {EVENT_SCOPE_LABELS[sc]}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Kind" className="flex flex-wrap gap-1.5">
          {(['all', ...EVENT_KINDS] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => {
                setKind(k)
              }}
              className={cn(
                'rounded-full border px-3 py-1 text-xs',
                kind === k
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {k === 'all' ? 'All' : EVENT_KIND_PLURALS[k]}
            </button>
          ))}
        </div>
      </div>

      {months.size === 0 && (
        <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground shadow-card">
          {when === 'upcoming' ? 'No upcoming events.' : 'No past events.'}
        </p>
      )}

      {[...months].map(([month, list]) => (
        <section key={month} aria-label={month} className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">{month}</h2>
          <ul className="space-y-2">
            {list.map((event) => (
              <li key={event.id}>
                <EventRow
                  event={event}
                  entries={(roster.data ?? []).filter((r) => r.eventId === event.id)}
                  href={eventHref(event.id)}
                  ownAthleteId={ownAthleteId}
                  proposer={proposers.data?.get(event.id)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function EventRow({
  event,
  entries,
  href,
  ownAthleteId,
  proposer,
}: {
  event: CalendarEvent
  entries: EventEntry[]
  href: EventHref
  ownAthleteId?: string
  proposer?: string
}) {
  const going = ownAthleteId !== undefined && entries.some((e) => e.athleteId === ownAthleteId)
  const comments = entries.filter((e) => e.comment).length
  const place = [event.location, event.country].filter(Boolean).join(', ')
  const highlighted = isHighlighted(event)
  return (
    <Link
      {...href}
      className={cn(
        'flex flex-col gap-1 rounded-xl border bg-card p-4 shadow-card transition-colors hover:border-primary/50 sm:flex-row sm:items-center sm:gap-4',
        highlighted &&
          'mandatory-card border-2 border-mandatory-border bg-mandatory-soft shadow-[inset_4px_0_0_var(--mandatory-border)] hover:border-mandatory',
        !event.teamEvent && 'border-dashed',
      )}
    >
      <span className="shrink-0 text-sm text-muted-foreground tabular-nums sm:w-48">
        {formatDateRange(event.startDate, event.endDate)}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn('font-medium', event.status === 'cancelled' && 'line-through opacity-70')}
        >
          {event.title}
        </span>
        {place && <span className="block text-xs text-muted-foreground">{place}</span>}
        {!event.teamEvent && proposer && (
          <span className="block text-xs text-muted-foreground">Proposed by {proposer}</span>
        )}
      </span>
      <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {event.status === 'cancelled' && <Badge variant="destructive">Cancelled</Badge>}
        {going && <Badge>Going</Badge>}
        <EventTags event={event} />
        <Badge variant="outline">{EVENT_KIND_LABELS[event.kind]}</Badge>
        {event.raceCategory && <Badge variant="secondary">{event.raceCategory}</Badge>}
        {event.takesSignUps && (
          <span className="inline-flex items-center gap-1" title="Riders going">
            <Users className="size-3.5" aria-hidden="true" />
            {entries.length} going
          </span>
        )}
        {comments > 0 && (
          <span className="inline-flex items-center gap-1" title="Comments from riders">
            <MessageSquare className="size-3.5" aria-hidden="true" />
            {comments}
          </span>
        )}
      </span>
    </Link>
  )
}

/** A planned mandatory team event: drawn in amber everywhere it appears. */
function isHighlighted(event: CalendarEvent): boolean {
  return event.mandatory && event.teamEvent && event.status !== 'cancelled'
}

/** Mandatory and Athlete Event tags, shared by the list and the event page. */
export function EventTags({ event }: { event: CalendarEvent }) {
  return (
    <>
      {isHighlighted(event) && (
        <Badge className="gap-1 border-mandatory-border bg-mandatory-soft text-mandatory">
          <Star className="size-3 fill-current" aria-hidden="true" />
          Mandatory
        </Badge>
      )}
      {!event.teamEvent && (
        <Badge variant="secondary" className="gap-1">
          <UserRound className="size-3" aria-hidden="true" />
          Athlete Event
        </Badge>
      )}
    </>
  )
}

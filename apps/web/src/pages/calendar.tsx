import { Link } from '@tanstack/react-router'
import { MessageSquare, Plus, Star, UserRound, Users } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
  EVENT_KIND_LABELS,
  EVENT_KIND_PLURALS,
  EVENT_KINDS,
  isMandatory,
  matchesView,
  QUICK_VIEW_LABELS,
  useEventProposers,
  type QuickView,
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

interface Filters {
  view: QuickView
  kind: EventKind | 'all'
  when: When
}

const DEFAULT_FILTERS: Filters = { view: 'all', kind: 'all', when: 'upcoming' }
const FILTERS_KEY = 'prolog.calendar.filters.v1'

/** The filters, kept for the browser tab so they survive opening an event and coming back. */
function useCalendarFilters() {
  const [filters, setFilters] = useState<Filters>(() => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(FILTERS_KEY) ?? 'null',
      ) as Partial<Filters> | null
      return { ...DEFAULT_FILTERS, ...saved }
    } catch {
      return DEFAULT_FILTERS
    }
  })
  const update = (patch: Partial<Filters>) => {
    setFilters((prev) => {
      const next = { ...prev, ...patch }
      try {
        sessionStorage.setItem(FILTERS_KEY, JSON.stringify(next))
      } catch {
        // The filters still work for this page if storage is unavailable.
      }
      return next
    })
  }
  return [filters, update] as const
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
  const [filters, setFilters] = useCalendarFilters()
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

  const views: QuickView[] = ownAthleteId
    ? ['all', 'mandatory', 'going', 'team', 'athlete']
    : ['all', 'mandatory', 'team', 'athlete']
  // "Going" exists only in the rider portal; a staff page falls back to All.
  const view = views.includes(filters.view) ? filters.view : 'all'
  const going = new Set(
    (roster.data ?? []).filter((r) => r.athleteId === ownAthleteId).map((r) => r.eventId),
  )

  // Kind and time first; the quick views count within them.
  const base = events.data
    .filter((e) => filters.kind === 'all' || e.kind === filters.kind)
    .filter((e) => (filters.when === 'past' ? isPast(e, today) : !isPast(e, today)))
  const count = (v: QuickView) => base.filter((e) => matchesView(e, v, going.has(e.id))).length
  const shown = base.filter((e) => matchesView(e, view, going.has(e.id)))
  // Upcoming soonest first; past most recent first.
  if (filters.when === 'past') shown.reverse()

  const months = new Map<string, CalendarEvent[]>()
  for (const e of shown) {
    const label = monthLabel(e.startDate)
    months.set(label, [...(months.get(label) ?? []), e])
  }

  const narrowed = view !== 'all' || filters.kind !== 'all'

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Quick view"
          className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5 [scrollbar-width:none]"
        >
          {views.map((v) => {
            const active = view === v
            return (
              <button
                key={v}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setFilters({ view: v })
                }}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                  active
                    ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                    : 'bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
                )}
              >
                {v === 'mandatory' && (
                  <Star
                    className={cn('size-3.5 fill-current', !active && 'text-mandatory-border')}
                    aria-hidden="true"
                  />
                )}
                {QUICK_VIEW_LABELS[v]}{' '}
                <span
                  className={cn(
                    'rounded-full px-1.5 text-xs tabular-nums',
                    active ? 'bg-primary-foreground/20' : 'bg-muted',
                  )}
                >
                  {count(v)}
                </span>
              </button>
            )
          })}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <label htmlFor="calendar-kind" className="sr-only">
            Kind
          </label>
          <select
            id="calendar-kind"
            value={filters.kind}
            onChange={(e) => {
              setFilters({ kind: e.target.value as EventKind | 'all' })
            }}
            className="h-9 rounded-full border bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <option value="all">All kinds</option>
            {EVENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {EVENT_KIND_PLURALS[k]}
              </option>
            ))}
          </select>
          <div role="group" aria-label="When" className="flex rounded-full border bg-card p-0.5">
            {(['upcoming', 'past'] as const).map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={filters.when === w}
                onClick={() => {
                  setFilters({ when: w })
                }}
                className={cn(
                  'rounded-full px-3 py-1 text-sm',
                  filters.when === w
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {w === 'upcoming' ? 'Upcoming' : 'Past'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {months.size === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-5 text-sm text-muted-foreground shadow-card">
          <span>
            {narrowed
              ? `Nothing here ${filters.when === 'upcoming' ? 'coming up' : 'in the past'} with these filters.`
              : filters.when === 'upcoming'
                ? 'No upcoming events.'
                : 'No past events.'}
          </span>
          {narrowed && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFilters({ view: 'all', kind: 'all' })
              }}
            >
              Show All
            </Button>
          )}
        </div>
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
  const highlighted = isMandatory(event)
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

/** Mandatory and Athlete Event tags, shared by the list and the event page. */
export function EventTags({ event }: { event: CalendarEvent }) {
  return (
    <>
      {isMandatory(event) && (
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

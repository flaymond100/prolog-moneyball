import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ExternalLink, Pencil, Trash2, Users } from 'lucide-react'
import { Fragment, useId, useState, type ReactNode } from 'react'
import { Avatar } from '@/components/avatar.tsx'
import { DateTile } from '@/components/date-tile.tsx'
import { LinkedText } from '@/components/linked-text.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
  formatDateRange,
  isMandatory,
  LOGISTICS,
  signUpNote,
  useAddEntry,
  useDeleteEvent,
  useEventProposers,
  useEventRoster,
  usePromoteEvent,
  useEvents,
  useRemoveEntry,
  type CalendarEvent,
  type EventEntry,
} from '@/data/calendar.ts'
import { dateTile } from '@/data/calendar-filters.ts'
import { useSquad } from '@/data/queries.ts'
import { placeOf, typeLabel } from '@/data/rider-dashboard.ts'
import { cn } from '@/lib/utils.ts'
import { useInEventDrawer } from '@/pages/calendar/event-drawer-context.ts'

// One event (TODO 13.3, KB §12): the description, who is going with each
// rider's comment, and the logistics. The coach edits, deletes and adds or
// removes riders; other staff read.

const control =
  'h-8 rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50'

export function EventPage({ eventId, canEdit }: { eventId: string; canEdit: boolean }) {
  const events = useEvents()
  const event = events.data?.find((e) => e.id === eventId)
  const inDrawer = useInEventDrawer()

  return (
    <section aria-labelledby="page-title" className="space-y-4">
      {!inDrawer && (
        <Link
          to="/calendar"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Calendar
        </Link>
      )}
      {events.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the event…
        </p>
      )}
      {events.error && (
        <p role="alert" className="text-sm text-destructive">
          The event could not be loaded: {events.error.message}
        </p>
      )}
      {events.data && !event && (
        <p className="text-sm text-muted-foreground">
          This event does not exist any more. It may have been deleted.
        </p>
      )}
      {event && (
        <>
          <EventHeader event={event} staff actions={canEdit && <CoachActions event={event} />} />
          <EventCard>
            <EventDescription event={event} />
            <EventLogistics event={event} />
            <WhoIsGoing event={event} canEdit={canEdit} />
          </EventCard>
        </>
      )}
    </section>
  )
}

/** One panel with a line between its sections, like the calendar's list. */
export function EventCard({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y rounded-[22px] border bg-card px-4 shadow-card sm:px-6">
      {children}
    </div>
  )
}

export function EventSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="space-y-2.5 py-5">
      <h2 id={id} className="text-sm font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** The date tile, name and "Mandatory · Bundesliga race" line of the calendar's rows, larger. */
export function EventHeader({
  event,
  staff = false,
  actions,
}: {
  event: CalendarEvent
  /** Staff also see whether it is on the public website. */
  staff?: boolean
  actions?: ReactNode
}) {
  const place = placeOf(event)
  const proposer = useEventProposers().data?.get(event.id)
  const mandatory = isMandatory(event)
  const cancelled = event.status === 'cancelled'
  const meta = [
    mandatory && <span className="font-semibold text-mandatory">Mandatory</span>,
    !event.teamEvent && (proposer ? `Rider-organised by ${proposer}` : 'Rider-organised'),
    typeLabel(event),
    cancelled && <span className="font-semibold text-destructive">Cancelled</span>,
    event.teamEvent && proposer && `Proposed by ${proposer}`,
    staff && event.onWebsite && !cancelled && 'On website',
  ].filter(Boolean)
  return (
    <header className="space-y-4">
      <div className="flex items-start gap-4">
        <DateTile {...dateTile(event.startDate, event.endDate)} mandatory={mandatory} />
        <div className="min-w-0 space-y-1">
          <h1
            id="page-title"
            className={cn(
              'text-[25px] leading-tight font-semibold break-words',
              cancelled && 'line-through opacity-70',
            )}
          >
            {event.title}
          </h1>
          <p className="text-sm text-muted-foreground">
            {meta.map((part, i) => (
              <Fragment key={i}>
                {i > 0 && ' · '}
                {part}
              </Fragment>
            ))}
          </p>
          <p className="text-sm">
            {formatDateRange(event.startDate, event.endDate)}
            {place && ` · ${place}`}
          </p>
          {event.website && (
            <a
              href={event.website}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-primary underline-offset-2 hover:underline"
            >
              Event Website
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
      {actions}
    </header>
  )
}

function CoachActions({ event }: { event: CalendarEvent }) {
  const remove = useDeleteEvent()
  const promote = usePromoteEvent()
  const navigate = useNavigate()
  const error = remove.error ?? promote.error
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {!event.teamEvent && (
          <Button
            disabled={promote.isPending}
            onClick={() => {
              const sure = window.confirm(
                `Make ${event.title} a team event? Its sign-ups stay. The rider who proposed it can no longer edit it; you can then mark it mandatory or put it on the website.`,
              )
              if (sure) promote.mutate(event.id)
            }}
          >
            <Users aria-hidden="true" />
            Make Team Event
          </Button>
        )}
        <Button variant="outline" asChild>
          <Link to="/calendar/$eventId/edit" params={{ eventId: event.id }}>
            <Pencil aria-hidden="true" />
            Edit Event
          </Link>
        </Button>
        <Button
          variant="outline"
          disabled={remove.isPending}
          onClick={() => {
            const sure = window.confirm(
              `Delete ${event.title}? Its description, logistics and sign-ups are deleted too. To keep them, set the event to Cancelled instead.`,
            )
            if (!sure) return
            remove.mutate(event.id, {
              onSuccess: () => {
                void navigate({ to: '/calendar' })
              },
            })
          }}
        >
          <Trash2 aria-hidden="true" />
          Delete
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
    </div>
  )
}

export function EventDescription({ event }: { event: CalendarEvent }) {
  if (!event.description) return null
  return (
    <EventSection title="Description">
      <LinkedText text={event.description} />
    </EventSection>
  )
}

export function EventLogistics({ event }: { event: CalendarEvent }) {
  const filled = LOGISTICS.filter((s) => event[s.key])
  return (
    <EventSection title="Logistics">
      {filled.length === 0 ? (
        <p className="text-sm text-muted-foreground">No logistics yet.</p>
      ) : (
        <dl className="space-y-3">
          {filled.map((s) => (
            <div key={s.key} className="gap-x-4 sm:grid sm:grid-cols-[10rem_minmax(0,1fr)]">
              <dt className="text-sm text-muted-foreground">{s.label}</dt>
              <dd>
                <LinkedText text={event[s.key] ?? ''} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </EventSection>
  )
}

export function RosterList({ entries }: { entries: EventEntry[] }) {
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">Nobody yet.</p>
  }
  return (
    <ul className="space-y-1">
      {entries.map((e) => (
        <li key={e.athleteId} className="flex items-start gap-3 py-2">
          <Avatar name={e.name} path={e.avatarPath} />
          <span className="min-w-0">
            <span className="text-sm font-medium">{e.name}</span>
            {e.comment && <LinkedText text={e.comment} className="text-muted-foreground" />}
          </span>
        </li>
      ))}
    </ul>
  )
}

function WhoIsGoing({ event, canEdit }: { event: CalendarEvent; canEdit: boolean }) {
  const roster = useEventRoster()
  const entries = (roster.data ?? []).filter((r) => r.eventId === event.id)
  return (
    <EventSection title={`Who's Going (${String(entries.length)})`}>
      <p className="text-xs text-muted-foreground">{signUpNote(event)}</p>
      {roster.error && (
        <p role="alert" className="text-sm text-destructive">
          Who is going could not be loaded: {roster.error.message}
        </p>
      )}
      {canEdit ? <CoachRoster event={event} entries={entries} /> : <RosterList entries={entries} />}
    </EventSection>
  )
}

function CoachRoster({ event, entries }: { event: CalendarEvent; entries: EventEntry[] }) {
  const { data: riders = [] } = useSquad()
  const add = useAddEntry()
  const remove = useRemoveEntry()
  const [athleteId, setAthleteId] = useState('')
  const going = new Set(entries.map((e) => e.athleteId))
  const available = riders.filter((r) => !going.has(r.id))
  const busy = add.isPending || remove.isPending
  const error = add.error ?? remove.error

  return (
    <div className="space-y-3">
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody yet.</p>
      ) : (
        <ul className="space-y-1">
          {entries.map((e) => (
            <li key={e.athleteId} className="flex items-start justify-between gap-3 py-2">
              <span className="flex min-w-0 items-start gap-3">
                <Avatar name={e.name} path={e.avatarPath} />
                <span className="min-w-0">
                  <span className="text-sm font-medium">{e.name}</span>
                  {e.comment && <LinkedText text={e.comment} className="text-muted-foreground" />}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                aria-label={`Remove ${e.name}`}
                onClick={() => {
                  remove.mutate({ eventId: event.id, athleteId: e.athleteId })
                }}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      {available.length > 0 && (
        <form
          className="flex gap-2"
          aria-label="Add a rider"
          onSubmit={(e) => {
            e.preventDefault()
            const rider = available.find((r) => r.id === athleteId)
            if (!rider) return
            add.mutate(
              { eventId: event.id, athleteId: rider.id, name: rider.name },
              {
                onSuccess: () => {
                  setAthleteId('')
                },
              },
            )
          }}
        >
          <select
            aria-label="Rider to add"
            value={athleteId}
            onChange={(e) => {
              setAthleteId(e.target.value)
            }}
            className={cn(control, 'min-w-0 flex-1')}
          >
            <option value="">Choose a rider…</option>
            {available.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <Button type="submit" size="sm" disabled={busy || athleteId === ''}>
            Add Rider
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
    </div>
  )
}

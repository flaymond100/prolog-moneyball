import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ExternalLink, Pencil, Star, Trash2, Users } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Avatar } from '@/components/avatar.tsx'
import { LinkedText } from '@/components/linked-text.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
  EVENT_KIND_LABELS,
  formatDateRange,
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
import { useSquad } from '@/data/queries.ts'
import { cn } from '@/lib/utils.ts'
import { EventTags } from '@/pages/calendar.tsx'
import { useInEventDrawer } from '@/pages/calendar/event-drawer-context.ts'
import { Panel } from '@/pages/rider/panels.tsx'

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
          <EventHeader event={event} actions={canEdit && <CoachActions event={event} />} />
          <div
            className={cn('grid gap-4', !inDrawer && 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]')}
          >
            <div className="space-y-4">
              <EventDescription event={event} />
              <EventLogistics event={event} />
            </div>
            <WhoIsGoing event={event} canEdit={canEdit} />
          </div>
        </>
      )}
    </section>
  )
}

export function EventHeader({ event, actions }: { event: CalendarEvent; actions?: ReactNode }) {
  const place = [event.location, event.country].filter(Boolean).join(', ')
  const proposer = useEventProposers().data?.get(event.id)
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-1.5">
          <EventTags event={event} />
          <Badge variant="outline">{EVENT_KIND_LABELS[event.kind]}</Badge>
          {event.raceCategory && <Badge variant="secondary">{event.raceCategory}</Badge>}
          {event.status === 'cancelled' && <Badge variant="destructive">Cancelled</Badge>}
          {event.onWebsite && event.status !== 'cancelled' && (
            <Badge variant="outline">On Website</Badge>
          )}
        </div>
        <h1 id="page-title" className="text-2xl font-semibold">
          {event.title}
        </h1>
        <p className="text-sm text-muted-foreground">
          {formatDateRange(event.startDate, event.endDate)}
          {place && ` · ${place}`}
        </p>
        {proposer && (
          <p className="text-sm text-muted-foreground">
            {event.teamEvent ? `Proposed by ${proposer}` : `Organised by ${proposer}`}
          </p>
        )}
        {event.mandatory && event.teamEvent && event.status !== 'cancelled' && (
          <p className="flex items-center gap-1.5 rounded-md border border-mandatory-border bg-mandatory-soft px-3 py-1.5 text-sm text-mandatory">
            <Star className="size-4 fill-current" aria-hidden="true" />
            Mandatory team event: every rider is expected.
          </p>
        )}
        {!event.teamEvent && (
          <p className="text-sm text-muted-foreground">
            An athlete event: riders organise it themselves. It is not on the website.
          </p>
        )}
        {event.website && (
          <a
            href={event.website}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-2"
          >
            Event website
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
      {actions}
    </div>
  )
}

function CoachActions({ event }: { event: CalendarEvent }) {
  const remove = useDeleteEvent()
  const promote = usePromoteEvent()
  const navigate = useNavigate()
  const error = remove.error ?? promote.error
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap justify-end gap-2">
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
    <Panel title="Description">
      <LinkedText text={event.description} />
    </Panel>
  )
}

export function EventLogistics({ event }: { event: CalendarEvent }) {
  const filled = LOGISTICS.filter((s) => event[s.key])
  return (
    <Panel title="Logistics">
      {filled.length === 0 ? (
        <p className="text-sm text-muted-foreground">No logistics yet.</p>
      ) : (
        <dl className="space-y-4">
          {filled.map((s) => (
            <div key={s.key} className="space-y-1">
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {s.label}
              </dt>
              <dd>
                <LinkedText text={event[s.key] ?? ''} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Panel>
  )
}

export function RosterList({ entries }: { entries: EventEntry[] }) {
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">Nobody yet.</p>
  }
  return (
    <ul className="divide-y">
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
    <Panel title={`Who's Going (${String(entries.length)})`} className="self-start">
      <p className="text-xs text-muted-foreground">{signUpNote(event)}</p>
      {roster.error && (
        <p role="alert" className="text-sm text-destructive">
          Who is going could not be loaded: {roster.error.message}
        </p>
      )}
      {canEdit ? <CoachRoster event={event} entries={entries} /> : <RosterList entries={entries} />}
    </Panel>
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
        <ul className="divide-y">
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

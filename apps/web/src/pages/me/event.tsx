import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Check, Pencil, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAuth } from '@/auth/auth-context.ts'
import { LinkedText } from '@/components/linked-text.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
  isMandatory,
  openForRiders,
  signUpNote,
  useAddEntry,
  useDeleteEvent,
  useEventRoster,
  useEvents,
  useRemoveEntry,
  useUpdateComment,
  type CalendarEvent,
  type EventEntry,
} from '@/data/calendar.ts'
import { useMyProfile } from '@/data/rider-contact.ts'
import {
  EventCard,
  EventDescription,
  EventHeader,
  EventLogistics,
  EventSection,
  RosterList,
} from '@/pages/calendar/event.tsx'
import { useInEventDrawer } from '@/pages/calendar/event-drawer-context.ts'

// One event in the rider portal (TODO 13.5, KB §12): the same details as
// staff see, with her own sign-up first. The database enforces the rules
// too: her own entry only, while the event is open.

const COMMENT_MAX = 300

const control =
  'w-full rounded-xl border bg-transparent px-3 py-2 text-sm placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50'

export function RiderEventPage({ eventId }: { eventId: string }) {
  const { state } = useAuth()
  const athleteId = state.status === 'rider' ? state.athleteId : null
  const events = useEvents()
  const roster = useEventRoster()
  const event = events.data?.find((e) => e.id === eventId)
  const entries = (roster.data ?? []).filter((r) => r.eventId === eventId)
  const mine = entries.find((e) => e.athleteId === athleteId)
  const inDrawer = useInEventDrawer()

  return (
    <section aria-labelledby="page-title" className="space-y-4">
      {!inDrawer && (
        <Link
          to="/me/calendar"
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
      {event && athleteId && (
        <>
          <EventHeader
            event={event}
            actions={
              !event.teamEvent &&
              event.proposedBy === athleteId && <OwnEventActions event={event} />
            }
          />
          {event.takesSignUps && roster.data && (
            <EventCard>
              <SignUpPanel event={event} athleteId={athleteId} mine={mine} />
            </EventCard>
          )}
          <EventCard>
            <EventDescription event={event} />
            <EventLogistics event={event} />
            <EventSection title={`Who's Going (${String(entries.length)})`}>
              {!event.takesSignUps && (
                <p className="text-sm text-muted-foreground">
                  No sign-up needed: this event is for everyone.
                </p>
              )}
              {(event.takesSignUps || entries.length > 0) && <RosterList entries={entries} />}
            </EventSection>
          </EventCard>
        </>
      )}
    </section>
  )
}

/** Her own athlete event: she edits or deletes it (TODO 13.8). */
function OwnEventActions({ event }: { event: CalendarEvent }) {
  const remove = useDeleteEvent()
  const navigate = useNavigate()
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Button variant="outline" asChild>
          <Link to="/me/calendar/$eventId/edit" params={{ eventId: event.id }}>
            <Pencil aria-hidden="true" />
            Edit
          </Link>
        </Button>
        <Button
          variant="outline"
          disabled={remove.isPending}
          onClick={() => {
            const sure = window.confirm(
              `Delete ${event.title}? Teammates' sign-ups and comments are deleted too. To keep them, set it to Cancelled instead.`,
            )
            if (!sure) return
            remove.mutate(event.id, {
              onSuccess: () => {
                void navigate({ to: '/me/calendar' })
              },
            })
          }}
        >
          <Trash2 aria-hidden="true" />
          Delete
        </Button>
      </div>
      {remove.error && (
        <p role="alert" className="text-sm text-destructive">
          {remove.error.message}
        </p>
      )}
    </div>
  )
}

function SignUpPanel({
  event,
  athleteId,
  mine,
}: {
  event: CalendarEvent
  athleteId: string
  mine: EventEntry | undefined
}) {
  const { data: profile } = useMyProfile()
  const add = useAddEntry()
  const remove = useRemoveEntry()
  const update = useUpdateComment()
  const [comment, setComment] = useState(mine?.comment ?? '')
  const [saved, setSaved] = useState(false)
  const open = openForRiders(event)
  const busy = add.isPending || remove.isPending || update.isPending
  const error = add.error ?? remove.error ?? update.error
  const text = comment.trim() === '' ? null : comment.trim()

  function signUp(e: FormEvent) {
    e.preventDefault()
    setSaved(false)
    add.mutate({
      eventId: event.id,
      athleteId,
      name: profile?.name ?? '',
      comment: text,
    })
  }

  function saveComment(e: FormEvent) {
    e.preventDefault()
    setSaved(false)
    update.mutate(
      { eventId: event.id, athleteId, comment: text },
      {
        onSuccess: () => {
          setSaved(true)
        },
      },
    )
  }

  function withdraw() {
    const sure = window.confirm(`Withdraw from ${event.title}?`)
    if (!sure) return
    setSaved(false)
    remove.mutate(
      { eventId: event.id, athleteId },
      {
        onSuccess: () => {
          setComment('')
        },
      },
    )
  }

  const commentField = (
    <label className="block space-y-1">
      <span className="text-xs text-muted-foreground">Comment for the team (optional)</span>
      <textarea
        rows={2}
        placeholder="e.g. 1 free seat in my car from Leipzig"
        maxLength={COMMENT_MAX}
        value={comment}
        onChange={(e) => {
          setSaved(false)
          setComment(e.target.value)
        }}
        className={control}
      />
    </label>
  )

  return (
    <EventSection title="Your Sign-Up">
      <p className="text-sm text-muted-foreground">
        {isMandatory(event) && 'Every rider is expected. '}
        {signUpNote(event, undefined, 'You')}
      </p>

      {mine ? (
        <>
          <p className="flex items-center gap-2 text-sm font-medium text-primary">
            <Check className="size-4" aria-hidden="true" />
            You are going.
          </p>
          {open ? (
            <form onSubmit={saveComment} className="space-y-2" aria-label="Your comment">
              {commentField}
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" size="sm" variant="outline" disabled={busy}>
                  Save Comment
                </Button>
                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={withdraw}>
                  Withdraw
                </Button>
                {saved && (
                  <span role="status" className="text-xs text-muted-foreground">
                    Saved.
                  </span>
                )}
              </div>
            </form>
          ) : (
            <>
              {mine.comment && <LinkedText text={mine.comment} className="text-muted-foreground" />}
              <p className="text-sm text-muted-foreground">
                To change your sign-up now, ask the coach.
              </p>
            </>
          )}
        </>
      ) : open ? (
        <form onSubmit={signUp} className="space-y-2" aria-label="Sign up">
          {commentField}
          <Button type="submit" className="h-11 rounded-xl px-5" disabled={busy}>
            {add.isPending ? 'Signing Up…' : 'Sign Up'}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">You are not on the list for this event.</p>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
    </EventSection>
  )
}

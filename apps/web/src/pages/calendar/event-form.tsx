import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button.tsx'
import {
  defaultTakesSignUps,
  LOGISTICS,
  EVENT_KIND_LABELS,
  EVENT_KINDS,
  useEvents,
  useSaveEvent,
  type CalendarEvent,
  type EventInput,
  type EventKind,
} from '@/data/calendar.ts'
import { eventSchema } from '@/data/calendar-schema.ts'
import { cn } from '@/lib/utils.ts'
import { Panel } from '@/pages/rider/panels.tsx'

// Create or edit an event (TODO 13.3, KB §12). Coach only; the database
// refuses anyone else too. The limits match the `events` table.

const control =
  'w-full rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 aria-invalid:border-destructive'

type Draft = Omit<Record<keyof EventInput, string>, 'takesSignUps'> & { takesSignUps: boolean }
type Errors = Partial<Record<keyof EventInput, string>>

function toDraft(event: CalendarEvent | undefined): Draft {
  const kind: EventKind = event?.kind ?? 'race'
  return {
    kind,
    title: event?.title ?? '',
    startDate: event?.startDate ?? '',
    endDate: event?.endDate ?? '',
    location: event?.location ?? '',
    country: event?.country ?? '',
    raceCategory: event?.raceCategory ?? '',
    website: event?.website ?? '',
    status: event?.status ?? 'planned',
    description: event?.description ?? '',
    takesSignUps: event?.takesSignUps ?? defaultTakesSignUps(kind),
    hotel: event?.hotel ?? '',
    travel: event?.travel ?? '',
    schedule: event?.schedule ?? '',
    otherInfo: event?.otherInfo ?? '',
  }
}

export function EventFormPage({ eventId, canEdit }: { eventId?: string; canEdit: boolean }) {
  const events = useEvents()
  const event = eventId ? events.data?.find((e) => e.id === eventId) : undefined

  const back = eventId ? (
    <Link
      to="/calendar/$eventId"
      params={{ eventId }}
      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Back to the Event
    </Link>
  ) : (
    <Link
      to="/calendar"
      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Calendar
    </Link>
  )

  return (
    <section aria-labelledby="page-title" className="space-y-4">
      {back}
      <h1 id="page-title" className="text-2xl font-semibold">
        {eventId ? 'Edit Event' : 'New Event'}
      </h1>
      {!canEdit ? (
        <p className="text-sm text-muted-foreground">Only the coach can create and edit events.</p>
      ) : eventId && events.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the event…
        </p>
      ) : eventId && !event ? (
        <p className="text-sm text-muted-foreground">
          This event does not exist any more. It may have been deleted.
        </p>
      ) : (
        <EventForm key={event?.id ?? 'new'} event={event} />
      )}
    </section>
  )
}

function Field({
  id,
  label,
  error,
  hint,
  children,
  className,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('space-y-1', className)}>
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

function EventForm({ event }: { event: CalendarEvent | undefined }) {
  const save = useSaveEvent()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Draft>(() => toDraft(event))
  const [signUpsTouched, setSignUpsTouched] = useState(event !== undefined)
  const [errors, setErrors] = useState<Errors>({})

  const set = (key: Exclude<keyof Draft, 'takesSignUps'>, value: string) => {
    setDraft((d) => ({ ...d, [key]: value }))
  }

  // id, aria-invalid and aria-describedby for a field.
  const a11y = (key: keyof EventInput) => ({
    id: `event-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `event-${key}-error` : undefined,
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = eventSchema.safeParse(draft)
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof EventInput | undefined
        if (key && !next[key]) next[key] = issue.message
      }
      setErrors(next)
      return
    }
    setErrors({})
    save.mutate(
      { id: event?.id, input: parsed.data },
      {
        onSuccess: (id) => {
          void navigate({ to: '/calendar/$eventId', params: { eventId: id } })
        },
      },
    )
  }

  const input = (key: Exclude<keyof EventInput, 'takesSignUps'>, type = 'text') => (
    <input
      {...a11y(key)}
      type={type}
      value={draft[key]}
      onChange={(e) => {
        set(key, e.target.value)
      }}
      className={cn(control, 'h-8')}
    />
  )

  const textarea = (
    key: Exclude<keyof EventInput, 'takesSignUps'>,
    rows: number,
    placeholder?: string,
  ) => (
    <textarea
      {...a11y(key)}
      rows={rows}
      placeholder={placeholder}
      value={draft[key]}
      onChange={(e) => {
        set(key, e.target.value)
      }}
      className={cn(control, 'py-1.5')}
    />
  )

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-label="Event">
      <Panel title="Event">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="event-kind" label="Kind" error={errors.kind}>
            <select
              {...a11y('kind')}
              value={draft.kind}
              onChange={(e) => {
                const kind = e.target.value as EventKind
                setDraft((d) => ({
                  ...d,
                  kind,
                  takesSignUps: signUpsTouched ? d.takesSignUps : defaultTakesSignUps(kind),
                }))
              }}
              className={cn(control, 'h-8')}
            >
              {EVENT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {EVENT_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field id="event-title" label="Title" error={errors.title} className="lg:col-span-3">
            {input('title')}
          </Field>
          <Field id="event-startDate" label="Start Date" error={errors.startDate}>
            {input('startDate', 'date')}
          </Field>
          <Field id="event-endDate" label="End Date" error={errors.endDate}>
            {input('endDate', 'date')}
          </Field>
          <Field id="event-location" label="Location" error={errors.location}>
            {input('location')}
          </Field>
          <Field id="event-country" label="Country" error={errors.country}>
            {input('country')}
          </Field>
          {draft.kind === 'race' && (
            <Field
              id="event-raceCategory"
              label="Race Category"
              error={errors.raceCategory}
              hint="UCI class, e.g. 1.2 or 2.1"
            >
              {input('raceCategory')}
            </Field>
          )}
          <Field
            id="event-website"
            label="Website"
            error={errors.website}
            className={draft.kind === 'race' ? 'lg:col-span-2' : 'lg:col-span-3'}
          >
            {input('website', 'url')}
          </Field>
          {event && (
            <Field id="event-status" label="Status" error={errors.status}>
              <select
                {...a11y('status')}
                value={draft.status}
                onChange={(e) => {
                  set('status', e.target.value)
                }}
                className={cn(control, 'h-8')}
              >
                <option value="planned">Planned</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </Field>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.takesSignUps}
            onChange={(e) => {
              setSignUpsTouched(true)
              setDraft((d) => ({ ...d, takesSignUps: e.target.checked }))
            }}
            className="size-4 accent-primary"
          />
          Riders sign up for this event
          <span className="text-xs text-muted-foreground">
            (until the day before it starts; leave off when everyone attends)
          </span>
        </label>
      </Panel>

      <Panel title="Description">
        <Field id="event-description" label="Description" error={errors.description}>
          {textarea(
            'description',
            6,
            'What the event is, what to bring, what to expect. Links become clickable.',
          )}
        </Field>
      </Panel>

      <Panel title="Logistics">
        <p className="text-xs text-muted-foreground">
          Every rider can read these. Line breaks are kept and links become clickable.
        </p>
        <div className="grid gap-3 lg:grid-cols-2">
          {LOGISTICS.map((s) => (
            <Field key={s.key} id={`event-${s.key}`} label={s.label} error={errors[s.key]}>
              {textarea(s.key, 5)}
            </Field>
          ))}
        </div>
      </Panel>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : event ? 'Save Changes' : 'Create Event'}
        </Button>
        {Object.keys(errors).length > 0 && (
          <p role="alert" className="text-sm text-destructive">
            Check the highlighted fields.
          </p>
        )}
        {save.error && (
          <p role="alert" className="text-sm text-destructive">
            {save.error.message}
          </p>
        )}
      </div>
    </form>
  )
}

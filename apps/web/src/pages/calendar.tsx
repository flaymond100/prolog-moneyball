import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Check, ChevronLeft, ChevronRight, Plus, Star, UserRound } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge.tsx'
import {
  EVENT_KIND_LABELS,
  EVENT_KIND_PLURALS,
  formatDateRange,
  isMandatory,
  leipzigToday,
  openForRiders,
  useAddEntry,
  useEventProposers,
  useEventRoster,
  useEvents,
  useRemoveEntry,
  type CalendarEvent,
  type EventKind,
} from '@/data/calendar.ts'
import {
  buildCalendarView,
  clearFilters,
  dateTile,
  eventCount,
  filtersFromSearch,
  hasActiveFilters,
  monthName,
  parseCalendarSearch,
  searchFromFilters,
  seriesOf,
  shortMonthName,
  type CalendarFilters,
  type CalendarView,
  type StripMonth,
} from '@/data/calendar-filters.ts'
import { useMyProfile } from '@/data/rider-contact.ts'
import { cn } from '@/lib/utils.ts'

// Calendar (TODO 13.3, KB §12), variant C "Season strip" (21 December 2026):
// a 12-month strip that shows where events fall and filters by month, filters
// that combine with live counts, and one panel of events grouped by month. A
// coloured date tile marks mandatory events, and the word Mandatory is always
// in the row. The rules live in `data/calendar-filters.ts`; the tab, year and
// filters in the URL. The rider portal (13.5) shows the same view, with Join.

export interface EventHref {
  to: '/calendar/$eventId' | '/me/calendar/$eventId'
  params: { eventId: string }
}

export interface CalendarAction {
  to: '/calendar/new' | '/me/calendar/new'
  label: string
}

export function CalendarPage({ canEdit }: { canEdit: boolean }) {
  return (
    <section aria-labelledby="page-title">
      <EventList
        eventHref={(id) => ({ to: '/calendar/$eventId', params: { eventId: id } })}
        action={canEdit ? { to: '/calendar/new', label: 'New Event' } : undefined}
      />
    </section>
  )
}

/** The tab, year and filters, read from and written to the URL query. */
function useCalendarFilters(riderPortal: boolean) {
  const raw = useSearch({ strict: false })
  const navigate = useNavigate()
  const filters = filtersFromSearch(parseCalendarSearch(raw))
  // "Going" exists only in the rider portal.
  if (!riderPortal) filters.going = false
  const set = (next: CalendarFilters) => {
    void navigate({ to: '.', search: searchFromFilters(next), replace: true })
  }
  return [filters, set] as const
}

const FOCUS = 'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'

export function EventList({
  eventHref,
  ownAthleteId,
  action,
}: {
  eventHref: (id: string) => EventHref
  /** In the rider portal: her events, the Going filter and the Join buttons. */
  ownAthleteId?: string
  action?: CalendarAction
}) {
  const events = useEvents()
  const roster = useEventRoster()
  const proposers = useEventProposers()
  const [filters, setFilters] = useCalendarFilters(ownAthleteId !== undefined)
  const filterGroup = useRef<HTMLDivElement>(null)

  if (events.isPending || events.error) {
    return (
      <div className="mx-auto max-w-[1120px] space-y-4">
        <h1 id="page-title" className="text-[25px] font-semibold">
          Calendar
        </h1>
        {events.error ? (
          <p role="alert" className="text-sm text-destructive">
            The calendar could not be loaded: {events.error.message}
          </p>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Loading the calendar…
          </p>
        )}
      </div>
    )
  }

  const entries = roster.data ?? []
  const mine = new Set(entries.filter((r) => r.athleteId === ownAthleteId).map((r) => r.eventId))
  const goingCount = new Map<string, number>()
  for (const r of entries) goingCount.set(r.eventId, (goingCount.get(r.eventId) ?? 0) + 1)

  const view = buildCalendarView(events.data, filters, { today: leipzigToday(), going: mine })
  const active = hasActiveFilters(filters)
  const update = (patch: Partial<CalendarFilters>) => {
    setFilters({ ...filters, ...patch })
  }

  return (
    <div className="@container mx-auto max-w-[1120px]">
      <div className="calendar-layout">
        <div className="flex min-w-0 items-center gap-1 [grid-area:title]">
          <h1
            id="page-title"
            className="text-[25px] leading-tight font-semibold @min-[960px]:text-[30px]"
          >
            Calendar {view.year}
          </h1>
          {view.multiYear && (
            <YearButtons
              view={view}
              onYear={(year) => {
                update({ year, month: undefined })
              }}
            />
          )}
        </div>

        <div
          role="group"
          aria-label="Upcoming or past"
          className="inline-flex h-11 justify-self-start rounded-xl bg-input p-1 [grid-area:when] @min-[960px]:h-10"
        >
          {(['upcoming', 'past'] as const).map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={filters.when === w}
              onClick={() => {
                update({ when: w, year: undefined, month: undefined })
              }}
              className={cn(
                'rounded-[9px] px-4 text-sm font-medium',
                FOCUS,
                filters.when === w
                  ? 'bg-popover text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {w === 'upcoming' ? 'Upcoming' : 'Past'}
            </button>
          ))}
        </div>

        {action && (
          <Link
            to={action.to}
            className={cn(
              'inline-flex size-11 items-center justify-center gap-2 justify-self-end rounded-xl bg-primary text-sm font-medium text-primary-foreground transition-colors [grid-area:action] hover:bg-primary/90 @min-[960px]:h-10 @min-[960px]:w-auto @min-[960px]:px-4',
              FOCUS,
            )}
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="sr-only @min-[960px]:not-sr-only">{action.label}</span>
          </Link>
        )}

        <SeasonStrip
          view={view}
          selected={filters.month}
          onMonth={(month) => {
            update({ month: filters.month === month ? undefined : month })
          }}
        />

        <div
          ref={filterGroup}
          role="group"
          aria-label="Filters"
          className="-mx-1 flex min-w-0 items-center gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none] [grid-area:filters] @min-[960px]:flex-wrap @min-[960px]:overflow-visible"
        >
          <FilterButton
            label="Mandatory"
            count={view.counts.mandatory}
            pressed={filters.mandatory}
            onClick={() => {
              update({ mandatory: !filters.mandatory })
            }}
            marker={<span className="size-2.5 rounded-[3px] bg-dot-mandatory" aria-hidden="true" />}
          />
          {view.series.map((s) => (
            <FilterButton
              key={s}
              label={s}
              count={view.counts.series[s] ?? 0}
              pressed={filters.series.includes(s)}
              onClick={() => {
                update({
                  series: filters.series.includes(s)
                    ? filters.series.filter((x) => x !== s)
                    : [...filters.series, s],
                })
              }}
            />
          ))}
          <FilterButton
            label="Rider-Organised"
            count={view.counts.riderOrganised}
            pressed={filters.riderOrganised}
            onClick={() => {
              update({ riderOrganised: !filters.riderOrganised })
            }}
          />
          {ownAthleteId !== undefined && (
            <FilterButton
              label="Going"
              count={view.counts.going}
              pressed={filters.going}
              onClick={() => {
                update({ going: !filters.going })
              }}
            />
          )}
          {view.kinds.length > 1 && (
            <>
              <label htmlFor="calendar-kind" className="sr-only">
                Kind
              </label>
              <select
                id="calendar-kind"
                value={filters.kind ?? 'all'}
                onChange={(e) => {
                  const kind = e.target.value
                  update({ kind: kind === 'all' ? undefined : (kind as EventKind) })
                }}
                className={cn(
                  'h-11 shrink-0 rounded-xl bg-card px-3 text-sm @min-[960px]:h-10',
                  FOCUS,
                )}
              >
                <option value="all">All kinds</option>
                {view.kinds.map((k) => (
                  <option key={k} value={k}>
                    {EVENT_KIND_PLURALS[k]}
                  </option>
                ))}
              </select>
            </>
          )}
          {active && (
            <button
              type="button"
              onClick={() => {
                setFilters(clearFilters(filters))
                // Clear goes away: keep focus in the filters.
                filterGroup.current?.querySelector('button')?.focus()
              }}
              className={cn(
                'h-11 shrink-0 rounded-xl px-3 text-sm font-medium text-primary hover:bg-accent @min-[960px]:h-10',
                FOCUS,
              )}
            >
              Clear
            </button>
          )}
        </div>

        <p
          aria-live="polite"
          // Level with the first row of filters when they wrap.
          className="justify-self-end text-sm whitespace-nowrap text-muted-foreground tabular-nums [grid-area:count] @min-[960px]:flex @min-[960px]:h-10 @min-[960px]:items-center @min-[960px]:self-start @min-[960px]:mt-1"
        >
          {eventCount(view.shown.length)}
        </p>

        <div className="rounded-[22px] border bg-card px-4 shadow-card [grid-area:list] @min-[960px]:px-6">
          {view.shown.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              {view.tabTotal === 0
                ? filters.when === 'upcoming'
                  ? 'No upcoming events yet.'
                  : 'No past events yet.'
                : 'No events match these filters.'}
            </p>
          ) : (
            view.groups.map((group) => (
              <MonthSection key={group.month} month={group.month}>
                {group.events.map((event) => (
                  <EventRow
                    key={event.id}
                    event={event}
                    href={eventHref(event.id)}
                    going={event.takesSignUps ? (goingCount.get(event.id) ?? 0) : undefined}
                    proposer={proposers.data?.get(event.id)}
                    join={
                      ownAthleteId !== undefined ? (
                        <JoinButton
                          event={event}
                          athleteId={ownAthleteId}
                          going={mine.has(event.id)}
                        />
                      ) : undefined
                    }
                  />
                ))}
              </MonthSection>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

function YearButtons({ view, onYear }: { view: CalendarView; onYear: (year: number) => void }) {
  const steps = [
    { year: view.prevYear, label: 'Previous Year', Icon: ChevronLeft },
    { year: view.nextYear, label: 'Next Year', Icon: ChevronRight },
  ]
  return (
    <div role="group" aria-label="Year" className="flex">
      {steps.map(({ year, label, Icon }) => (
        <button
          key={label}
          type="button"
          // aria-disabled, not disabled: focus stays here at the first or last year.
          aria-disabled={year === undefined}
          aria-label={year === undefined ? label : `${label}, ${String(year)}`}
          onClick={() => {
            if (year !== undefined) onYear(year)
          }}
          className={cn(
            'inline-flex size-11 items-center justify-center rounded-xl text-foreground hover:bg-accent aria-disabled:text-muted-foreground/50 aria-disabled:hover:bg-transparent @min-[960px]:size-10',
            FOCUS,
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}

const MAX_DOTS = 4

function SeasonStrip({
  view,
  selected,
  onMonth,
}: {
  view: CalendarView
  selected?: number
  onMonth: (month: number) => void
}) {
  return (
    <div
      role="group"
      aria-label={`Months of ${String(view.year)}`}
      className="grid grid-cols-6 gap-1 rounded-[18px] border bg-card p-2 shadow-card [grid-area:strip] @min-[960px]:grid-cols-12"
    >
      {view.strip.map((m) => (
        <MonthButton
          key={m.month}
          month={m}
          year={view.year}
          selected={selected === m.month}
          onClick={() => {
            onMonth(m.month)
          }}
        />
      ))}
    </div>
  )
}

function MonthButton({
  month,
  year,
  selected,
  onClick,
}: {
  month: StripMonth
  year: number
  selected: boolean
  onClick: () => void
}) {
  const n = month.events.length
  // aria-disabled keeps focus on a month that empties when it is turned off.
  const disabled = n === 0 && !selected
  const extra = n - MAX_DOTS
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-disabled={disabled}
      aria-label={`${monthName(month.month)} ${String(year)}, ${eventCount(n)}`}
      onClick={() => {
        if (!disabled) onClick()
      }}
      className={cn(
        'flex h-[50px] flex-col items-center justify-center gap-1.5 rounded-xl text-sm @min-[960px]:h-[58px]',
        FOCUS,
        selected
          ? 'bg-selected font-semibold text-selected-foreground'
          : disabled
            ? 'cursor-default text-muted-foreground/70'
            : 'font-semibold text-foreground hover:bg-accent',
      )}
    >
      <span aria-hidden="true">{shortMonthName(month.month)}</span>
      <span className="flex h-2 items-center gap-1" aria-hidden="true">
        {month.events.slice(0, MAX_DOTS).map((e) => (
          <span
            key={e.id}
            className={cn(
              'size-2 rounded-[3px]',
              isMandatory(e)
                ? 'bg-dot-mandatory'
                : selected
                  ? 'bg-dot-optional-selected'
                  : 'bg-dot-optional',
            )}
          />
        ))}
        {extra > 0 && <span className="text-xs leading-none">+{extra}</span>}
      </span>
    </button>
  )
}

function FilterButton({
  label,
  count,
  pressed,
  onClick,
  marker,
}: {
  label: string
  count: number
  pressed: boolean
  onClick: () => void
  marker?: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'inline-flex h-11 shrink-0 items-center gap-2 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap transition-colors @min-[960px]:h-10',
        FOCUS,
        pressed
          ? 'bg-selected text-selected-foreground'
          : 'bg-card text-foreground hover:bg-accent',
      )}
    >
      {marker}
      {label}{' '}
      <span
        className={cn(
          'tabular-nums',
          pressed ? 'text-selected-foreground/75' : 'text-muted-foreground',
        )}
      >
        {count}
      </span>
    </button>
  )
}

function MonthSection({ month, children }: { month: number; children: React.ReactNode }) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="grid gap-2 border-t py-4 first:border-t-0 @min-[960px]:grid-cols-[92px_minmax(0,1fr)] @min-[960px]:gap-0"
    >
      <h2 id={id} className="text-sm font-semibold @min-[960px]:pt-[18px]">
        {monthName(month)}
      </h2>
      <ul className="space-y-1">{children}</ul>
    </section>
  )
}

function EventRow({
  event,
  href,
  going,
  proposer,
  join,
}: {
  event: CalendarEvent
  href: EventHref
  /** Riders going; undefined for an event that takes no sign-ups. */
  going?: number
  proposer?: string
  join?: React.ReactNode
}) {
  const mandatory = isMandatory(event)
  const series = seriesOf(event)
  const kind = EVENT_KIND_LABELS[event.kind]
  const tile = dateTile(event.startDate, event.endDate)
  const place = [event.location, event.country].filter(Boolean).join(', ')
  const cancelled = event.status === 'cancelled'
  const goingText = going === undefined ? null : `${String(going)} going`

  const lead = mandatory ? (
    <span className="font-semibold text-mandatory">Mandatory</span>
  ) : !event.teamEvent ? (
    <span>{proposer ? `Rider-organised by ${proposer}` : 'Rider-organised'}</span>
  ) : null
  const meta = (...parts: React.ReactNode[]) => {
    const shown = parts.filter((p) => p !== null && p !== undefined && p !== '')
    return shown.map((p, i) => (
      <span key={i}>
        {i > 0 && ' · '}
        {p}
      </span>
    ))
  }
  const cancelledText = cancelled ? 'Cancelled' : null
  const wideMeta = meta(lead, series ? `${series} ${kind.toLowerCase()}` : kind, cancelledText)
  const compactFirst = meta(lead, series, cancelledText)
  const compactSecond = meta(kind, goingText)

  return (
    <li
      className={cn(
        'relative -mx-2 grid items-center gap-x-3 rounded-[14px] px-2 py-1.5 has-[a:hover]:bg-accent/60',
        'grid-cols-[64px_minmax(0,1fr)_auto] @min-[960px]:gap-x-4',
        join
          ? '@min-[960px]:grid-cols-[64px_minmax(0,1.4fr)_minmax(0,1fr)_5.5rem_7rem]'
          : '@min-[960px]:grid-cols-[64px_minmax(0,1.4fr)_minmax(0,1fr)_5.5rem]',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex h-14 w-16 flex-col items-center justify-center rounded-[14px] leading-tight',
          mandatory
            ? 'bg-mandatory-tile text-mandatory-tile-foreground'
            : 'bg-secondary text-foreground',
        )}
      >
        <span className="text-[18px] font-semibold tracking-tight whitespace-nowrap tabular-nums">
          {tile.day}
        </span>
        <span
          className={cn(
            'text-xs whitespace-nowrap',
            mandatory ? 'text-mandatory-tile-ink' : 'text-muted-foreground',
          )}
        >
          {tile.weekday}
        </span>
      </span>

      <div className="min-w-0">
        <Link
          {...href}
          search={true}
          className={cn(
            'line-clamp-2 text-base font-semibold break-words outline-none after:absolute after:inset-0 after:rounded-[14px] focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50 @min-[960px]:line-clamp-1 @min-[960px]:text-[17px]',
            cancelled && 'line-through opacity-70',
          )}
        >
          {event.title}
          <span className="sr-only">, {formatDateRange(event.startDate, event.endDate)}</span>
        </Link>
        <p className="hidden truncate text-sm text-muted-foreground @min-[960px]:block">
          {wideMeta}
        </p>
        <div className="text-sm text-muted-foreground @min-[960px]:hidden">
          {compactFirst.length > 0 && <p>{compactFirst}</p>}
          <p className="truncate">{compactSecond}</p>
        </div>
      </div>

      <span className="hidden truncate text-sm text-muted-foreground @min-[960px]:block">
        {place}
      </span>
      <span className="hidden text-right text-sm text-muted-foreground tabular-nums @min-[960px]:block">
        {goingText}
      </span>
      {join}
    </li>
  )
}

/**
 * The rider's one-tap sign-up from the list (KB §12): the same action and rules
 * as Sign Up on the event page, without a comment. Shows the change at once and
 * rolls it back if the database refuses it.
 */
function JoinButton({
  event,
  athleteId,
  going,
}: {
  event: CalendarEvent
  athleteId: string
  going: boolean
}) {
  const { data: profile } = useMyProfile()
  const add = useAddEntry()
  const remove = useRemoveEntry()
  const [optimistic, setOptimistic] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const shown = optimistic ?? going
  const pending = add.isPending || remove.isPending
  const open = openForRiders(event)

  if (!event.takesSignUps || (!open && !shown)) return <span aria-hidden="true" />
  if (!open) {
    // Closed: she is on the list and only the coach can change it now.
    return (
      <span className="inline-flex h-11 items-center justify-center gap-1.5 justify-self-end text-sm font-semibold text-primary @min-[960px]:h-10">
        <Check className="size-4" aria-hidden="true" />
        Going
      </span>
    )
  }

  const callbacks = {
    onSuccess: () => {
      setOptimistic(null)
    },
    onError: (e: Error) => {
      setOptimistic(null)
      setError(e.message)
    },
  }

  function toggle() {
    if (pending) return
    setError(null)
    if (shown) {
      if (!window.confirm(`Withdraw from ${event.title}?`)) return
      setOptimistic(false)
      remove.mutate({ eventId: event.id, athleteId }, callbacks)
    } else {
      setOptimistic(true)
      add.mutate(
        { eventId: event.id, athleteId, name: profile?.name ?? '', comment: null },
        callbacks,
      )
    }
  }

  return (
    <>
      <button
        type="button"
        aria-pressed={shown}
        aria-busy={pending}
        onClick={toggle}
        className={cn(
          'relative z-10 inline-flex h-11 min-w-[4.5rem] items-center justify-center gap-1.5 justify-self-end rounded-xl px-3.5 text-sm font-semibold transition-colors @min-[960px]:h-10 @min-[960px]:w-full',
          FOCUS,
          shown
            ? 'bg-primary text-primary-foreground hover:bg-primary/90'
            : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
          pending && 'cursor-progress opacity-70',
        )}
      >
        {shown && <Check className="size-4" aria-hidden="true" />}
        {shown ? 'Going' : 'Join'}{' '}
        <span className="sr-only">{shown ? `to ${event.title}` : event.title}</span>
      </button>
      {error && (
        <p role="alert" className="col-span-full pt-1 text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  )
}

/** Mandatory and Athlete Event tags, for the event page. */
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

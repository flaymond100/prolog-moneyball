import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Enums } from '@prolog/types'
import { MOCK_RIDERS } from '@/data/mock/riders.ts'
import { formatDate } from '@/lib/format.ts'
import { supabase } from '@/lib/supabase.ts'

// The team calendar (TODO 13.2–13.5, KB §12): events with a description and
// logistics, and who is going. Staff pages and the rider portal read and
// write through here. Without Supabase (dev build, unit tests) a few
// fictional events live in memory for the session.

export type EventKind = Enums<'event_kind'>
export type EventStatus = Enums<'event_status'>

export const EVENT_KINDS: readonly EventKind[] = ['race', 'training_camp', 'meeting', 'other']

export const EVENT_KIND_LABELS: Record<EventKind, string> = {
  race: 'Race',
  training_camp: 'Training Camp',
  meeting: 'Meeting',
  other: 'Other',
}

export const EVENT_KIND_PLURALS: Record<EventKind, string> = {
  race: 'Races',
  training_camp: 'Training Camps',
  meeting: 'Meetings',
  other: 'Other',
}

/** Riders sign up by default for races and camps; meetings expect everyone. */
export function defaultTakesSignUps(kind: EventKind): boolean {
  return kind === 'race' || kind === 'training_camp'
}

export interface EventInput {
  kind: EventKind
  title: string
  startDate: string
  endDate: string
  location: string | null
  country: string | null
  raceCategory: string | null
  website: string | null
  status: EventStatus
  description: string | null
  takesSignUps: boolean
  hotel: string | null
  travel: string | null
  schedule: string | null
  otherInfo: string | null
  /** Shown on the public team website (TODO 13.7, KB §11); needs a slug. */
  onWebsite: boolean
  publicSlug: string | null
  publicType: string | null
  publicFacts: string | null
  publicNote: string | null
  /** A team event every rider is expected at; highlighted (team events only). */
  mandatory: boolean
}

export interface CalendarEvent extends EventInput {
  id: string
  /** False for an athlete event a rider proposed (TODO 13.8). */
  teamEvent: boolean
  /** The rider who proposed it; kept after the coach makes it a team event. */
  proposedBy: string | null
  updatedAt: string
}

/**
 * The calendar's quick views (one tap each): everything, mandatory team
 * events, the rider's own sign-ups (rider portal), team events, or events
 * riders organise themselves (TODO 13.8).
 */
export type QuickView = 'all' | 'mandatory' | 'going' | 'team' | 'athlete'

export const QUICK_VIEW_LABELS: Record<QuickView, string> = {
  all: 'All',
  mandatory: 'Mandatory',
  going: 'Going',
  team: 'Team Events',
  athlete: 'Athlete Events',
}

/** A planned mandatory team event: drawn in amber everywhere it appears. */
export function isMandatory(event: CalendarEvent): boolean {
  return event.mandatory && event.teamEvent && event.status !== 'cancelled'
}

/** Whether an event belongs in a quick view; `going` says whether she is signed up for it. */
export function matchesView(event: CalendarEvent, view: QuickView, going = false): boolean {
  switch (view) {
    case 'all':
      return true
    case 'mandatory':
      return isMandatory(event)
    case 'going':
      return going
    case 'team':
      return event.teamEvent
    case 'athlete':
      return !event.teamEvent
  }
}

export interface EventEntry {
  eventId: string
  athleteId: string
  name: string
  avatarPath: string | null
  comment: string | null
  createdAt: string
}

// Leipzig's date --------------------------------------------------------------

const leipzigDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Today in Leipzig as `YYYY-MM-DD`, the day the database's rider rules use. */
export function leipzigToday(now: Date = new Date()): string {
  return leipzigDate.format(now)
}

/** Mirrors `event_open_for_riders()`: planned, takes sign-ups, starts after today. */
export function openForRiders(event: CalendarEvent, today: string = leipzigToday()): boolean {
  return event.status === 'planned' && event.takesSignUps && event.startDate > today
}

/** An event is past once its last day is before today. */
export function isPast(event: CalendarEvent, today: string = leipzigToday()): boolean {
  return event.endDate < today
}

// Mock calendar -----------------------------------------------------------------

function inDays(days: number): string {
  const d = new Date(`${leipzigToday()}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function mockEvent(
  id: string,
  input: Partial<Omit<CalendarEvent, 'id' | 'updatedAt'>> & Pick<EventInput, 'kind' | 'title'>,
) {
  const startDate = input.startDate ?? inDays(14)
  return {
    location: null,
    country: null,
    raceCategory: null,
    website: null,
    status: 'planned' as const,
    description: null,
    takesSignUps: defaultTakesSignUps(input.kind),
    hotel: null,
    travel: null,
    schedule: null,
    otherInfo: null,
    onWebsite: false,
    publicSlug: null,
    publicType: null,
    publicFacts: null,
    publicNote: null,
    mandatory: false,
    teamEvent: true,
    proposedBy: null,
    endDate: startDate,
    ...input,
    startDate,
    id,
    updatedAt: new Date().toISOString(),
  } satisfies CalendarEvent
}

function initialMockEvents(): CalendarEvent[] {
  return [
    mockEvent('mock-camp', {
      kind: 'training_camp',
      title: 'Winter Camp (Mock)',
      startDate: inDays(20),
      endDate: inDays(30),
      location: 'Calpe',
      country: 'Spain',
      description:
        'Base block before the season: long endurance days, two threshold sessions a week.\nBring winter and summer kit.',
      hotel: 'Hotel Bahía (Mock), Avenida del Mar 1, Calpe\nhttps://example.com/hotel',
      travel:
        'Fly BER → ALC on the first day; the team van collects everyone at 14:00.\nReturn flights on the last day after breakfast.',
      schedule: 'Day 1: arrival and bike check.\nDays 2–10: training.\nDay 11: travel home.',
    }),
    mockEvent('mock-race', {
      kind: 'race',
      title: 'Leipzig Kriterium (Mock)',
      startDate: inDays(45),
      location: 'Leipzig',
      country: 'Germany',
      raceCategory: '1.2',
      mandatory: true,
      website: 'https://example.com/race',
      description:
        'Flat 1.2 kilometre circuit, 40 laps. Team meeting at the bus 90 minutes before.',
      travel: 'Meet at the service course at 08:00; the van leaves at 08:30.',
    }),
    mockEvent('mock-meeting', {
      kind: 'meeting',
      title: 'Season Kick-Off (Mock)',
      startDate: inDays(7),
      location: 'Service course, Leipzig',
      description: 'Kit fitting, photos and the season plan. Everyone attends.',
    }),
    mockEvent('mock-athlete', {
      kind: 'other',
      title: 'Gravel Weekend (Mock)',
      startDate: inDays(25),
      endDate: inDays(26),
      location: 'Harz',
      country: 'Germany',
      teamEvent: false,
      proposedBy: MOCK_RIDERS[1]?.id ?? null,
      description: 'Two easy gravel days in the Harz. Who is in? I can take two bikes on the car.',
    }),
    mockEvent('mock-past', {
      kind: 'race',
      title: 'Autumn Classic (Mock)',
      startDate: inDays(-30),
      location: 'Halle',
      country: 'Germany',
    }),
  ]
}

function initialMockEntries(): EventEntry[] {
  const [first, second] = MOCK_RIDERS
  const entries: EventEntry[] = []
  const now = new Date().toISOString()
  if (first) {
    entries.push(
      {
        eventId: 'mock-camp',
        athleteId: first.id,
        name: first.name,
        avatarPath: null,
        comment: null,
        createdAt: now,
      },
      {
        eventId: 'mock-past',
        athleteId: first.id,
        name: first.name,
        avatarPath: null,
        comment: null,
        createdAt: now,
      },
    )
  }
  if (second) {
    entries.push({
      eventId: 'mock-camp',
      athleteId: second.id,
      name: second.name,
      avatarPath: null,
      comment: '1 free seat in my car to the airport',
      createdAt: now,
    })
    entries.push({
      eventId: 'mock-athlete',
      athleteId: second.id,
      name: second.name,
      avatarPath: null,
      comment: 'Organising',
      createdAt: now,
    })
  }
  return entries
}

let mockEvents: CalendarEvent[] = initialMockEvents()
let mockEntries: EventEntry[] = initialMockEntries()
let mockNextId = 1

/** For tests: start again from the initial mock calendar. */
export function resetMockCalendar() {
  mockEvents = initialMockEvents()
  mockEntries = initialMockEntries()
  mockNextId = 1
}

// Reading ------------------------------------------------------------------------

const EVENT_COLUMNS =
  'id, kind, title, start_date, end_date, location, country, race_category, website, status, description, takes_sign_ups, hotel, travel, schedule, other_info, on_website, public_slug, public_type, public_facts, public_note, mandatory, team_event, proposed_by, updated_at'

async function fetchEvents(): Promise<CalendarEvent[]> {
  if (!supabase) return structuredClone(mockEvents).sort(byStart)
  const { data, error } = await supabase.from('events').select(EVENT_COLUMNS).order('start_date')
  if (error) throw new Error(`events: ${error.message}`)
  return data.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    startDate: r.start_date,
    endDate: r.end_date,
    location: r.location,
    country: r.country,
    raceCategory: r.race_category,
    website: r.website,
    status: r.status,
    description: r.description,
    takesSignUps: r.takes_sign_ups,
    hotel: r.hotel,
    travel: r.travel,
    schedule: r.schedule,
    otherInfo: r.other_info,
    onWebsite: r.on_website,
    publicSlug: r.public_slug,
    publicType: r.public_type,
    publicFacts: r.public_facts,
    publicNote: r.public_note,
    mandatory: r.mandatory,
    teamEvent: r.team_event,
    proposedBy: r.proposed_by,
    updatedAt: r.updated_at,
  }))
}

function byStart(a: CalendarEvent, b: CalendarEvent) {
  return a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title)
}

async function fetchRoster(): Promise<EventEntry[]> {
  if (!supabase) return structuredClone(mockEntries)
  const { data, error } = await supabase.rpc('event_roster')
  if (error) throw new Error(`event roster: ${error.message}`)
  return data.map((r) => ({
    eventId: r.event_id,
    athleteId: r.athlete_id,
    name: r.name,
    avatarPath: r.avatar_path,
    comment: r.comment,
    createdAt: r.created_at,
  }))
}

export function useEvents() {
  return useQuery({ queryKey: ['calendar', 'events'], queryFn: fetchEvents })
}

export function useEventRoster() {
  return useQuery({ queryKey: ['calendar', 'roster'], queryFn: fetchRoster })
}

/** Who proposed each event, by event id (riders cannot read athletes). */
async function fetchProposers(): Promise<Map<string, string>> {
  if (!supabase) {
    const names = new Map(MOCK_RIDERS.map((r) => [r.id, r.name]))
    return new Map(
      mockEvents.flatMap((e) => {
        const name = e.proposedBy ? names.get(e.proposedBy) : undefined
        return name ? [[e.id, name] as const] : []
      }),
    )
  }
  const { data, error } = await supabase.rpc('event_proposers')
  if (error) throw new Error(`event proposers: ${error.message}`)
  return new Map(data.map((r) => [r.event_id, r.name]))
}

export function useEventProposers() {
  return useQuery({ queryKey: ['calendar', 'proposers'], queryFn: fetchProposers })
}

// Writing ------------------------------------------------------------------------

function toRow(input: EventInput) {
  return {
    kind: input.kind,
    title: input.title,
    start_date: input.startDate,
    end_date: input.endDate,
    location: input.location,
    country: input.country,
    race_category: input.kind === 'race' ? input.raceCategory : null,
    website: input.website,
    status: input.status,
    description: input.description,
    takes_sign_ups: input.takesSignUps,
    hotel: input.hotel,
    travel: input.travel,
    schedule: input.schedule,
    other_info: input.otherInfo,
    on_website: input.onWebsite,
    public_slug: input.publicSlug,
    public_type: input.publicType,
    public_facts: input.publicFacts,
    public_note: input.publicNote,
    mandatory: input.mandatory,
  }
}

const DUPLICATE_SLUG = 'Another event already uses this web address. Choose a different one.'

function saveError(error: { code?: string; message: string }): Error {
  return new Error(
    error.code === '23505' ? DUPLICATE_SLUG : `The event could not be saved: ${error.message}`,
  )
}

const NOT_YOURS = 'You can only change events you proposed, and only while they are athlete events.'

export interface SaveEventArgs {
  id?: string
  input: EventInput
  /** A rider proposing an athlete event: her athlete id and name (TODO 13.8). */
  proposer?: { athleteId: string; name: string }
}

/**
 * Creates the event (no id) or updates it; returns its id. A rider's new
 * event is an athlete event, and she is signed up for it when it takes
 * sign-ups.
 */
async function saveEvent({ id, input, proposer }: SaveEventArgs): Promise<string> {
  if (!supabase) {
    const saved = { ...input, raceCategory: input.kind === 'race' ? input.raceCategory : null }
    if (
      saved.publicSlug !== null &&
      mockEvents.some((e) => e.id !== id && e.publicSlug === saved.publicSlug)
    ) {
      throw new Error(DUPLICATE_SLUG)
    }
    if (id) {
      mockEvents = mockEvents.map((e) =>
        e.id === id ? { ...e, ...saved, updatedAt: new Date().toISOString() } : e,
      )
      return id
    }
    const newId = `mock-new-${String(mockNextId++)}`
    mockEvents.push({
      ...saved,
      id: newId,
      teamEvent: !proposer,
      proposedBy: proposer?.athleteId ?? null,
      updatedAt: new Date().toISOString(),
    })
    if (proposer && input.takesSignUps) {
      mockEntries.push({
        eventId: newId,
        athleteId: proposer.athleteId,
        name: proposer.name,
        avatarPath: null,
        comment: null,
        createdAt: new Date().toISOString(),
      })
    }
    return newId
  }
  if (id) {
    const { error, count } = await supabase
      .from('events')
      .update(toRow(input), { count: 'exact' })
      .eq('id', id)
    if (error) throw saveError(error)
    // RLS hides events a rider may not change: nothing is updated.
    if (count === 0) throw new Error(NOT_YOURS)
    return id
  }
  const newId = crypto.randomUUID()
  const { error } = await supabase.from('events').insert({
    id: newId,
    ...toRow(input),
    ...(proposer ? { team_event: false, proposed_by: proposer.athleteId } : {}),
  })
  if (error) throw saveError(error)
  if (proposer && input.takesSignUps) {
    // Best effort: refused when the event starts today or earlier.
    await supabase.from('event_entries').insert({ event_id: newId, athlete_id: proposer.athleteId })
  }
  return newId
}

/** The coach makes an athlete event a team event; its sign-ups stay. */
async function promoteEvent(id: string): Promise<void> {
  if (!supabase) {
    mockEvents = mockEvents.map((e) => (e.id === id ? { ...e, teamEvent: true } : e))
    return
  }
  const { error } = await supabase.from('events').update({ team_event: true }).eq('id', id)
  if (error) throw new Error(`The event could not be made a team event: ${error.message}`)
}

async function deleteEvent(id: string): Promise<void> {
  if (!supabase) {
    mockEvents = mockEvents.filter((e) => e.id !== id)
    mockEntries = mockEntries.filter((e) => e.eventId !== id)
    return
  }
  const { error, count } = await supabase.from('events').delete({ count: 'exact' }).eq('id', id)
  if (error) throw new Error(`The event could not be deleted: ${error.message}`)
  if (count === 0) throw new Error(NOT_YOURS)
}

export interface EntryKey {
  eventId: string
  athleteId: string
}

async function addEntry(
  entry: EntryKey & { name: string; comment?: string | null },
): Promise<void> {
  if (!supabase) {
    if (!mockEntries.some((e) => e.eventId === entry.eventId && e.athleteId === entry.athleteId)) {
      mockEntries.push({
        eventId: entry.eventId,
        athleteId: entry.athleteId,
        name: entry.name,
        avatarPath: null,
        comment: entry.comment ?? null,
        createdAt: new Date().toISOString(),
      })
    }
    return
  }
  const { error } = await supabase.from('event_entries').insert({
    event_id: entry.eventId,
    athlete_id: entry.athleteId,
    comment: entry.comment ?? null,
  })
  if (error?.code === '42501' || error?.code === '23505') {
    // RLS refusal (closed, or not her own) or already signed up.
    throw new Error(
      error.code === '23505'
        ? 'Already on the list for this event.'
        : 'Sign-ups for this event are closed.',
    )
  }
  if (error) throw new Error(`The sign-up could not be saved: ${error.message}`)
}

async function removeEntry(key: EntryKey): Promise<void> {
  if (!supabase) {
    mockEntries = mockEntries.filter(
      (e) => !(e.eventId === key.eventId && e.athleteId === key.athleteId),
    )
    return
  }
  const { error, count } = await supabase
    .from('event_entries')
    .delete({ count: 'exact' })
    .eq('event_id', key.eventId)
    .eq('athlete_id', key.athleteId)
  if (error) throw new Error(`The rider could not be removed: ${error.message}`)
  // RLS hides what a rider may no longer change: nothing is deleted.
  if (count === 0)
    throw new Error('Sign-ups for this event are closed. Ask the coach to change it.')
}

async function updateComment(key: EntryKey & { comment: string | null }): Promise<void> {
  if (!supabase) {
    mockEntries = mockEntries.map((e) =>
      e.eventId === key.eventId && e.athleteId === key.athleteId
        ? { ...e, comment: key.comment }
        : e,
    )
    return
  }
  const { error, count } = await supabase
    .from('event_entries')
    .update({ comment: key.comment }, { count: 'exact' })
    .eq('event_id', key.eventId)
    .eq('athlete_id', key.athleteId)
  if (error) throw new Error(`The comment could not be saved: ${error.message}`)
  if (count === 0)
    throw new Error('Sign-ups for this event are closed. Ask the coach to change it.')
}

function useCalendarMutation<T, R>(fn: (arg: T) => Promise<R>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['calendar'] })
    },
  })
}

export const useSaveEvent = () => useCalendarMutation(saveEvent)
export const useDeleteEvent = () => useCalendarMutation(deleteEvent)
export const usePromoteEvent = () => useCalendarMutation(promoteEvent)
export const useAddEntry = () => useCalendarMutation(addEntry)
export const useRemoveEntry = () => useCalendarMutation(removeEntry)
export const useUpdateComment = () => useCalendarMutation(updateComment)

// Formatting -----------------------------------------------------------------------

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

function parts(iso: string) {
  const [y = '', m = '', d = ''] = iso.split('-')
  return { year: y, month: MONTHS[Number(m) - 1] ?? '', day: String(Number(d)) }
}

/** "12 March 2027", "10–20 January 2027", "28 February – 2 March 2027". */
export function formatDateRange(start: string, end: string): string {
  const a = parts(start)
  const b = parts(end)
  if (start === end) return `${a.day} ${a.month} ${a.year}`
  if (a.year === b.year && a.month === b.month) return `${a.day}–${b.day} ${b.month} ${b.year}`
  if (a.year === b.year) return `${a.day} ${a.month} – ${b.day} ${b.month} ${b.year}`
  return `${a.day} ${a.month} ${a.year} – ${b.day} ${b.month} ${b.year}`
}

/** "March 2027", the month heading an event sits under. */
export function monthLabel(iso: string): string {
  const p = parts(iso)
  return `${p.month} ${p.year}`
}

// Logistics and sign-up wording ------------------------------------------------------

export const LOGISTICS: readonly {
  key: 'hotel' | 'travel' | 'schedule' | 'otherInfo'
  label: string
}[] = [
  { key: 'hotel', label: 'Hotel' },
  { key: 'travel', label: 'Arrival and Departure' },
  { key: 'schedule', label: 'Schedule' },
  { key: 'otherInfo', label: 'Other Information' },
]

/** "Riders can sign up until 9 January 2027", or why they cannot. */
export function signUpNote(
  event: CalendarEvent,
  today: string = leipzigToday(),
  subject: 'Riders' | 'You' = 'Riders',
): string {
  if (!event.takesSignUps) return 'This event takes no sign-ups.'
  if (event.status === 'cancelled') return 'Cancelled: sign-ups are closed.'
  if (!openForRiders(event, today)) return 'Sign-ups are closed.'
  const lastDay = new Date(`${event.startDate}T00:00:00Z`)
  lastDay.setUTCDate(lastDay.getUTCDate() - 1)
  return `${subject} can sign up or withdraw until ${formatDate(lastDay.toISOString().slice(0, 10))}.`
}
